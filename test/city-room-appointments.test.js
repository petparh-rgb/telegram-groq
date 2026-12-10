import test from "node:test";
import assert from "node:assert/strict";
import {getCityLocation} from "../src/city-navigation.js";
import {normalizePublicGroupPlan} from "../src/city-group-plans.js";
import {cityPlayerMeetingAt,changeCityPlayerInvitation,parseCityPlayerInvitation,projectCityPlayerInvitations} from "../src/city-player-invitations.js";
import {isCityPublicAppointmentOpen} from "../src/city-public-meeting-hours.js";
const id="a68131a1-65b5-4fcc-a948-6ac7bc136c70",other="c1825f86-394d-4c50-a231-b9cdd0d90c84",newId=()=> "d482755a-128a-48a5-b298-5c0bb8f2f258";
const roster=[{id,name:"София",age:"28"},{id:other,name:"Андрей",age:"46"}];
const at=s=>Date.parse("2026-12-10T"+s+"Z");
test("a public VIP plan targets the exact room and is not yet a confirmed meeting",()=>{
 for (const locationId of ["clubvip","stripclubvip"]){
  const res=changeCityPlayerInvitation({action:{action:"invite",characterId:id,locationId},roster,relations:[],newId,cityMs:at("21:00:00"),routine:()=>null});
  assert.equal(res.item.status,"accepted");
  assert.equal(res.item.locationId,locationId);
  assert.equal(Date.parse("2026-12-10T22:00:00Z"),res.item.startsAt);
  const world={city_player_invitations:res.ledger};
  assert.equal(cityPlayerMeetingAt(world,id,at("21:40:00")).locationId,locationId);
  assert.equal(projectCityPlayerInvitations(world,roster,at("22:01:00"))[0].status,"accepted");
  assert.notEqual(getCityLocation(locationId).private,true);
 }
});
test("private rooms cannot be booked as public and night bookings cannot span past closed hours",()=>{
 assert.equal(parseCityPlayerInvitation({action:"invite",characterId:id,locationId:"stripclubstall"}),null);
 assert.equal(parseCityPlayerInvitation({action:"invite",characterId:id,locationId:"restprivatehall"}),null);
 assert.equal(isCityPublicAppointmentOpen("stripclubvip",at("20:00:00"),at("21:00:00")),false);
 assert.equal(isCityPublicAppointmentOpen("clubvip",at("05:30:00"),at("06:30:00")),false);
 assert.equal(isCityPublicAppointmentOpen("clubvip",at("23:45:00"),Date.parse("2026-12-11T00:45:00Z")),true);
});
test("an NPC agreement can keep an exact public subroom without anticipating actual attendance",()=>{
 const now=new Date(at("21:00:00"));
 const raw={participant_ids:[id,other],location_id:"stripclubvip",activity:"coffee",starts_at:"2026-12-10T23:00:00Z",ends_at:"2026-12-11T00:00:00Z"};
 assert.equal(normalizePublicGroupPlan(raw,roster,now,{checkSchedule:false}).location_id,"stripclubvip");
 assert.equal(normalizePublicGroupPlan({...raw,location_id:"stripclubstall"},roster,now,{checkSchedule:false}),null);
 assert.equal(normalizePublicGroupPlan({...raw,location_id:"cafepatio"},roster,now,{checkSchedule:false}).location_id,"cafepatio");
});
