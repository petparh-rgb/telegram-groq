import test from "node:test";
import assert from "node:assert/strict";
import {advanceSofiaFriendLife,formatSofiaFriendConsequences,readSofiaFriendOutcomes} from "../src/living-world/sofia-friend-life.js";
import {sofiaFriendOptions,resolveSofiaFriends} from "../src/living-world/sofia-friends.js";
import {advancePublicInvitations} from "../src/living-world/public-invitations-bridge.js";
import {observePublicPlanPresence,readConfirmedPlanPresence} from "../src/living-world/live-activity.js";
import {advanceLivePublicMovement} from "../src/living-world/live-executor.js";

const H=3_600_000,M=60_000,D=24*H;
const t=Date.parse("2026-12-11T13:00:00Z");
const worldId="world-unit";
const characters=[{id:"sofia",name:"София",age:30},{id:"alina",name:"Алина",age:30},{id:"someone",name:"Мила",age:28}];
const iso=ms=>new Date(ms).toISOString();
const tick=(world,at,allowNegotiate=true)=>advanceSofiaFriendLife({world,worldId,characters,realMs:at,cityMs:at,allowNegotiate});
const outcome=(world,at)=>readSofiaFriendOutcomes({world,worldId,characters,cityMs:at});
const reaction=(world,at,actorId)=>formatSofiaFriendConsequences({world,worldId,characters,cityMs:at,actorId});
const planWorkout=(goalWorld,when=t)=>{
 const proposal={host_id:"sofia",guest_id:"alina",location_id:"gym",activity:"workout",starts_at:iso(when+4*H),ends_at:iso(when+5*H)};
 const setup=advancePublicInvitations({ledger:null,plans:[],proposals:[proposal],responses:[],characters,now:new Date(when)});
 assert.equal(setup.ledger.items[0]?.status,"pending");
 return {...goalWorld,living_world_public_invitations:setup.ledger,public_group_plans:setup.plans};
};
const motion=(world,at)=>advanceLivePublicMovement({world,worldId,roster:characters,realMs:at,cityMs:at,lastSimulatedAt:iso(t),expandedZones:true});
const observed=(world,at)=>observePublicPlanPresence({world,worldId,roster:characters,realMs:at,cityMs:at});

test("idle friends create a genuine invitation and decide later without an AI response",()=>{
 const invited=tick({per_character:{}},t);
 assert.equal(invited.changed,true);
 assert.equal(invited.world.living_world_public_invitations.items[0].status,"pending");
 assert.deepEqual(invited.world.public_group_plans,[]);
 assert.equal(tick(invited.world,t+5*M).changed,false);
 const accepted=tick(invited.world,t+30*M);
 assert.equal(accepted.world.living_world_public_invitations.items[0].status,"accepted");
 assert.equal(accepted.world.public_group_plans.length,1);
 assert.deepEqual(outcome(accepted.world,t+H),[]);
 const tired=tick({...invited.world,per_character:{[invited.world.living_world_public_invitations.items[0].guestId]:{current_mood:"устала"}}},t+30*M);
 assert.equal(tired.world.living_world_public_invitations.items[0].status,"declined");
 assert.deepEqual(tired.world.public_group_plans,[]);
});

test("accepted training guides two real gym trips; only verified co-arrival affects friendship",()=>{
 const start=t+4*H;
 const seed=planWorkout({per_character:{}});
 const agreed=tick(seed,t+30*M).world;
 assert.equal(agreed.public_group_plans[0]?.location_id,"gym");
 const waiting={...agreed,per_character:{
   sofia:{public_location_id:"mall",public_location_at:iso(start-5*M)},
   alina:{public_location_id:"mall",public_location_at:iso(start-5*M)},
 }};
 const departing=motion(waiting,start);
 assert.equal(departing.departures,2);
 assert.equal(observed(departing.world,start).observations,0);
 const arrived=motion(departing.world,start+5*M);
 assert.equal(arrived.arrivals,2);
 assert.equal(arrived.world.per_character.sofia.public_location_id,"gym");
 const checked=observed(arrived.world,start+5*M);
 assert.equal(checked.observations,1);
 assert.equal(readConfirmedPlanPresence({worldId,world:checked.world,plans:agreed.public_group_plans,realMs:start+5*M,cityMs:start+5*M}).length,1);
 const result=tick(checked.world,start+H,false).world;
 assert.equal(outcome(result,start+H)[0].status,"met");
 assert.match(reaction(result,start+H,"sofia"),/действительно были вместе/u);
 assert.equal(reaction(result,start+H,"someone"),"");
 assert.equal(tick(result,start+H,false).changed,false);
});

test("a confirmed solo arrival yields a later question, not a fictional conversation or accusation",()=>{
 const start=t+4*H;
 const accepted=tick(planWorkout({per_character:{}}),t+30*M).world;
 const onlySofia={...accepted,per_character:{sofia:{public_location_id:"mall",public_location_at:iso(start-5*M)}}};
 const departure=motion(onlySofia,start-5*M);
 const arrival=motion(departure.world,start);
 assert.equal(arrival.arrivals,1);
 const record=tick(arrival.world,start+H,false).world;
 assert.equal(outcome(record,start+H)[0].status,"waited");
 assert.match(reaction(record,start+H,"sofia"),/можешь спросить, что случилось/u);
 assert.equal(reaction(record,start+H,"alina"),"");
 assert.deepEqual(outcome(tick(accepted,start+H,false).world,start+H),[]);
});

test("two verified workouts build a habit; two recent wait-only workouts displace it",()=>{
 const f=resolveSofiaFriends(characters)[0];
 const row=(status,i)=>({hostId:"sofia",guestId:"alina",activity:"workout",locationId:"gym",status,at:t+i*D});
 assert.equal(sofiaFriendOptions(f,[row("met",0),row("met",1)],2)[0][1],"workout");
 assert.notEqual(sofiaFriendOptions(f,[row("met",0),row("met",1),row("waited",2),row("waited",3)],0)[0][1],"workout");
});

test("Sofia follows up an actual public photo conversation in private, then remembers the verified outing",async()=>{
 const {citySofiaId}=await import("../src/city-sofia-wardrobe.js");
 const {sofiaPublishedPhotoId}=await import("../src/city-sofia-social-influence.js");
 const {readCityText}=await import("../src/city-text-inbox.js");
 const alina="5cd10d42-9b81-401b-91f1-ac6c96bdaf64", stranger="b8b7189f-29d0-4f06-8a43-d91912128f5f";
 const roster=[{id:citySofiaId,name:"София",age:28},{id:alina,name:"Алина",age:30},{id:stranger,name:"Роман",age:30}];
 const entry={scene:"bookshop",at:t-5*H,realAt:t-5*H,arrivalId:null};
 const postId=sofiaPublishedPhotoId({worldId,entry,copy:{draft:true}});
 const reply={id:"a".repeat(32),postId,mode:"public",actorId:citySofiaId,at:t-H,replyTo:"b".repeat(32),text:"Мне тоже."};
 const parent={id:reply.replyTo,postId,mode:"public",actorId:alina,at:t-2*H,text:"Что сейчас читаешь?"};
 const startWorld={per_character:{},city_sofia_photo_posts:{version:1,worldId,startedAt:entry.at,checkedAt:t,posts:[entry]},
  city_social_resident_comments:{version:1,worldId,items:[parent,reply]}};
 const advance=(world,at,allowNegotiate=true)=>advanceSofiaFriendLife({world,worldId,characters:roster,realMs:at,cityMs:at,allowNegotiate}).world;
 const proposed=advance(startWorld,t);
 const [pending]=proposed.living_world_public_invitations.items;
 assert.equal(pending.hostId,citySofiaId);
 assert.equal(pending.guestId,alina);
 assert.equal(pending.plan.location_id,"cafe");
 assert.equal(pending.status,"pending");
 assert.deepEqual(proposed.public_group_plans,[]);
 assert.equal(proposed.city_sofia_feed_outings.items[0].planId,pending.id);
 assert.match(readCityText({world:proposed,worldId,roster,viewerId:alina,cityMs:t}).threads[0].messages[0].text,/про книги за кофе/u);
 assert.deepEqual(readCityText({world:proposed,worldId,roster,cityMs:t}).threads,[]);

 const unavailable=advance({...proposed,per_character:{[alina]:{current_mood:"устала"}}},t+30*M);
 assert.equal(unavailable.living_world_public_invitations.items[0].status,"declined");
 assert.deepEqual(unavailable.public_group_plans,[]);
 const agreed=advance(proposed,t+30*M);
 assert.equal(agreed.public_group_plans.length,1);
 const at=Date.parse(pending.plan.starts_at), end=Date.parse(pending.plan.ends_at);
 const withPositions={...agreed,per_character:Object.fromEntries([citySofiaId,alina].map(id=>[id,{public_location_id:"center",public_location_at:iso(at-M)}]))};
 const move=(world,now)=>advanceLivePublicMovement({world,worldId,roster,realMs:now,cityMs:now,lastSimulatedAt:iso(t),expandedZones:true});
 const departed=move(withPositions,at), arrived=move(departed.world,at+10*M);
 assert.equal(arrived.arrivals,2);
 const confirmed=observePublicPlanPresence({world:arrived.world,worldId,roster,realMs:at+10*M,cityMs:at+10*M});
 assert.equal(confirmed.observations,1);
 const finished=advance(confirmed.world,end,false);
 const memory=formatSofiaFriendConsequences({world:finished,worldId,characters:roster,actorId:citySofiaId,cityMs:end});
 assert.match(memory,/вместе.*Кафе.*после разговора под фото/u);
 assert.equal(formatSofiaFriendConsequences({world:finished,worldId,characters:roster,actorId:stranger,cityMs:end}),"");

 for(const items of [[parent],[{...parent,mode:"mature"},{...reply,mode:"mature"}],[{...parent,actorId:stranger},reply],[parent,{...reply,at:t+H}]]){
   const unlinked=advance({...startWorld,city_social_resident_comments:{...startWorld.city_social_resident_comments,items}},t);
   assert.equal(unlinked.city_sofia_feed_outings,undefined);
   assert.doesNotMatch(JSON.stringify(unlinked.city_text_inbox??{}),/про книги за кофе/u);
 }
});

test("a missed window is expired and proposed once at a fresh slot, not retroactively accepted",()=>{
 const seed=planWorkout({per_character:{}});
 const first=seed.living_world_public_invitations.items[0];
 const later=t+6*H;
 const reopened=tick(seed,later).world;
 const [expired,replacement]=reopened.living_world_public_invitations.items;
 assert.equal(expired.id,first.id);
 assert.equal(expired.status,"expired");
 assert.equal(replacement.status,"pending");
 assert.notEqual(replacement.id,first.id);
 assert.equal(replacement.hostId,first.hostId);
 assert.equal(replacement.guestId,first.guestId);
 assert.equal(replacement.plan.location_id,"gym");
 assert.ok(Date.parse(replacement.plan.starts_at)>=later+3*H);
 assert.deepEqual(reopened.public_group_plans,[]);
 assert.deepEqual(outcome(reopened,later),[]);
 assert.equal(tick(reopened,later+5*M).changed,false);
 const accepted=advanceSofiaFriendLife({world:reopened,worldId,characters,realMs:later+30*M,cityMs:later+30*M,allowPropose:false}).world;
 assert.equal(accepted.living_world_public_invitations.items[1].status,"accepted");
 assert.equal(accepted.public_group_plans[0].starts_at,replacement.plan.starts_at);
 assert.deepEqual(outcome(accepted,later+30*M),[]);
 const skippedAgain=tick(reopened,Date.parse(replacement.plan.ends_at)+M).world;
 assert.deepEqual(skippedAgain.living_world_public_invitations.items.map(x=>x.status),["expired","expired"]);
 assert.deepEqual(outcome(skippedAgain,Date.parse(replacement.plan.ends_at)+M),[]);
});

test("a feed-triggered appointment keeps its source and privacy after rescheduling",async()=>{
 const {citySofiaId}=await import("../src/city-sofia-wardrobe.js");
 const {readCityText}=await import("../src/city-text-inbox.js");
 const alina="5cd10d42-9b81-401b-91f1-ac6c96bdaf64";
 const roster=[{id:citySofiaId,name:"София",age:28},{id:alina,name:"Алина",age:30}];
 const seed=advancePublicInvitations({proposals:[{host_id:citySofiaId,guest_id:alina,
  location_id:"cafe",activity:"coffee",starts_at:iso(t+4*H),ends_at:iso(t+5*H)}],characters:roster,now:new Date(t)});
 const first=seed.ledger.items[0];
 assert.ok(first);
 const world={per_character:{},living_world_public_invitations:seed.ledger,public_group_plans:seed.plans,
  city_sofia_feed_outings:{version:1,worldId,items:[{replyId:"a".repeat(32),planId:first.id,topic:"book",at:t}]}};
 const advance=(w,at,options={})=>advanceSofiaFriendLife({world:w,worldId,characters:roster,cityMs:at,realMs:at,...options}).world;
 const later=t+6*H;
 // A due AI pass can clear the deadline without starting any new plan.
 const expired=advance(world,later,{allowPropose:false});
 assert.equal(expired.living_world_public_invitations.items[0].status,"expired");
 const proposed=advance(expired,later+M);
 const second=proposed.living_world_public_invitations.items[1];
 assert.equal(second?.status,"pending");
 assert.equal(proposed.city_sofia_feed_outings.items[0].planId,second.id);
 assert.match(readCityText({world:proposed,worldId,roster,viewerId:alina,cityMs:later+M}).threads[0].messages[0].text,/прошлое время/u);
 const agreed=advance(proposed,later+32*M,{allowPropose:false});
 assert.equal(agreed.living_world_public_invitations.items[1].status,"accepted");
 assert.equal(readCityText({world:agreed,worldId,roster,cityMs:later+32*M}).threads.length,0);
 assert.match(readCityText({world:agreed,worldId,roster,viewerId:citySofiaId,cityMs:later+32*M}).threads[0].messages.at(-1).text,/мне подходит/u);
 assert.equal(agreed.sofia_friendship_outcomes,undefined);
 const start=Date.parse(second.plan.starts_at),end=Date.parse(second.plan.ends_at);
 const positioned={...agreed,per_character:Object.fromEntries([citySofiaId,alina].map(id=>[id,{public_location_id:"center",public_location_at:iso(start-M)}]))};
 const motion=(w,at)=>advanceLivePublicMovement({world:w,worldId,roster,realMs:at,cityMs:at,lastSimulatedAt:iso(t),expandedZones:true});
 const moved=motion(motion(positioned,start).world,start+10*M);
 assert.equal(moved.arrivals,2);
 const observed=observePublicPlanPresence({world:moved.world,worldId,roster,realMs:start+10*M,cityMs:start+10*M});
 const finished=advance(observed.world,end,{allowNegotiate:false});
 for(const actorId of [citySofiaId,alina])assert.match(formatSofiaFriendConsequences({world:finished,worldId,characters:roster,actorId,cityMs:end}),/вместе.*после разговора под фото/u);
});
