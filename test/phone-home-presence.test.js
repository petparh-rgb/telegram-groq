import test from "node:test";
import assert from "node:assert/strict";
import {createPhoneHomePresence} from "../src/phone-home-presence.js";

const sofia={id:"63e59684-78cd-4ac6-8621-68db18951aa7",name:"София"};
const world_id="world-one";
const at="2026-12-10T07:10:00.000Z";
function harness(location_id="homebedroom",person={shared_home_at:at}){
 const requests=[];
 const read=createPhoneHomePresence({
   now:()=>new Date(at),resolveWorldId:async chat=>chat==="authorized"?world_id:null,
   db:async(table,query)=>{
     requests.push({table,query});
     return table==="bot_city_positions"?[{world_id,location_id,updated_at:at}]:[{world_id,person}];
   },
 });
 return {read,requests};
}
test("shared-home phone knowledge needs both confirmed positions, not a calendar",async()=>{
 const {read,requests}=harness();
 assert.equal(await read("authorized",sofia,{world_id}),true);
 assert.equal(requests.length,2);
 assert.ok(requests.every(r=>r.query.world_id==="eq."+world_id));
 assert.match(requests[1].query.select,/person:world_state->per_character/);
 assert.equal(await harness("residential").read("authorized",sofia),false);
 assert.equal(await harness("home",{}).read("authorized",sofia),false);
 for(const person of [{shared_home_at:at,living_world_trip_id:"trip"},
   {shared_home_at:at,living_world_vacation_id:"flight"},{shared_home_at:"2026-12-10T04:00:00Z"}]){
   assert.equal(await harness("home",person).read("authorized",sofia),false);
 }
});
test("shared-home phone lookup never crosses worlds or applies to other residents",async()=>{
 const {read,requests}=harness();
 assert.equal(await read("unauthorized",sofia),false);
 assert.equal(await read("authorized",sofia,{world_id:"another"}),false);
 assert.equal(await read("authorized",{...sofia,name:"Дарья"}),false);
 assert.equal(requests.length,0);
});
