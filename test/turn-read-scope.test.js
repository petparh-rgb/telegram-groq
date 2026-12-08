import test from "node:test";
import assert from "node:assert/strict";
import {createTurnReadScope} from "../src/turn-read-scope.js";
test("parallel and sequential shared reads within one scope query only once",async()=>{
 const read=createTurnReadScope();let calls=0;
 const loader=async()=>{calls++;return [{id:"1",name:"София"}];};
 const [a,b]=await Promise.all([read("roster",loader),read("roster",loader)]);
 assert.equal(calls,1);a[0].name="changed";assert.equal(b[0].name,"София");
 assert.equal((await read("roster",loader))[0].name,"София");
 assert.equal(calls,1);
});
test("scope is fresh across batches, distinct keys never share results",async()=>{
 const one=createTurnReadScope(),two=createTurnReadScope();
 assert.equal(await one("settings:1",async()=>1),1);
 assert.equal(await one("settings:2",async()=>2),2);
 assert.equal(await two("settings:1",async()=>3),3);
});
test("a failed shared load fails closed and is retried rather than cached",async()=>{
 const read=createTurnReadScope();let calls=0;
 const loader=async()=>{if(++calls===1)throw new Error("unavailable");return {enabled:true};};
 const results=await Promise.allSettled([read("settings",loader),read("settings",loader)]);
 assert.equal(calls,1);assert.ok(results.every(x=>x.status==="rejected"));
 assert.deepEqual(await read("settings",loader),{enabled:true});assert.equal(calls,2);
});

import {projectParticipationContext} from "../src/story-participation-intervals.js";
test("one database snapshot retains different participation boundaries for every character",async()=>{
 const read=createTurnReadScope(),story={id:"story",scene:"Initial scene",summary:"Initial memory"};
 let historyLoads=0,ledgerLoads=0;
 const historyLoader=async()=>{historyLoads++;return [{id:"1",content:"Before joining"},{id:"2",content:"Joined"},{id:"3",content:"Later"}];};
 const ledgerLoader=async()=>{ledgerLoads++;return new Map([
 ["original",[{source:"initial",joinedMessageId:null,leftMessageId:null}]],
 ["invited",[{source:"invited",joinedMessageId:"2",leftMessageId:null}]]
 ]);};
 const project=async id=>{
  const [history,ledger]=await Promise.all([read("history:story:30",historyLoader),read("participation:story",ledgerLoader)]);
  return projectParticipationContext({story,history,intervalRows:ledger.get(id),storySummary:story.summary});
 };
 const [a,b]=await Promise.all([project("original"),project("invited")]);
 assert.equal(historyLoads,1);assert.equal(ledgerLoads,1);
 assert.deepEqual(a.history.map(m=>m.id),["1","2","3"]);
 assert.deepEqual(b.history.map(m=>m.id),["2","3"]);
 assert.equal(b.storySummary,"");
 a.history[1].content="changed";assert.equal(b.history[0].content,"Joined");
 const next=await project("invited");assert.equal(next.history[0].content,"Joined");
});
