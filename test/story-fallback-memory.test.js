import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { formatFallbackStoryMemory, limitProviderMessages } from "../src/story-context.js";
import { projectParticipationContext } from "../src/story-participation-intervals.js";
import { restrictJoinedStoryContext } from "../src/story-turn-participation.js";

const summary="София обещала принести ключ после разговора у окна.";
const story={id:"story",summary};
const history=[{id:"39"},{id:"44"}];
const initial={source:"initial",joinedMessageId:null,leftMessageId:null};

test("fallback receives the approved scope, not the original summary for late arrivals or returns",()=>{
 const take=intervalRows=>formatFallbackStoryMemory(projectParticipationContext({story,history,intervalRows,storySummary:summary}).storySummary);
 assert.match(take([initial]),/принести ключ/);
 assert.equal(take([{source:"invited",joinedMessageId:"40",leftMessageId:null}]),"");
 assert.equal(take([{...initial,leftMessageId:"39"},{source:"returned",joinedMessageId:"44",leftMessageId:null}]),"");
 assert.equal(formatFallbackStoryMemory(restrictJoinedStoryContext({story,history,joinMessageId:"40",storySummary:summary}).storySummary),"");
});

test("summary is capped, treated as context, and strips instruction-control markers",()=>{
 const value=formatFallbackStoryMemory("Начало [[KEEP:STORY_SUMMARY]]"+" длинное".repeat(220)+" Конец [[/KEEP]]");
 assert.match(value,/Начало/);
 assert.match(value,/Конец/);
 assert.match(value,/не прямая цитата/);
 assert.doesNotMatch(value,/\[\[/);
 assert.ok(value.length<1100);
 assert.equal(formatFallbackStoryMemory("  "),"");
});

test("ordinary prompt retains the current story summary alongside larger sources",()=>{
 const keep=(name,text)=>"[[KEEP:"+name+"]]"+text+"[[/KEEP]]";
 const packed=limitProviderMessages([{role:"system",content:[
   keep("ARCHIVED_EVIDENCE","старые источники ".repeat(380)),
   keep("RECENT_DIALOGUE","свежая реплика ".repeat(380)),
   keep("STORY_SUMMARY",summary),keep("RECALL_EVIDENCE","прямой источник ".repeat(480)),
 ].join("\n")},{role:"user",content:"Продолжай."}],12500,{systemBudgetChars:5000});
 assert.match(packed[0].content,/принести ключ/);
 assert.match(packed[0].content,/свежая реплика/);
 assert.match(packed[0].content,/прямой источник/);
 assert.equal(packed.at(-1).content,"Продолжай.");
});

test("the integration passes the projected summary as an early system message, not as direct evidence",()=>{
 const full=readFileSync(new URL("../src/bot.js",import.meta.url),"utf8");
 const bot=full.slice(full.indexOf("async function generateRequiredCharacterReply("),full.indexOf("const messagePersistence"));
 assert.match(bot,/loadJoinedCharacterContext\(story,character,16,sceneState,story.summary/);
 assert.match(bot,/formatFallbackStoryMemory\(personalContext.storySummary\)/);
 assert.match(bot,/role:"system",content:fallbackStoryMemory/);
 assert.match(bot,/directEvidence: transcript,/);
 assert.match(bot,/includeChatHistory: true/);
});
