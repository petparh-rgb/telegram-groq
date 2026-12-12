import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {cityResidentAddresses} from "../src/city-resident-addresses.js";
import {groupPlanId} from "../src/city-group-plans.js";
import {appendCityText,readCityText} from "../src/city-text-inbox.js";
import {cityTextDialogueInput} from "../src/city-text-dialogue.js";
import {skipCityClock} from "../src/city-clock.js";
import {advancePublicInvitations} from "../src/living-world/public-invitations-bridge.js";
import {advanceCityOperationalWindow} from "../src/living-world/operational-window.js";
import {advanceSkippedCityMovement} from "../src/living-world/clock-movement-replay.js";
import {readConfirmedPlanPresence} from "../src/living-world/live-activity.js";
import {buildPublicMeetingDialogueRows} from "../src/living-world/public-meeting-dialogue.js";

const H=3600000,worldId="isolated-city-audit",start=Date.parse("2026-12-21T18:00:00Z");
const base=start-H,iso=t=>new Date(t).toISOString();
const peer="5cd10d42-9b81-401b-91f1-ac6c96bdaf64",outsider="0129819b-5b1b-4509-bca6-8b4fc08f99ca";
const roster=[{id:citySofiaId,name:"София",age:28},{id:peer,name:"Алина",age:27},{id:outsider,name:"Артём",age:30}]
 .map(c=>({...c,cityAddresses:cityResidentAddresses(worldId,c)}));
const proposal={host_id:citySofiaId,guest_id:peer,location_id:"gym",activity:"workout",starts_at:iso(start),ends_at:iso(start+H)};
const rehydrate=world=>JSON.parse(JSON.stringify(world));
const tickOpts={worldId,roster,lastSimulatedAt:iso(base),expandedZones:true,privateEgress:true};
function agreement(decision="accept"){
 const planTime=start-4*H;
 const proposed=advancePublicInvitations({now:new Date(planTime),characters:roster,proposals:[proposal]});
 const record=proposed.ledger.items[0];
 assert.equal(record.status,"pending");
 let world={city_clock:{rate:12,revision:0,realAnchorMs:base,cityAnchorMs:base}};
 // Simulate the resident-only messages, not messages sent by or shown to Max.
 world=appendCityText({world,worldId,roster,cityMs:planTime,senderId:citySofiaId,recipientId:peer,eventKey:"audit:invite",text:"Встретимся завтра в зале? Контрольная фраза."});
 world=appendCityText({world,worldId,roster,cityMs:start-3*H,senderId:peer,recipientId:citySofiaId,eventKey:"audit:answer",text:decision==="accept"?"Да, приду.":"Нет, не смогу."});
 const accepted=advancePublicInvitations({ledger:proposed.ledger,plans:proposed.plans,now:new Date(start-3*H),characters:roster,
  responses:[{invitation_id:record.id,actor_id:peer,decision}]});
 assert.equal(accepted.ledger.items[0].status,decision==="accept"?"accepted":"declined");
 return {...world,living_world_public_invitations:accepted.ledger,public_group_plans:accepted.plans,
  per_character:{[peer]:{public_location_id:"center",public_location_at:iso(base)},
   [citySofiaId]:{location:"Дома",shared_home_at:iso(base)}}};
}
function run(world,skip){
 if(skip){
  const jumped={...world,city_clock:skipCityClock(world.city_clock,base,3,0)};
  const result=advanceSkippedCityMovement({...tickOpts,world:jumped,realMs:base+1000});
  assert.equal(result.steps,36);
  return rehydrate(result.world);
 }
 let w=world;
 for(let at=base;at<base+3*H;at+=300000){
  const result=advanceCityOperationalWindow({...tickOpts,world:w,fromCityMs:at,toCityMs:at+300000});
  assert.equal(result.steps,1);
  w=rehydrate(result.world);
 }
 return w;
}
for(const skip of [false,true])test("invitation → confirmed arrival → participant memory after restart ("+(skip?"skip":"ordinary")+")",()=>{
 const world=run(agreement(),skip);
 const outcomes=world.living_world_public_appointment_outcomes.items;
 assert.equal(outcomes.length,1);
 assert.equal(outcomes[0].status,"met");
 const nextDay=start+24*H, nextReal=base+3*H;
 const plan=agreement().public_group_plans[0];
 const proof=readConfirmedPlanPresence({world,worldId,plans:[plan],realMs:base+15*60_000,cityMs:base+3*H});
 assert.equal(proof.length,1);
 const occurred=Date.parse(proof[0].observed_city_at);
 const rows=buildPublicMeetingDialogueRows({proposals:[{plan_id:groupPlanId(plan),occurred_at:iso(occurred),turns:[
  {speaker_id:citySofiaId,text:"Начнём с разминки?"},{speaker_id:peer,text:"Да, а потом по одному подходу."}]}],
  plans:[plan],evidence:proof,characters:roster,worldId,storyId:null,cityStart:base,cityEnd:base+3*H,realAt:()=>new Date(base+14*60_000)});
 assert.equal(rows.length,1,"a city without a story can save a confirmed conversation");
 assert.equal(rows[0].source_story_id,null);
 assert.deepEqual(rows[0].known_by,[...plan.participant_ids]);
 assert.doesNotMatch(JSON.stringify(readCityText({world,worldId,roster,cityMs:nextDay})),/Контрольная фраза/);
 for(const recipient of [citySofiaId,peer,outsider]){
  const context=cityTextDialogueInput({world,worldId,roster,cityMs:nextDay,realMs:nextReal,payload:{recipient,message:"Как прошла встреча?"}});
  const facts=JSON.parse(context.messages[1].content);
  if(recipient===outsider)assert.equal(facts.исходыМоихВстреч??null,null);
  else assert.match(facts.исходыМоихВстреч,/совместное присутствие.*подтверждено/);
  assert.doesNotMatch(context.messages[1].content,/Контрольная фраза|Начнём с разминки/);
 }
});

test("decline survives the replay without inventing attendance",()=>{
 const w=run(agreement("decline"),true);
 assert.equal(w.living_world_public_invitations.items[0].status,"declined");
 assert.equal(w.living_world_public_appointment_outcomes?.items?.length??0,0);
 assert.equal(w.living_world_presence?.events?.filter(e=>e.type==="public_co_presence").length??0,0);
});

test("the world worker stores a story-free talk once, then both participants recall it after a cold start",async t=>{
 const {createWorldLifeSystem}=await import("../src/world-life.js");
 const world=run(agreement(),true);
 const plan=agreement().public_group_plans[0];
 const real=base+15*60_000;
 let now=real;
 t.mock.method(Date,"now",()=>now);
 const env=process.env.LIVING_WORLD_SOCIAL_INVITATIONS_ENABLED;
 process.env.LIVING_WORLD_SOCIAL_INVITATIONS_ENABLED="true";
 t.after(()=>{if(env===undefined)delete process.env.LIVING_WORLD_SOCIAL_INVITATIONS_ENABLED;else process.env.LIVING_WORLD_SOCIAL_INVITATIONS_ENABLED=env;});
 const proof=readConfirmedPlanPresence({world,worldId,plans:[plan],realMs:real,cityMs:start+3*H})[0];
 const output={events:[],per_character:{},public_meeting_dialogues:[{plan_id:proof.plan_id,
  occurred_at:proof.observed_city_at,turns:[{speaker_id:citySofiaId,text:"Начнём с разминки?"},{speaker_id:peer,text:"Да, а потом по одному подходу."}]}]};
 let row={world_id:worldId,last_simulated_at:iso(base),world_state:world};
 const events=[],errors=[],logs=[];
 const db=async(table,q,verb="GET",body)=>{
  if(table==="bot_chat_state")return [{chat_id:"123",active_story_id:null}];
  if(table==="bot_world_accounts")return [{world_id:worldId}];
  if(table==="stories")return [];
  if(table==="bot_world_states"){
   if(verb==="PATCH")row={...row,...rehydrate(body)};
   return [rehydrate(row)];
  }
  if(table==="bot_world_events"){
   if(verb==="POST"){
    const fresh=body.filter(e=>!events.some(old=>old.event_key===e.event_key));
    events.push(...rehydrate(fresh));return rehydrate(fresh);
   }
   return rehydrate(events);
  }
  return [];
 };
 const worker=()=>createWorldLifeSystem({db,loadWorldCharacters:async()=>roster,
  withChatLock:async(_,f)=>f(),logger:{log(...e){logs.push(e);},warn(...e){logs.push(e);},error(...e){errors.push(e);}},
  groq:{chat:{completions:{create:async({messages})=>{
   logs.push(messages.at(-1).content.split(String.fromCharCode(10)).find(l=>l.includes("ПОДТВЕРЖДЁННОЕ СОВМЕСТНОЕ ПРИСУТСТВИЕ")));
   return {choices:[{message:{content:JSON.stringify(output)}}]};
  }}}}});
 await worker().tick();
 assert.deepEqual(errors,[]);
 assert.equal(events.length,1,JSON.stringify(logs));
 assert.equal(events[0].source_story_id,null);
 assert.equal(events[0].event_type,"offscreen");
 assert.deepEqual([...events[0].known_by].sort(),[citySofiaId,peer].sort());
 // Fresh worker instance and state serialization represent a cold start.
 row=rehydrate(row);now=real+2*H;
 const restarted=worker();
 for(const actor of [citySofiaId,peer])assert.match(await restarted.getCharacterContext(worldId,actor,"разминки"),/Начнём с разминки/);
 assert.doesNotMatch(await restarted.getCharacterContext(worldId,outsider,"разминки"),/Начнём с разминки/);
 await restarted.tick();
 assert.equal(events.length,1);
});

test("the ordinary friend scheduler actually writes private invitation and response exactly once",async()=>{
 const {advanceSofiaFriendLife}=await import("../src/living-world/sofia-friend-life.js");
 const cityMs=Date.parse("2026-12-11T13:00:00Z");
 const tick=(world,at)=>advanceSofiaFriendLife({world,worldId,characters:roster,realMs:at,cityMs:at}).world;
 const first=tick({},cityMs),inv=first.living_world_public_invitations.items[0];
 assert.equal(inv.status,"pending");
 assert.equal(first.city_text_inbox.rows.length,1);
 assert.equal(first.city_text_inbox.rows[0].sender,inv.hostId);
 assert.equal(first.city_text_inbox.rows[0].recipient,inv.guestId);
 const at=cityMs+30*60_000,reply=tick(rehydrate(first),at),repeat=tick(rehydrate(reply),at);
 assert.equal(repeat.living_world_public_invitations.items[0].status,"accepted");
 assert.equal(repeat.city_text_inbox.rows.length,2);
 assert.equal(repeat.city_text_inbox.rows[1].sender,inv.guestId);
 assert.deepEqual(readCityText({world:repeat,worldId,roster,cityMs:at}).threads,[]);
});
