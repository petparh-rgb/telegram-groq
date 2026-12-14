import {test} from "node:test";
import assert from "node:assert/strict";
import {phoneCallbackId,returnedMissedCallIds} from "../src/phone-callback-receipt.js";

const chatId=123;
const missed={id:"missed",call_type:"incoming",status:"missed",caller_id:"sofia",started_at:"2026-12-14T08:39Z",context:"обсудить новости"};
const second={...missed,id:"second",started_at:"2026-12-14T09:00Z"};
const call={id:"legacy",call_type:"outgoing",status:"completed",receiver_id:"sofia",started_at:"2026-12-14T11:30Z",context:"[phone_callback]обсудить новости\n[phone_opening]"};
test("an exact durable callback receipt only resolves its own missed call",()=>{
 const id=phoneCallbackId(chatId,missed.id);
 assert.match(id,/^[\da-f-]{36}$/u);
 assert.notEqual(id,phoneCallbackId(456,missed.id));
 for(const status of ["active","held","completed"]){
   assert.deepEqual([...returnedMissedCallIds(chatId,[missed,second,{...call,id,status}])],[missed.id]);
 }
 assert.deepEqual([...returnedMissedCallIds(chatId,[missed,second,{...call,id,status:"cancelled"}])],[]);
});
test("legacy callbacks are recognized only with a unique matching prior reason",()=>{
 assert.deepEqual([...returnedMissedCallIds(chatId,[missed,call])],[missed.id]);
 assert.deepEqual([...returnedMissedCallIds(chatId,[missed,second,call])],[]);
 assert.deepEqual([...returnedMissedCallIds(chatId,[missed,{...call,receiver_id:"daria"}])],[]);
 assert.deepEqual([...returnedMissedCallIds(chatId,[missed,{...call,context:"обсудить новости"}])],[]);
 assert.deepEqual([...returnedMissedCallIds(chatId,[missed,{...call,started_at:"2026-12-14T08:35Z"}])],[]);
});
