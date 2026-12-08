import test from "node:test";
import assert from "node:assert/strict";
import {loadTranscriptInputs} from "../src/transcript-read-inputs.js";

test("independent transcript reads overlap, while historical roster waits for the ledger",async()=>{
 const started=[];let release;
 const gate=new Promise(resolve=>{release=resolve;});
 const ledger=new Map([["a",[]]]);
 const pending=loadTranscriptInputs({
  readLedger:async()=>{started.push("ledger");await gate;return ledger;},
  readHistorical:async value=>{assert.equal(value,ledger);started.push("historical");return [{id:"a"}];},
  readMessages:async()=>{started.push("messages");return [{id:"m"}];},
  readAccepted:async()=>{started.push("accepted");return [{event_message_id:"m"}];}
 });
 assert.deepEqual(started,["ledger","messages","accepted"]);release();
 const result=await pending;
 assert.deepEqual(started,["ledger","messages","accepted","historical"]);
 assert.deepEqual(result,{ledger,historical:[{id:"a"}],messages:[{id:"m"}],accepted:[{event_message_id:"m"}]});
});
test("transcript and invitation read failures do not silently become empty results",async()=>{
 const base={readLedger:async()=>null,readHistorical:async()=>[],readMessages:async()=>[],readAccepted:async()=>[]};
 await assert.rejects(loadTranscriptInputs({...base,readMessages:async()=>null}),/Invalid transcript/);
 await assert.rejects(loadTranscriptInputs({...base,readAccepted:async()=>null}),/Invitation event lookup not confirmed/);
 const error=Error("database unavailable");
 await assert.rejects(loadTranscriptInputs({...base,readLedger:async()=>{throw error;}}),e=>e===error);
});
