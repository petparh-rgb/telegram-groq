import test from "node:test";
import assert from "node:assert/strict";
import { resolveCityPresence, presenceMatchesMeeting, recentNonpublicPosition } from "../src/city-presence.js";
const locations={gym:{id:"gym"},gymweights:{id:"gymweights",parent:"gym"},cafe:{id:"cafe"},home:{id:"home",private:true},clubbar:{id:"clubbar"}};
const base={characterId:"p",name:"Person",routine:{locationId:"gymweights",parentLocationId:"gym",activity:"Training"},getLocation:id=>locations[id]};
test("observed location overrides a contradictory schedule",()=>{
  const result=resolveCityPresence({...base,observation:{locationId:"cafe",observedAt:"2026-12-01T10:00:00Z"}});
  assert.equal(result.locationId,"cafe");assert.equal(result.presenceSource,"observed");
  assert.equal(presenceMatchesMeeting(result,"gymweights"),false);assert.equal(presenceMatchesMeeting(result,"cafe"),true);
});
test("observed room does not grant a meeting in the parent or another room",()=>{
  const result=resolveCityPresence({...base,observation:{locationId:"gymweights"}});
  assert.equal(result.parentLocationId,"gym");assert.equal(presenceMatchesMeeting(result,"gym"),false);
  assert.equal(presenceMatchesMeeting(result,"gymweights"),true);
});
test("unknown location may fall back to a clearly labelled forecast",()=>{
  const result=resolveCityPresence(base);
  assert.equal(result.presenceSource,"schedule");assert.equal(presenceMatchesMeeting(result,"gym"),true);
});
test("occupied or recently nonpublic residents do not receive a public forecast",()=>{
  assert.equal(resolveCityPresence({...base,blocked:true}),null);
  assert.equal(resolveCityPresence({...base,recentlyNonpublic:true}),null);
});
test("private or closed observed location cannot become a public visit",()=>{
  assert.equal(resolveCityPresence({...base,observation:{locationId:"home"}}),null);
  assert.equal(resolveCityPresence({...base,observation:{locationId:"clubbar"},locationAllowed:()=>false}),null);
});
test("recent nonpublic mark is bounded by real observation time",()=>{
  const now=new Date("2026-12-01T12:00:00Z");
  assert.equal(recentNonpublicPosition({last_background_update_at:"2026-12-01T11:00:00Z"},now),true);
  assert.equal(recentNonpublicPosition({last_background_update_at:"2026-12-01T09:00:00Z"},now),false);
  assert.equal(recentNonpublicPosition({public_location_id:"gym",last_background_update_at:"2026-12-01T11:00:00Z"},now),false);
});

test("durable nonpublic and travel markers suppress fallback even when stale or contradictory",()=>{
 const now=new Date("2026-12-01T12:00:00Z");
 for(const marker of [{private_zone_id:"homeliving"},{shared_home_at:"2026-12-01T00:00:00Z"},{living_world_trip_id:"lw-1"}]){
  const person={...marker,public_location_id:"cafe",last_background_update_at:"2026-12-01T00:00:00Z"};
  assert.equal(recentNonpublicPosition(person,now),true);
  assert.equal(resolveCityPresence({...base,recentlyNonpublic:recentNonpublicPosition(person,now)}),null);
 }
});

test("observed position retains honest label while exposing only a schedule availability hint",()=>{
 const observation={locationId:"cafe",observedAt:"2026-12-01T10:00:00Z"};
 const free=resolveCityPresence({...base,observation,routine:{locationId:"gym",activity:"Свободное время"}});
 assert.equal(free.locationId,"cafe");assert.equal(free.activity,"Последняя подтверждённая позиция");assert.equal(free.initiativeEligible,true);
 assert.equal(resolveCityPresence({...base,observation}).initiativeEligible,false);
});

test("confirmed public presence carries the resident's bounded initiative setting",()=>{
 const observation={locationId:"cafe",observedAt:"2026-12-01T10:00:00Z"};
 assert.equal(resolveCityPresence({...base,observation,initiative:"3"}).initiative,3);
 assert.equal(resolveCityPresence({...base,observation,initiative:100}).initiative,8);
 assert.equal(resolveCityPresence({...base,observation,initiative:3,blocked:true}),null);
});
