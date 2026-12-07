import test from "node:test";
import assert from "node:assert/strict";
import {normalizeParticipationIntervals,messageInParticipation,participationAllowsSources,projectParticipationContext} from "../src/story-participation-intervals.js";
const initial={source:"initial",joinedMessageId:null,leftMessageId:"9007199254740994"};
const returned={source:"returned",joinedMessageId:"9007199254740998",leftMessageId:null};
test("preserves earlier participation, excludes absence and handles bigint boundaries exactly",()=>{
 const intervals=normalizeParticipationIntervals([returned,initial]);
 for(const id of ["1","9007199254740994","9007199254740998","9007199254740999"])assert.equal(messageInParticipation(id,intervals),true);
 for(const id of ["9007199254740995","9007199254740996","9007199254740997"])assert.equal(messageInParticipation(id,intervals),false);
 assert.equal(participationAllowsSources(["9007199254740994","9007199254740999"],intervals),true);
 assert.equal(participationAllowsSources(["9007199254740994","9007199254740997","9007199254740999"],intervals),false);
});
test("returned character sees only allowed messages, no unrestricted summary or scene state",()=>{
 const story={id:"story",title:"Old title",scene:"Old scene",summary:"Contains unseen events"};
 const history=["9007199254740993","9007199254740995","9007199254740998"].map(id=>({id,content:id}));
 const input={story,history,intervalRows:[initial,returned],sceneState:"unseen",storySummary:"unseen",groupPlan:"unseen"};
 const snapshot=JSON.stringify(input),p=projectParticipationContext(input);
 assert.deepEqual(p.history.map(m=>m.id),["9007199254740993","9007199254740998"]);
 assert.equal(p.story.id,story.id);assert.equal(p.story.scene,"");assert.equal(p.story.summary,"");assert.equal(p.sceneState,"");assert.equal(p.storySummary,"");
 assert.equal(JSON.stringify(input),snapshot);
});
test("initial continuous and first late arrival retain existing semantics",()=>{
 const story={scene:"start"},history=[{id:"1"},{id:"2"},{id:"3"}];
 assert.equal(projectParticipationContext({story,history,intervalRows:[{source:"initial",joinedMessageId:null,leftMessageId:null}]}).history,history);
 assert.deepEqual(projectParticipationContext({story,history,intervalRows:[{source:"invited",joinedMessageId:"2",leftMessageId:null}]}).history.map(m=>m.id),["2","3"]);
});
test("malformed, overlapping, missing or inactive intervals fail closed",()=>{
 for(const rows of [[],[returned],[initial,{...returned,joinedMessageId:initial.leftMessageId}],[{...initial,leftMessageId:null},returned],[{...initial,source:"invited"}],[{...initial,leftMessageId:"9223372036854775808"}],[{...returned,joinedMessageId:9007199254740998}],[initial,{...returned,source:"invited"}]])assert.throws(()=>normalizeParticipationIntervals(rows));
 assert.throws(()=>projectParticipationContext({story:{},history:[],intervalRows:[initial]}),/not active/);
});

import {normalizeArchivedFacts} from "../src/fact-archive.js";
test("archiving never credits a returned participant with events from an absent interval",()=>{
 const roster=[{id:"a",name:"Анна"}],rows=new Map([["a",[initial,returned]]]);
 const messages=[{id:"9007199254740993",role:"assistant",character_id:"a",content:"Ранее договорились встретиться."},{id:"9007199254740996",role:"user",content:"Событие отсутствия."},{id:"9007199254740999",role:"assistant",character_id:"a",content:"После возвращения договорились созвониться."}];
 const raw=[{fact:"Во время отсутствия произошло неизвестное событие.",source_message_ids:[messages[1].id,messages[2].id]},{fact:"После возвращения договорились созвониться.",source_message_ids:[messages[2].id]}];
 const out=normalizeArchivedFacts(raw,messages,["a"],roster,new Map(),rows);
 assert.equal(out.length,1);assert.deepEqual(out[0].source_message_ids,[messages[2].id]);
 assert.throws(()=>normalizeArchivedFacts(raw,messages,["a"],roster,new Map(),new Map()));
});
