import test from "node:test";
import assert from "node:assert/strict";
import {getCityVisitors,getCityZoneRoutine,isStripClubStaff,personalOuting,residentPublicLocationAllowed} from "../src/city-routines.js";
import {changeCityPlayerInvitation,cityInvitationVenues,proposeCityPlayerInvitation} from "../src/city-player-invitations.js";

const at = time => new Date("2026-12-10T" + time + "Z");
const staff = (key,id) => ({ id:"be912ee9-0dec-45a6-862d-0e14eb6404d"+id, name:"Новый житель", age:"29", initiative:9, citySchedule:{
  profile_key:key,schedule_days:[0,1,2,3,4,5,6],schedule_location:"stripclub",schedule_start:22,schedule_end:6,schedule_activity:"Рабочие дела",
}});
const roster = ["stripclub-manager","stripclub-bartender","stripclub-dancer-nika","stripclub-dancer-maya"].map(staff);

test("only the separate club has its four adult staff, including after midnight",()=>{
  for (const time of ["22:00","23:59","00:00","05:59"]) {
    assert.equal(getCityVisitors(roster,"stripclub",at(time)).length,4);
    for(const place of ["nightclub","clubbar","center","park","homebedroom"]) {
      assert.equal(getCityVisitors(roster,place,at(time)).length,0);
      assert.equal(residentPublicLocationAllowed(roster[0],place,at(time)),false);
    }
  }
  for(const time of ["06:00","12:00","21:59"]){
    assert.equal(getCityVisitors(roster,"stripclub",at(time)).length,0);
    for (const person of roster) {
      assert.equal(isStripClubStaff(person),true);
      assert.equal(getCityZoneRoutine(person,at(time)),null);
      assert.equal(personalOuting(person,at(time),true),null);
      assert.equal(residentPublicLocationAllowed(person,"stripclub",at(time)),false);
    }
  }
});

test("staff profile keys bind to the venue and renaming cannot move the resident",()=>{
  const locked = {...roster[0],name:"София",citySchedule:{...roster[0].citySchedule,schedule_location:"park"}};
  assert.equal(getCityZoneRoutine(locked,at("22:30")),null);
  const local = {...roster[0],name:"Другая",citySchedule:{...roster[0].citySchedule,profile_key:null,schedule_days:[4],schedule_location:"stripclub",schedule_start:14,schedule_end:21}};
  assert.equal(getCityZoneRoutine(local,at("15:00")),null);
  assert.equal(isStripClubStaff(local),false);
  assert.equal(getCityZoneRoutine({...roster[0],age:"17"},at("22:30")),null);
});

test("restaurant/cafe invitation flows do not send staff away from their venue",()=>{
  const person=roster[0];
  const options={world:{},roster:[person],relations:[{character_id:person.id,trust:90,affection:90}],cityMs:at("10:00").getTime()};
  assert.deepEqual(cityInvitationVenues(person),[]);
  assert.equal(changeCityPlayerInvitation({...options,action:{action:"invite",characterId:person.id,locationId:"restaurant"}}).ok,false);
  assert.equal(proposeCityPlayerInvitation(options),null);
});
