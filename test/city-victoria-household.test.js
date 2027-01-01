import test from "node:test";
import assert from "node:assert/strict";
import {cityVictoriaHouseholdId as id,cityVictoriaHouseholdWorldId as worldId} from "../src/city-victoria-household.js";
import {cityResidentAddresses} from "../src/city-resident-addresses.js";
import {householdRoomObjective,householdRoute} from "../src/living-world/resident-room-route.js";
import {confirmedSharedHome} from "../src/shared-home-presence.js";

test("Victoria shares the existing household in the assigned world only",()=>{
 const victoria={id,name:"Виктория",age:29,profession:"Юрист"};
 const address=cityResidentAddresses(worldId,victoria);
 assert.deepEqual(address.home,cityResidentAddresses(worldId,{id:"max",name:"Макс"}).home);
 assert.equal(cityResidentAddresses("other-world",victoria).home.locationId,"residential");
 assert.equal(cityResidentAddresses(worldId,{...victoria,id:"another-victoria"}).home.locationId,"residential");
 const cityMs=Date.parse("2027-08-08T03:00:00Z");
 assert.deepEqual(householdRoomObjective({...victoria,cityAddresses:address},{},cityMs),{locationId:"homebedroom",activity:"Возвращается в спальню отдыхать",eveningReturn:true});
 assert.deepEqual(householdRoute("homehall","homebedroom",cityMs,{...victoria,cityAddresses:address}),["homehall","home","homebedroom"]);
 assert.deepEqual(householdRoute("homehall","homebedroom",cityMs,{id:"another-victoria",cityAddresses:address}),[]);
 assert.equal(confirmedSharedHome({world_state:{per_character:{[id]:{private_zone_id:"homebedroom",private_zone_at:new Date(cityMs).toISOString()}}}},victoria,new Date(cityMs)),true);
 assert.equal(confirmedSharedHome({world_state:{per_character:{[id]:{public_location_id:"park"}}}},victoria,new Date(cityMs)),false);
});

test("Victoria can be invited for an ordinary home conversation without pretending she is in the room",async()=>{
 const {buildCityMeeting,cityMeetingSceneForDisplay}=await import("../src/city-meetings.js");
 const {resolveCityStoryStage}=await import("../src/city-story-stage.js");
 const victoria={id,name:"Виктория",age:"20",profession:"Домохозяйка"};
 for(const locationId of ["home","homeliving","homekitchen","homebedroom"]){
  const request={character:victoria,locationId,expectedLocationId:locationId};
  assert.equal(buildCityMeeting(request),null);
  for(const flag of ["confirmedSharedHome","scheduledSharedHome"]){
   const meeting=buildCityMeeting({...request,[flag]:true});
   assert.equal(meeting.characterId,id);
   assert.equal(meeting.homeInvitation,true);
   assert.equal(meeting.ordinaryConversation,true);
   assert.match(meeting.scene,/может отозваться, подойти, попросить подождать или отказаться/);
   assert.match(cityMeetingSceneForDisplay(meeting.title,meeting.scene),/Макс может позвать Викторию/);
   assert.equal(resolveCityStoryStage(meeting)?.id,locationId==="home"?"homehall":locationId);
   assert.equal(buildCityMeeting({...request,[flag]:true,initiatedByCharacter:true}),null);
   assert.equal(buildCityMeeting({...request,[flag]:true,character:{...victoria,age:"17"}}),null);
   assert.equal(buildCityMeeting({...request,[flag]:true,character:{...victoria,id:"00000000-0000-4000-8000-000000000001"}}),null);
   assert.equal(buildCityMeeting({...request,[flag]:true,expectedLocationId:"park"}),null);
  }
 }
});
