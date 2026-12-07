import test from "node:test";
import assert from "node:assert/strict";
import {saveDialogueExample,selectDialogueExamples,dialogueExampleContext,sofiaExampleRecipient} from "../src/dialogue-examples.js";
const characters=[{id:"s",name:"София",age:27},{id:"a",name:"Алина",age:28}],worldId="w";
test("personal examples precede common examples and are not exposed to other residents",()=>{
 const a=saveDialogueExample({worldId,characters,scope:"sofia",text:"Сегодня у меня много дел, поговорим вечером.",realMs:1});
 assert.equal(a.ok,true);
 const b=saveDialogueExample({previous:a.state,worldId,characters,scope:"all",text:"Привет! Как прошёл день?",realMs:2});
 assert.equal(b.ok,true);
 const args={previous:b.state,worldId};
 assert.deepEqual(selectDialogueExamples({...args,characterId:"s"}).map(x=>x.recipientId),["s",null]);
 assert.deepEqual(selectDialogueExamples({...args,characterId:"a"}).map(x=>x.recipientId),[null]);
 assert.ok(!dialogueExampleContext({...args,characterId:"a"}).includes("поговорим вечером"));
 assert.deepEqual(selectDialogueExamples({...args,worldId:"other",characterId:"s"}),[]);
});
test("no ambiguous recipient, duplicate examples or implicit fallback to shared",()=>{
 assert.equal(sofiaExampleRecipient([...characters,{id:"s2",name:"София",age:30}]),null);
 assert.equal(saveDialogueExample({worldId,characters:[],scope:"sofia",text:"Привет",realMs:1}).ok,false);
 const a=saveDialogueExample({worldId,characters,scope:"all",text:"Привет",realMs:1});
 assert.equal(saveDialogueExample({previous:a.state,worldId,characters,scope:"all",text:"Привет",realMs:2}).reason,"duplicate");
});
