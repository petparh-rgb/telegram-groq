import test from "node:test";
import assert from "node:assert/strict";
import {isNightClubOpen,nightClubDesire,updateClubIntoxication,projectClubIntoxication,CLUB_ROOMS,isClubPrivateRoom,NIGHT_CLUB_LAYOUT,canEnterClubRoom,advanceClubIntoxication} from "../src/night-club.js";
const at=time=>new Date("2026-12-06T"+time+":00Z");
const adult={id:"person",name:"Персонаж",age:27};
test("club opens at 22 and closes at 06 city time",()=>{
  for(const time of ["22:00","23:59","00:00","05:59"])assert.equal(isNightClubOpen(at(time)),true);
  for(const time of ["06:00","12:00","21:59"])assert.equal(isNightClubOpen(at(time)),false);
  assert.equal(isNightClubOpen(new Date(NaN)),false);
});
test("confirmed adult visitors receive a temporary maximum without changing saved values",()=>{
  for(const manual of [true,false]){
    const base={value:35,manual};
    assert.deepEqual(nightClubDesire(adult,base,{confirmedLocationId:"nightclub",cityNow:at("23:00")}),{value:35,manual,effectiveValue:100,nightClubEffect:true});
    for(const opts of [{confirmedLocationId:"park",cityNow:at("23:00")},{confirmedLocationId:"nightclub",cityNow:at("06:00")},{cityNow:at("23:00")}])
      assert.deepEqual(nightClubDesire(adult,base,opts),{value:35,manual,effectiveValue:35,nightClubEffect:false});
    assert.deepEqual(base,{value:35,manual});
  }
});
test("effect excludes minors, unknown ages and the player",()=>{
  for(const character of [{...adult,age:17},{...adult,age:null},{...adult,name:"Макс"}])
    assert.equal(nightClubDesire(character,{value:40},{confirmedLocationId:"nightclub",cityNow:at("23:00")}).nightClubEffect,false);
});

test("confirmed drinking preserves game state until completed sleep only",()=>{
  const base={value:35,manual:true};
  const drunk=updateClubIntoxication(null,adult,{cityNow:at("23:00"),confirmedLocationId:"clubbar",confirmedDrinks:2});
  assert.equal(drunk.level,50);
  const next=hours=>new Date(at("23:00").getTime()+hours*3600000);
  assert.equal(nightClubDesire(adult,base,{cityNow:next(1),confirmedLocationId:"park",intoxication:drunk}).effectiveValue,100);
  assert.equal(nightClubDesire(adult,base,{cityNow:next(3),confirmedLocationId:"home",intoxication:drunk}).effectiveValue,100);
  assert.equal(projectClubIntoxication(drunk,next(4)).level,50);
  assert.equal(projectClubIntoxication(drunk,next(24)).level,50);
  assert.equal(nightClubDesire(adult,base,{cityNow:next(24),confirmedLocationId:"home",intoxication:drunk}).effectiveValue,100);
  const slept=updateClubIntoxication(drunk,adult,{cityNow:next(24),confirmedSleep:true});
  assert.equal(slept.level,0);
  assert.equal(nightClubDesire(adult,base,{cityNow:next(24),intoxication:slept}).effectiveValue,35);
  assert.equal(updateClubIntoxication(null,adult,{cityNow:at("23:00"),confirmedLocationId:"park",confirmedDrinks:2}),null);
  assert.equal(updateClubIntoxication(null,{...adult,age:17},{cityNow:at("23:00"),confirmedLocationId:"clubbar",confirmedDrinks:2}),null);
});
test("club includes internal rooms and keeps stall identities private",()=>{
  for(const id of CLUB_ROOMS)assert.equal(nightClubDesire(adult,{value:20},{cityNow:at("23:00"),confirmedLocationId:id}).effectiveValue,100);
  assert.equal(isClubPrivateRoom("clubstallone"),true);
  assert.equal(isClubPrivateRoom("clubbar"),false);
});

test("club layout is connected and every interior edge is reciprocal",()=>{
  assert.equal(NIGHT_CLUB_LAYOUT.length,CLUB_ROOMS.length);
  for(const room of NIGHT_CLUB_LAYOUT)for(const link of room.links){
    if(link==="center")continue;
    assert.ok(NIGHT_CLUB_LAYOUT.find(r=>r.id===link)?.links.includes(room.id));
  }
  assert.equal(canEnterClubRoom("center","nightclub",at("22:00")),true);
  assert.equal(canEnterClubRoom("center","nightclub",at("21:59")),false);
  assert.equal(canEnterClubRoom("clubrestroom","clubstallone",at("06:00")),false);
  assert.equal(canEnterClubRoom("clubstallone","clubrestroom",at("06:00")),true);
  assert.equal(canEnterClubRoom("clubrestroom","clubhall",at("06:00")),true);
  assert.equal(canEnterClubRoom("clubhall","clubfoyer",at("06:00")),true);
  assert.equal(canEnterClubRoom("clubfoyer","nightclub",at("06:00")),true);
});

test("confirmed simulation events update fictional intoxication and preserve absent characters",()=>{
  const start=at("22:00").getTime(),end=at("23:00").getTime();
  const drink={character_id:"person",event_index:0,type:"drink",location_id:"clubbar",drinks:2};
  const events=[{participant_ids:["person"],description:"Персонаж выпил коктейль в баре клуба.",hours_ago:0.5}];
  const initial={other:{level:50,cityAtMs:start,carryEffect:true}};
  assert.deepEqual(advanceClubIntoxication(initial,[adult],[drink],[],start,end),initial);
  const next=advanceClubIntoxication(initial,[adult],[drink,drink],events,start,end);
  assert.equal(next.person.level,50);
  assert.deepEqual(next.other,initial.other);
  assert.equal(advanceClubIntoxication(next,[adult],[],[],end,end+24*3600000).person.level,50);
  const sleep={character_id:"person",event_index:0,type:"sleep"};
  const after=advanceClubIntoxication(next,[adult],[sleep],[{participant_ids:["person"],description:"Персонаж проснулся после сна.",hours_ago:0}],end,end+8*3600000);
  assert.equal(after.person.level,0);
  assert.equal(after.person.carryEffect,false);
  assert.deepEqual(advanceClubIntoxication(initial,[adult],[{...drink,location_id:"clubstallone"}],events,start,end),initial);
});
