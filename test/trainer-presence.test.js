import test from "node:test";
import assert from "node:assert/strict";
import { trainerPresenceCompatible } from "../src/trainer-presence.js";
import { getCityRoutine } from "../src/city-routines.js";
const s={id:"s",name:"София",age:27},r={id:"r",name:"Роман",age:32};
test("trainer presence is one-way, no forced Sofia visit",()=>{
 assert.equal(trainerPresenceCompatible([s,r],{s:{public_location_id:"gymcardio"},r:{public_location_id:"gymweights"}}),true);
 assert.equal(trainerPresenceCompatible([s,r],{s:{public_location_id:"gym"},r:{public_location_id:"cafe"}}),false);
 assert.equal(trainerPresenceCompatible([s,r],{s:{location:"Дом"},r:{public_location_id:"gym"}}),true);
 assert.equal(trainerPresenceCompatible([s,r],{r:{public_location_id:"park"}},{s:{public_location_id:"gym"}}),false);
 const time=new Date("2026-12-07T16:30:00Z");
 assert.equal(getCityRoutine(s,time).locationId,"gym");
 assert.equal(getCityRoutine(r,time).locationId,"gym");
 assert.equal(getCityRoutine(r,new Date("2026-12-07T11:00:00Z")).locationId,"gym");
 assert.notEqual(getCityRoutine(s,new Date("2026-12-07T11:00:00Z")).locationId,"gym");
});