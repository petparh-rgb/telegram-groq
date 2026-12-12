import test from "node:test";
import assert from "node:assert/strict";
import {changeCityPlayerInvitation, proposeCityPlayerInvitation, projectCityPlayerInvitations, cityPlayerMeetingAt, markCityPlayerMeetingMet, parseCityPlayerInvitation,cityInvitationVenues} from "../src/city-player-invitations.js";
import {advanceLivePublicMovement} from "../src/living-world/live-executor.js";

const sofia="12345678-1234-1234-1234-123456789abc", guest="22345678-1234-1234-1234-123456789abc", minor="32345678-1234-1234-1234-123456789abc";
const id="98765432-1234-1234-1234-123456789abc", id2="88765432-1234-1234-1234-123456789abc";
const now=Date.parse("2026-12-09T12:00:00Z");
const roster=[{id:sofia,name:"София",age:29,initiative:10},{id:guest,name:"Анна",age:30},{id:minor,name:"Лера",age:17}];
const relations=[{character_id:sofia,trust:75,affection:80}];
const world={};
const args={roster,relations,world,cityMs:now,routine:()=>null,newId:()=>id};
const invite=(opts={},characterId=sofia,locationId="restaurant")=>changeCityPlayerInvitation({...args,...opts,action:{action:"invite",characterId,locationId}});
const install=(result,base={})=>({...base,city_player_invitations:result.ledger});
const answer=(world,action,cityMs=now)=>changeCityPlayerInvitation({...args,world,cityMs,action:{action,id}});

test("Max invites any scoped adult (not only known relations); schedule and conflicts matter",()=>{
 assert.equal(invite({},minor).ok,false);
 assert.equal(invite({},sofia,"home").ok,false);
 assert.equal(invite({occupiedIds:[sofia]}).ok,false);
 assert.equal(invite({},guest).item.status,"accepted");
 const busy=c=>c.id===sofia?{locationId:"office",activity:"Работа"}:null;
 assert.equal(invite({routine:busy}).item.status,"declined");
 assert.equal(invite({relations:[{character_id:sofia,trust:5,tension:90}]}).item.status,"declined");
 const first=invite();
 assert.equal(first.item.status,"accepted");assert.equal(first.item.startsAt,now+45*60000);
 assert.equal(invite({world:install(first)}).ok,false);
 const second=invite({world:install(first),newId:()=>id2},guest);
 assert.equal(second.item.startsAt,first.item.endsAt);
 assert.equal(answer(install(first),"cancel").item.status,"cancelled");
 assert.deepEqual(world,{});
});

test("Sofia proposes a future restaurant visit without making choices or paying for Max",()=>{
 const proposal=proposeCityPlayerInvitation(args);
 assert.equal(proposal.item.characterId,sofia);
 assert.equal(proposal.item.locationId,"restaurant");
 assert.equal(proposal.item.status,"pending");
 assert.equal(proposal.item.direction,"to_max");
 assert.deepEqual(world,{});
 assert.equal(proposeCityPlayerInvitation({...args,world:install(proposal)}),null);
 assert.equal(cityPlayerMeetingAt(install(proposal),sofia,proposal.item.startsAt),null);
 const declined=answer(install(proposal),"decline");
 assert.equal(declined.item.status,"declined");
 assert.equal(answer(install(declined),"accept").ok,false);
 assert.equal(answer(install(proposal),"accept",proposal.item.startsAt).ok,false);
 assert.equal(projectCityPlayerInvitations(install(proposal),roster,proposal.item.startsAt)[0].status,"expired");
 const accepted=answer(install(proposal),"accept");
 assert.equal(accepted.item.status,"accepted");
 assert.equal(cityPlayerMeetingAt(install(accepted),sofia,proposal.item.startsAt).id,id);
 assert.equal(projectCityPlayerInvitations(install(accepted),[roster[1]],now).length,0);
 assert.equal(markCityPlayerMeetingMet({world:install(accepted),id,characterId:sofia,locationId:"cafe",cityMs:proposal.item.startsAt}),null);
 assert.equal(markCityPlayerMeetingMet({world:install(accepted),id,characterId:sofia,locationId:"restaurant",cityMs:proposal.item.startsAt-1}),null);
 const met=markCityPlayerMeetingMet({world:install(accepted),id,characterId:sofia,locationId:"restaurant",cityMs:proposal.item.startsAt});
 assert.equal(met.items[0].status,"met");
});

test("acceptance supplies a travel objective but not fast travel or proof of attendance",()=>{
 const setup={per_character:{[sofia]:{public_location_id:"center",public_location_at:new Date(now).toISOString()}}};
 const invited=invite({world:setup});
 const patched=install(invited,{...setup,per_character:{[sofia]:{public_location_id:"center",public_location_at:new Date(invited.item.startsAt).toISOString()}}});
 const params={worldId:"w",world:patched,roster:[roster[0]],realMs:invited.item.startsAt,cityMs:invited.item.startsAt,lastSimulatedAt:new Date(invited.item.startsAt-1000).toISOString()};
 // Use a Saturday afternoon when Sofia has no conflicting work obligation.
 const sat=Date.parse("2026-12-12T18:00:00Z");
 const agreed=invite({cityMs:sat},sofia,"restaurant");
 const adventure=install(agreed,{...setup,per_character:{[sofia]:{public_location_id:"center",public_location_at:new Date(agreed.item.startsAt).toISOString()}}});
 const moved=advanceLivePublicMovement({...params,world:adventure,realMs:agreed.item.startsAt,cityMs:agreed.item.startsAt,lastSimulatedAt:new Date(agreed.item.startsAt).toISOString()});
 assert.equal(moved.departures,1);
 assert.equal(moved.world.living_world_execution.journeys[sofia].toId,"restaurant");
 assert.equal(moved.world.per_character[sofia].public_location_id,null);
 assert.equal(projectCityPlayerInvitations(moved.world,roster,agreed.item.startsAt)[0].status,"accepted");
});

test("late-night park profiles do not accept daytime or off-site rendezvous",()=>{
 const c={...roster[0],citySchedule:{profile_key:"night-park-lika"}};
 assert.deepEqual(cityInvitationVenues(c),["park"]);
 assert.equal(invite({roster:[c]},sofia,"restaurant").ok,false);
 const proposed=invite({roster:[c]},sofia,"park");
 assert.equal(new Date(proposed.item.startsAt).getUTCHours(),22);
 const preClose=invite({roster:[c],cityMs:Date.parse("2026-12-10T04:30:00Z")},sofia,"park");
 assert.equal(new Date(preClose.item.startsAt).getUTCHours(),22);
});

test("client can't override price, dates, roles, meeting or another resident's status",()=>{
 for(const data of [{action:"invite",characterId:sofia,locationId:"cafe",price:0},{action:"invite",characterId:sofia,locationId:"home"},
  {action:"accept",id,characterId:sofia},{action:"met",id},{action:"invite",characterId:[sofia],locationId:"cafe"}])assert.equal(parseCityPlayerInvitation(data),null);
 const malformed={city_player_invitations:{version:1,items:[{id}]}};
 assert.equal(invite({world:malformed}).ok,false);
 assert.deepEqual(projectCityPlayerInvitations(malformed,roster,now),[]);
});


test("a close but tense relationship can start with a quiet public invitation",()=>{
 const close=[{character_id:sofia,trust:99,affection:99,tension:98}];
 assert.equal(proposeCityPlayerInvitation({...args,relations:close}).item.locationId,"cafe");
 assert.equal(invite({relations:close}).item.status,"accepted");
 assert.equal(proposeCityPlayerInvitation({...args,relations:[{character_id:sofia,trust:55,affection:20,tension:98}]}),null);
});

test("a lost response resumes only the exact still-active, already-consumed invitation",async()=>{
 const {readActiveCityPlayerMeeting}=await import("../src/city-player-invitations.js");
 const invitationId="10a2504c-91c3-4788-a870-0e61e44ef945",characterId="294ac6e1-b708-4b1f-ad0b-d8d67ed2607c",activeStoryId="905acaa3-c71e-4982-be27-0f305bad7840";
 const scope={invitationId,characterId,locationId:"cafe",activeStoryId};
 const row={id:invitationId,characterId,locationId:"cafe",status:"met",direction:"from_max",createdAt:0,startsAt:2400000,endsAt:9600000,storyId:activeStoryId};
 const world={city_player_invitations:{version:1,items:[row]}};
 assert.equal(readActiveCityPlayerMeeting(world,scope),activeStoryId);
 assert.equal(readActiveCityPlayerMeeting(world,{...scope,activeStoryId:null}),null);
 assert.equal(readActiveCityPlayerMeeting(world,{...scope,locationId:"park"}),null);
 assert.equal(readActiveCityPlayerMeeting(world,{...scope,characterId:activeStoryId}),null);
 assert.equal(readActiveCityPlayerMeeting(world,{...scope,invitationId:activeStoryId}),null);
 assert.equal(readActiveCityPlayerMeeting({city_player_invitations:{version:1,items:[{...row,status:"accepted"}]}},scope),null);
});
