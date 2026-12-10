import test from "node:test";
import assert from "node:assert/strict";
import { chooseCityInitiative, chooseCityInvitation, cityInvitationDue } from "../src/city-initiative.js";
import { buildCityMeeting } from "../src/city-meetings.js";
const id="12345678-1234-1234-1234-123456789abc";
const visitor={characterId:id,locationId:"cafe",activity:"Последняя подтверждённая позиция",presenceSource:"observed",initiativeEligible:true};
const common={worldId:"world",locationId:"cafe",visitors:[visitor],relations:[{character_id:id,trust:100,affection:100,tension:0}]};
test("city initiative is stable within a slot and excludes paused, busy and tense characters",()=>{
  let found=null;
  for(let i=0;i<48;i++){
    const now=new Date(Date.UTC(2026,11,5,0,i*30));
    const input={...common,now};
    const result=chooseCityInitiative(input);
    assert.deepEqual(chooseCityInitiative({...input,now:new Date(+now+60000)}),result);
    if(result)found=result;
    assert.equal(chooseCityInitiative({...input,paused:true}),null);
    assert.equal(chooseCityInitiative({...input,locationId:"home"}),null);
    assert.equal(chooseCityInitiative({...input,visitors:[{...visitor,initiativeEligible:false}]}),null);
    assert.equal(chooseCityInitiative({...input,relations:[{character_id:id,trust:100,affection:100,tension:90}]}),null);
    assert.equal(chooseCityInitiative({...input,moods:{[id]:{current_mood:"устала"}}}),null);
  }
  assert.equal(found.characterId,id);
});
test("character-initiated scene keeps Max's response open",()=>{
  const character={id,name:"Роман",age:30};
  const now=new Date("2026-12-05T19:30:00Z");
  // Daily leisure may vary; find the matching public location for this date.
  const meeting=["cafe","park","restaurant","mall","waterfront"].map(locationId=>buildCityMeeting({character,locationId,expectedLocationId:locationId,now,initiatedByCharacter:true})).find(Boolean);
  assert.ok(meeting);
  assert.match(meeting.scene,/самостоятельно обращается/);
  assert.match(meeting.scene,/Макс ещё не ответил/);
});

test("background invitations respect the durable contact cooldown and established relationships",()=>{
  const now=new Date("2026-12-05T12:00:00Z");
  assert.equal(cityInvitationDue({last_city_invitation_at:"2026-12-05T01:00:00Z"},now),false);
  assert.equal(cityInvitationDue({last_contact_at:"2026-12-05T11:00:00Z"},now),false);
  assert.equal(cityInvitationDue({last_city_invitation_at:"2026-12-05T00:00:00Z"},now),true);
  const input={...common,currentLocationId:"home",visitors:[{...visitor,locationId:"cafe",name:"Тест"}]};
  let found=null;
  for(let i=0;i<48;i++){
    const time=new Date(Date.UTC(2026,11,5,0,i*30));
    const args={...input,now:time};
    const offer=chooseCityInvitation(args);
    if(offer)found=offer;
    assert.equal(chooseCityInvitation({...args,paused:true}),null);
    assert.equal(chooseCityInvitation({...args,relations:[]}),null);
    assert.equal(chooseCityInvitation({...args,state:{last_city_invitation_at:time.toISOString()}}),null);
    assert.equal(chooseCityInvitation({...args,state:{last_contact_at:time.toISOString()}}),null);
  }
  assert.equal(found.characterId,id);
  assert.equal(found.locationId,"cafe");
});

test("autonomous offers require an observed exact location and available schedule",()=>{
 for(let k=0;k<48;k++){
  const now=new Date(Date.UTC(2026,11,5,0,k*30));
  for(const entry of [{...visitor,presenceSource:"schedule"},{...visitor,locationId:"park"},{...visitor,initiativeEligible:false}]){
   assert.equal(chooseCityInitiative({...common,visitors:[entry],now}),null);
  }
 }
});

test("resident initiative changes offer frequency without bypassing availability or relationship guards",()=>{
 let low=0,high=0,standard=0;
 for(let k=0;k<480;k++){
  const now=new Date(Date.UTC(2026,11,5,0,k*30));
  const run=initiative=>chooseCityInitiative({...common,now,visitors:[{...visitor,initiative}]});
  const a=run(1),b=run(10),d=run(8);low+=Number(Boolean(a));high+=Number(Boolean(b));standard+=Number(Boolean(d));
  if(a)assert.ok(b);assert.deepEqual(run(undefined),d);assert.deepEqual(run("invalid"),d);
 }
 assert.ok(high>low);assert.ok(standard>low);
});


test("ordinary shared home rooms allow optional initiative only from exact local presence",()=>{
 const locationId="homekitchen",other="homebedroom";
 const character={id,name:"София",age:29};
 const presence={...visitor,locationId,presenceSource:"local_confirmed"};
 const meetings={character,locationId,expectedLocationId:locationId,presence,initiatedByCharacter:true,confirmedSharedHome:true};
 let count=0;
 for(let k=0;k<48;k++){
  const now=new Date(Date.UTC(2026,11,5,0,k*30));
  const args={...common,locationId,now,visitors:[presence]};
  if(chooseCityInitiative(args))count++;
  assert.equal(chooseCityInitiative({...args,visitors:[{...presence,presenceSource:"observed"}]}),null);
  assert.equal(chooseCityInitiative({...args,locationId:other,visitors:[{...presence,locationId:other}]}),null);
  assert.equal(chooseCityInitiative({...args,locationId:"homeliving"}),null);
  assert.equal(chooseCityInvitation(args),null);
 }
 assert.ok(count>0&&count<48);
 const meeting=buildCityMeeting(meetings);
 assert.match(meeting.scene,/Локация: Кухня.*София первой обращается к Максу/);
 assert.match(meeting.scene,/Макс ещё не ответил/);
 assert.equal(buildCityMeeting({...meetings,presence:{...presence,locationId:"homehall"}}),null);
 assert.equal(buildCityMeeting({...meetings,locationId:other,expectedLocationId:other,presence:{...presence,locationId:other}}),null);
});
