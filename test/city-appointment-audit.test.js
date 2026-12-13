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

async function meetingWorker(t,{
 world=run(agreement(),true),split=false,configure,failCheckpoint=false,loseReceipt=false,characters=roster,
 plan=world.living_world_public_invitations.items[0].plan,real=base+20*60_000,last=base
}={}){
 const {createWorldLifeSystem}=await import("../src/world-life.js");
 if(split)world.city_clock_checkpoint_ms=start+30*60_000;
 let now=real;
 t.mock.method(Date,"now",()=>now);
 const env=process.env.LIVING_WORLD_SOCIAL_INVITATIONS_ENABLED;
 process.env.LIVING_WORLD_SOCIAL_INVITATIONS_ENABLED="true";
 t.after(()=>{if(env===undefined)delete process.env.LIVING_WORLD_SOCIAL_INVITATIONS_ENABLED;else process.env.LIVING_WORLD_SOCIAL_INVITATIONS_ENABLED=env;});
 const proof=readConfirmedPlanPresence({world,worldId,plans:[plan],realMs:real,cityMs:start+3*H})[0];
 const output={events:[],per_character:{},public_meeting_dialogues:proof?[{plan_id:proof.plan_id,
  occurred_at:proof.observed_city_at,turns:[{speaker_id:plan.participant_ids[0],text:"Начнём с разминки?"},{speaker_id:plan.participant_ids[1],text:"Да, а потом по одному подходу."}]}]:[]};
 if(configure)configure(output,world,proof);
 let row={world_id:worldId,last_simulated_at:iso(split?base+450_000:last),world_state:world};
 const events=[],errors=[],logs=[],relationships=[],requests=[];
 const db=async(table,q,verb="GET",body)=>{
  if(table==="bot_chat_state")return [{chat_id:"123",active_story_id:null}];
  if(table==="bot_world_accounts")return [{world_id:worldId}];
  if(table==="stories")return [];
  if(table==="bot_world_states"){
   if(verb==="PATCH"&&failCheckpoint){failCheckpoint=false;return [];}
   if(verb==="PATCH")row={...row,...rehydrate(body)};
   return [rehydrate(row)];
  }
  if(table==="character_relationships"){
   if(verb==="POST")relationships.push({id:"pair-"+relationships.length,...rehydrate(body)});
   if(verb==="PATCH")Object.assign(relationships.find(r=>"eq."+r.id===q.id),body);
   return rehydrate(relationships.filter(r=>(!q.character_id||q.character_id==="eq."+r.character_id)&&
    (!q.target_character_id||q.target_character_id==="eq."+r.target_character_id)));
  }
  if(table==="bot_world_events"){
   if(verb==="POST"){
    const fresh=body.filter(e=>!events.some(old=>old.event_key===e.event_key));
    events.push(...rehydrate(fresh));
    if(loseReceipt){loseReceipt=false;return [];}
    return rehydrate(fresh);
   }
   if(q.event_key)return rehydrate(events.filter(e=>q.event_key.includes(JSON.stringify(e.event_key))));
   return rehydrate(events.slice(-Number(q.limit)));
  }
  return [];
 };
 const worker=()=>createWorldLifeSystem({db,loadWorldCharacters:async()=>characters,
  withChatLock:async(_,f)=>f(),logger:{log(...e){logs.push(e);},warn(...e){logs.push(e);},error(...e){errors.push(e);}},
  groq:{chat:{completions:{create:async({messages})=>{
   requests.push(messages);
   logs.push(messages.at(-1).content.split(String.fromCharCode(10)).find(l=>l.includes("ПОДТВЕРЖДЁННОЕ СОВМЕСТНОЕ ПРИСУТСТВИЕ")));
   return {choices:[{message:{content:JSON.stringify(output)}}]};
  }}}}});
 return {worker,events,errors,logs,output,plan,relationships,requests,get state(){return row.world_state;},
  restart(delay=2*H){row=rehydrate(row);now=real+delay;return worker();}};
}

test("the compact worker gives both confirmed meetings their own plans and speakers, even behind twelve other plans",async t=>{
 const others=Array.from({length:25},(_,i)=>({id:"city-"+i,name:"Житель "+i,age:30,citySchedule:{}}));
 const characters=[...others,...roster],world=run(agreement(),true);
 const ledger=world.living_world_public_invitations.items;
 const add=(a,b,h)=>{
  const plan={participant_ids:[a,b].sort(),activity:"walk",location_id:"park",starts_at:iso(start+h*H),ends_at:iso(start+(h+1)*H)};
  const id=groupPlanId(plan);
  ledger.push({id,plan,status:"accepted",hostId:a,guestId:b,createdAt:iso(start-4*H),resolvedAt:iso(start-3*H)});
  return id;
 };
 const other=others.at(-1).id,second=add(citySofiaId,other,2);
 for(let i=0;i<24;i+=2)add(others[i].id,others[i+1].id,4);
 const observed=start+2.5*H;
 world.living_world_presence.events.push({id:"presence-"+second,type:"public_co_presence",worldId,
  locationId:"park",cityMs:observed,recordedAt:iso(base+10*60_000),participantIds:[citySofiaId,other],knownBy:[citySofiaId,other]});
 const f=await meetingWorker(t,{world,characters,configure(output){
  output.public_meeting_dialogues.push({plan_id:second,occurred_at:iso(observed),
   turns:[{speaker_id:other,text:"Пойдём вдоль пруда?"},{speaker_id:citySofiaId,text:"Давай, там сейчас тихо."}]});
 }});
 await f.worker().tick();
 assert.deepEqual(f.errors,[]);
 assert.equal(f.requests.length,1);
 const input=JSON.parse(f.requests[0].at(-1).content);
 assert.ok(input.actors.length<=6);
 assert.equal(input.confirmed.length,2);
 for(const p of input.confirmed){
  const plan=input.plans.find(row=>row.plan_id===p.plan_id);
  assert.deepEqual(plan?.participant_ids,p.participant_ids);
  assert.ok(p.participant_ids.every(id=>input.actors.some(person=>person.id===id)));
  assert.ok(!Object.hasOwn(p,"recorded_at"));
 }
 assert.equal(f.events.filter(e=>e.event_key.startsWith("lw-public-dialogue:")).length,2);
 assert.equal(f.state.public_group_plan_results.filter(r=>r.status==="completed").length,2);
 assert.equal(f.state.public_group_plan_results.filter(r=>r.status==="unconfirmed").length,12);
 const fresh=f.restart();
 assert.match(await fresh.getCharacterContext(worldId,other,"пруда"),/Пойдём вдоль пруда/);
 assert.doesNotMatch(await fresh.getCharacterContext(worldId,peer,"пруда"),/Пойдём вдоль пруда/);
});

test("the world worker stores a story-free talk once, then both participants recall it after a cold start",async t=>{
 const fixture=await meetingWorker(t);
 const {worker,events,errors,logs}=fixture;
 await worker().tick();
 assert.deepEqual(errors,[]);
 assert.equal(events.length,1,JSON.stringify(logs));
 assert.equal(fixture.state.public_group_plan_results[0].status,"completed");
 assert.equal(events[0].source_story_id,null);
 assert.equal(events[0].event_type,"offscreen");
 assert.deepEqual([...events[0].known_by].sort(),[citySofiaId,peer].sort());
 // Fresh worker instance and state serialization represent a cold start.
 const restarted=fixture.restart();
 for(const actor of [citySofiaId,peer])assert.match(await restarted.getCharacterContext(worldId,actor,"разминки"),/Начнём с разминки/);
 assert.doesNotMatch(await restarted.getCharacterContext(worldId,outsider,"разминки"),/Начнём с разминки/);
 await restarted.tick();
 assert.equal(events.length,1);
});

test("a meeting spanning two narrative windows keeps the observed conversation",async t=>{
 const fixture=await meetingWorker(t,{world:run(agreement(),false),split:true});
 await fixture.worker().tick();
 assert.deepEqual(fixture.errors,[]);
 assert.equal(fixture.events.length,1);
 assert.match(fixture.events[0].description,/Начнём с разминки/);
 assert.equal(fixture.state.public_group_plan_results[0].status,"completed");
});

test("without a dialogue, the diary keeps only observed attendance",async t=>{
 const fixture=await meetingWorker(t,{configure(output){output.public_meeting_dialogues=[];}});
 await fixture.worker().tick();
 assert.deepEqual(fixture.errors,[]);
 assert.equal(fixture.events.length,1);
 const [fact]=fixture.events;
 assert.match(fact.description,/одновременно/);
 assert.doesNotMatch(fact.description,/разминки|Контрольная фраза/);
 assert.deepEqual(fact.known_by,fixture.plan.participant_ids);
 assert.equal(fixture.state.public_group_plan_results[0].status,"presence_confirmed");
 assert.equal(fixture.state.public_group_plan_results[0].observed_city_at,
  iso(fixture.state.living_world_presence.events[0].cityMs));
 const restarted=fixture.restart();
 for(const actor of fixture.plan.participant_ids)
  assert.ok((await restarted.getCharacterContext(worldId,actor)).includes(fact.description));
 assert.ok(!(await restarted.getCharacterContext(worldId,outsider)).includes(fact.description));
 await restarted.tick();
 assert.equal(fixture.events.length,1);
});

test("a provider cannot turn a missed appointment into a diary entry through ordinary events",async t=>{
 const fixture=await meetingWorker(t,{configure(output,world,proof){
  delete world.living_world_presence;
  world.living_world_public_appointment_outcomes.items[0].status="unconfirmed";
  const description="Обсудили забег в зале";
  output.events=[{description,participant_ids:proof.participant_ids,known_by:proof.participant_ids,status:"occurred",hours_ago:5.5}];
  output.group_plan_results=[{plan_id:proof.plan_id,event_description:description,status:"completed"}];
 }});
 await fixture.worker().tick();
 assert.deepEqual(fixture.errors,[]);
 assert.deepEqual(fixture.events,[]);
 assert.equal(fixture.state.public_group_plan_results[0].status,"unconfirmed");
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

test("two ordinary residents can agree and actually meet in the exact public room at ×4",async t=>{
 const {advanceLiveAppointmentTick,CITY_APPOINTMENT_POLL_MS}=await import("../src/living-world/live-appointment-tick.js");
 const {appendResidentInvitationMessages}=await import("../src/living-world/resident-invitation-messages.js");
 const at=start-4*H;
 const {ledger}=advancePublicInvitations({now:new Date(at),characters:roster,proposals:[{
  ...proposal,host_id:outsider,guest_id:peer,activity:"coffee",location_id:"cafepatio"
 }]});
 assert.equal(ledger.items[0]?.status,"pending");
 let world=appendResidentInvitationMessages({world:{living_world_public_invitations:ledger,
   city_clock:{rate:4,revision:0,realAnchorMs:at,cityAnchorMs:at}},worldId,roster,cityMs:at,after:ledger});
 const step=realMs=>advanceLiveAppointmentTick({world,worldId,roster,realMs,lastSimulatedAt:iso(at),expandedZones:true,privateEgress:true});
 world=step(at+H/8);
 assert.equal(world.living_world_public_invitations.items[0].status,"accepted");
 assert.equal(world.city_text_inbox.rows.length,2);
 const from=at+(base-at)/4;
 world.per_character=Object.fromEntries([peer,outsider].map(id=>[id,{public_location_id:"center",public_location_at:iso(from)}]));
 for(let ms=from;ms<=at+5*H/4;ms+=CITY_APPOINTMENT_POLL_MS)world=step(ms);
 for(const id of [peer,outsider])assert.ok(world.living_world_execution.journal.some(e=>e.actorId===id&&e.type==="arrive"&&e.locationId==="cafepatio"));
 assert.equal(world.living_world_public_appointment_outcomes.items[0].status,"met");
 const fixture=await meetingWorker(t,{world,real:at+6*H/4,last:at,configure(output){
  output.public_meeting_dialogues[0].turns[0].text="Здесь тихо, возьмём кофе?";
  output.public_meeting_dialogues[0].turns[1].text="Да, мне капучино.";
 }});
 await fixture.worker().tick();
 assert.deepEqual(fixture.errors,[]);
 assert.equal(fixture.events.length,1);
 assert.equal(fixture.state.public_group_plan_results[0].status,"completed");
 const restarted=fixture.restart();
 for(const actor of [peer,outsider])assert.match(await restarted.getCharacterContext(worldId,actor),/возьмём кофе/);
 assert.doesNotMatch(await restarted.getCharacterContext(worldId,citySofiaId),/возьмём кофе/);
});

for(const fault of ["failCheckpoint","loseReceipt"])test("retry recovers the original meeting beyond recent history: "+fault,async t=>{
 const fixture=await meetingWorker(t,{[fault]:true});
 await fixture.worker().tick();
 assert.equal(fixture.events.length,1);
 assert.equal(fixture.state.public_group_plan_results,undefined);
 const [first]=fixture.events;
 for(let i=0;i<41;i++)fixture.events.push({world_id:worldId,event_key:"unrelated-"+i,description:"Обычный день",
  participant_ids:[outsider],known_by:[outsider],event_type:"offscreen",occurred_at:iso(base+19*60_000)});
 fixture.output.public_meeting_dialogues=[];
 const restarted=fixture.restart(1000);
 await restarted.tick();
 assert.equal(fixture.state.public_group_plan_results[0].status,"completed");
 assert.deepEqual(fixture.events.filter(e=>e.known_by.includes(peer)),[first]);
 assert.match(await restarted.getCharacterContext(worldId,peer),/Начнём с разминки/);
 assert.doesNotMatch(await restarted.getCharacterContext(worldId,outsider),/Начнём с разминки/);
});

test("a persisted dialogue can close the calendar after more than a day of provider backoff at ×12",async t=>{
 const fixture=await meetingWorker(t,{loseReceipt:true});
 await fixture.worker().tick();
 assert.equal(fixture.events.length,1);
 assert.equal(fixture.state.public_group_plan_results,undefined);
 fixture.output.public_meeting_dialogues=[];
 await fixture.restart(2*H).tick();
 assert.equal(fixture.events.length,1);
 assert.equal(fixture.state.public_group_plan_results?.[0]?.status,"completed");
});

test("a narrative checkpoint cannot manufacture both arrivals during an active plan",async t=>{
 const world=agreement();
 const real=base+6*60_000;
 world.city_clock_checkpoint_ms=base-H;
 const fixture=await meetingWorker(t,{world,real,configure(output){
  output.per_character=Object.fromEntries([peer,citySofiaId].map(id=>[id,{public_location_id:"gym",location:"Зал"}]));
 }});
 await fixture.worker().tick();
 assert.deepEqual(fixture.errors,[]);
 assert.equal(fixture.state.city_clock_checkpoint_ms,base+72*60_000);
 assert.equal(fixture.state.per_character[peer].public_location_id,"center");
 assert.equal(fixture.state.per_character[citySofiaId].shared_home_at,iso(base));
 assert.deepEqual(fixture.events,[]);
});

test("a manual pause prevents both narration and diary writes",async t=>{
 const world=run(agreement(),true);
 world.city_clock={...world.city_clock,paused:true,manualPause:true};
 const before=rehydrate(world);
 const fixture=await meetingWorker(t,{world});
 await fixture.worker().tick();
 assert.deepEqual(fixture.events,[]);
 assert.deepEqual(fixture.state,before);
 assert.deepEqual(fixture.errors,[]);
});

test("a stale calendar entry cannot override a refusal or a late acceptance",()=>{
 for(const late of [false,true]){
  const world=agreement(late?"accept":"decline");
  world.public_group_plans=agreement().public_group_plans;
  if(late)world.living_world_public_invitations.items[0].resolvedAt=iso(start);
  const next=run(world,true);
  assert.equal(next.living_world_presence?.events?.length??0,0);
  assert.equal(next.living_world_public_appointment_outcomes?.items?.length??0,0);
 }
});

for(const variant of ["valid","wrong room","duplicate dialogue","wrong participants","too early"]){
 test("ordinary meeting event and structured dialogue share an attendance check: "+variant,async t=>{
  const description="Обсудили беговую дорожку";
  const fixture=await meetingWorker(t,{configure(output,world,proof){
   if(variant!=="duplicate dialogue")output.public_meeting_dialogues=[];
   const ids=variant==="wrong participants"?[peer,outsider]:proof.participant_ids;
   output.events=[
    {description,participant_ids:ids,known_by:ids,status:"occurred",hours_ago:variant==="too early"?6.5:5.5,
     location_id:variant==="wrong room"?"park":"gym"},
    {description:"Заказал кофе",participant_ids:[outsider],known_by:[outsider],status:"occurred",hours_ago:1}
   ];
   output.group_plan_results=[{plan_id:proof.plan_id,event_description:description,status:"completed"}];
  }});
  await fixture.worker().tick();
  assert.deepEqual(fixture.errors,[]);
  assert.equal(fixture.events.length,2);
  assert.equal(fixture.events.filter(e=>e.description==="Заказал кофе").length,1);
  const event=fixture.events.find(e=>e.known_by.includes(peer));
  assert.deepEqual(event.known_by,fixture.plan.participant_ids);
  if(variant==="valid")assert.equal(event.description,description);
  else if(variant==="duplicate dialogue")assert.match(event.description,/Начнём с разминки/);
  else assert.match(event.description,/одновременно/);
  assert.equal(fixture.state.public_group_plan_results[0].status,
   ["valid","duplicate dialogue"].includes(variant)?"completed":"presence_confirmed");
 });
}

test("every retained accepted meeting remains eligible for verified attendance in a long checkpoint",async()=>{
 const {readRecentlyAcceptedPublicPlans}=await import("../src/living-world/public-invitations-bridge.js");
 const {attendanceRows}=await import("../src/living-world/public-meeting-events.js");
 const people=Array.from({length:14},(_,i)=>({id:"audit-resident-"+i,name:"Житель "+i,age:30}));
 const plans=Array.from({length:7},(_,i)=>({participant_ids:[people[2*i].id,people[2*i+1].id],location_id:"park",activity:"walk",
  starts_at:iso(start+i*60_000),ends_at:iso(start+i*60_000+H)}));
 const items=plans.map(plan=>({id:groupPlanId(plan),hostId:plan.participant_ids[0],guestId:plan.participant_ids[1],
  plan,status:"accepted",createdAt:iso(start-2*H),resolvedAt:iso(start-H)}));
 const ledger={version:1,items};
 const now=start+2*H;
 const retained=readRecentlyAcceptedPublicPlans(ledger,people,new Date(now),start-H);
 assert.equal(retained.length,7);
 const evidence=retained.map(plan=>({plan_id:groupPlanId(plan),observed_city_at:plan.starts_at,recorded_at:iso(now-1000)}));
 const rows=attendanceRows({worldId,storyId:null,plans:retained,evidence,characters:people,cityNow:now,events:[]});
 assert.equal(rows.length,7);
 assert.equal(new Set(rows.map(r=>r.event_key)).size,7);
});

for(const [fault,settled] of [["failCheckpoint",false],["failCheckpoint",true],["loseReceipt",true]])
test("persisted conversation determines memories after "+fault+(settled?" while settled":" while travelling"),async t=>{
 const fixture=await meetingWorker(t,{[fault]:true,configure(output,world){
  if(settled){
   world.living_world_execution.journeys={};
   for(const id of [peer,citySofiaId])world.per_character[id]={public_location_id:"park",public_location_at:iso(base+19*60_000)};
  }
  const pair={actor_id:peer,target_id:citySofiaId};
  Object.assign(output.public_meeting_dialogues[0],{
   impressions:[{...pair,impression:"positive",extra:"не записывать"},{...pair,target_id:outsider,impression:"negative"}],
   personal_effects:[{actor_id:peer,mood:"cheerful",note:"не записывать"}],
   relationship_effects:[{...pair,affection:2,trust:0,tension:0}]
  });
 }});
 await fixture.worker().tick();
 assert.equal(fixture.events.length,1);
 const first=rehydrate(fixture.events[0]);
 assert.doesNotMatch(JSON.stringify(first.city_meeting),/не записывать|Начнём/);
 assert.equal(first.city_meeting.impressions.length,1);
 assert.equal(fixture.state.public_group_plan_results,undefined);
 if(settled&&fault==="failCheckpoint"){
  assert.equal(fixture.relationships[0].affection,2);
  assert.ok(fixture.relationships[0].history.includes(first.event_key));
 }
 const proposal=fixture.output.public_meeting_dialogues[0];
 proposal.impressions[0].impression="negative";
 proposal.personal_effects[0].mood="concerned";
 proposal.relationship_effects[0].affection=-2;
 proposal.turns[0].text="Забудем тот разговор?";
 await fixture.restart(1000).tick();
 assert.deepEqual(fixture.events,[first]);
 const after=fixture.state;
 assert.equal(after.public_group_plan_results[0].status,"completed");
 assert.equal(after.living_world_social_experience.items.length,1);
 assert.deepEqual(after.living_world_emotional_memory.items,[{worldId,eventKey:first.event_key,actorId:peer,
  targetId:citySofiaId,impression:"positive",at:Date.parse(first.occurred_at)}]);
 if(!settled){
  assert.equal(after.per_character[peer].current_activity,"В пути");
  assert.equal(fixture.relationships.length,0);
 }else{
  assert.equal(after.per_character[peer].current_mood,"Хорошее настроение");
  assert.equal(fixture.relationships.length,1);
  assert.equal(fixture.relationships[0].affection,2);
 }
});

for(const count of [39,40,41])test("a confirmed activity survives "+count+" newer events and a different retry response",async t=>{
 const fixture=await meetingWorker(t,{failCheckpoint:true,configure(output,world,proof){
  const description="Обсудили беговую дорожку";
  output.public_meeting_dialogues=[];
  output.events=[{description,participant_ids:proof.participant_ids,known_by:proof.participant_ids,
   status:"occurred",hours_ago:5.5,location_id:"gym"}];
  output.group_plan_results=[{plan_id:proof.plan_id,event_description:description,status:"completed"}];
 }});
 await fixture.worker().tick();
 assert.equal(fixture.events.length,1);
 const first=rehydrate(fixture.events[0]);
 assert.equal(first.city_meeting.plan_id,groupPlanId(fixture.plan));
 for(let i=0;i<count;i++)fixture.events.push({world_id:worldId,event_key:"unrelated-"+i,description:"Обычный день",
  participant_ids:[outsider],known_by:[outsider],event_type:"offscreen",occurred_at:iso(base+19*60_000)});
 fixture.output.events=[];
 fixture.output.group_plan_results=[];
 await fixture.restart(1000).tick();
 assert.equal(fixture.state.public_group_plan_results[0]?.status,"completed");
 assert.deepEqual(fixture.events.filter(e=>e.known_by.includes(peer)),[first]);
});

test("invalid optional entries never discard an otherwise verified public dialogue",async t=>{
 const fixture=await meetingWorker(t,{configure(output){
  output.private_messages=[null,[],{}];
  output.relationship_changes=[null,[],{}];
  output.knowledge_transfers=[null,[],{}];
 }});
 await fixture.worker().tick();
 assert.deepEqual(fixture.errors,[]);
 assert.equal(fixture.events.length,1);
 assert.match(fixture.events[0].description,/Начнём с разминки/);
 assert.equal(fixture.state.public_group_plan_results[0].status,"completed");
 assert.deepEqual(fixture.relationships,[]);
});

test("a rejected ordinary event cannot borrow the real dialogue to change relationships",async t=>{
 const fixture=await meetingWorker(t,{configure(output,world,proof){
  const description="Обсудили беговую дорожку в парке";
  output.events=[{description,participant_ids:proof.participant_ids,known_by:proof.participant_ids,
   status:"occurred",hours_ago:5.5,location_id:"park"}];
  output.group_plan_results=[{plan_id:proof.plan_id,event_description:description,status:"completed"}];
  output.relationship_changes=[{character_id:peer,target_character_id:citySofiaId,affection:5,reason:description}];
 }});
 await fixture.worker().tick();
 assert.deepEqual(fixture.errors,[]);
 assert.equal(fixture.events.length,1);
 assert.match(fixture.events[0].description,/Начнём с разминки/);
 assert.deepEqual(fixture.relationships,[]);
});

for(const fault of ["loseReceipt","failCheckpoint"])test("an ordinary activity recovers its own relationship delta once after "+fault,async t=>{
 const fixture=await meetingWorker(t,{[fault]:true,configure(output,world,proof){
  world.living_world_execution.journeys={};
  for(const id of [peer,citySofiaId])world.per_character[id]={public_location_id:"park",public_location_at:iso(base+19*60_000)};
  const description="Вместе разобрали упражнение";
  output.public_meeting_dialogues=[];
  output.events=[{description,participant_ids:proof.participant_ids,known_by:proof.participant_ids,
   status:"occurred",hours_ago:5.5,location_id:"gym"}];
  output.group_plan_results=[{plan_id:proof.plan_id,event_description:description,status:"completed"}];
  output.relationship_changes=[{character_id:peer,target_character_id:citySofiaId,affection:2,reason:"private reason"}];
 }});
 await fixture.worker().tick();
 assert.equal(fixture.events.length,1);
 const first=rehydrate(fixture.events[0]);
 assert.doesNotMatch(JSON.stringify(first.city_meeting),/private reason/);
 fixture.output.events=[];
 fixture.output.group_plan_results=[];
 fixture.output.relationship_changes[0].affection=-2;
 await fixture.restart(1000).tick();
 assert.deepEqual(fixture.events,[first]);
 assert.equal(fixture.state.public_group_plan_results[0].status,"completed");
 assert.equal(fixture.relationships.length,1);
 assert.equal(fixture.relationships[0].affection,2);
 assert.ok(fixture.relationships[0].history.includes(first.event_key));
});

test("activity changes ignore other worlds, third parties, repeated pairs and malformed deltas",async()=>{
 const {activityKey,persistedActivityChanges}=await import("../src/living-world/public-meeting-events.js");
 const world=run(agreement(),true),plan=world.living_world_public_invitations.items[0].plan;
 const evidence=readConfirmedPlanPresence({world,worldId,plans:[plan],realMs:base+15*60_000,cityMs:start+3*H});
 const [proof]=evidence;
 const effect={character_id:peer,target_character_id:citySofiaId,affection:2,trust:0,tension:0,sexual_attraction:0,
  history:"не записывать",reason:"закрыто",trust_manual:true};
 const record={world_id:worldId,event_key:activityKey(worldId,proof.plan_id),description:"Закончили упражнение.",
  participant_ids:plan.participant_ids,known_by:plan.participant_ids,event_type:"offscreen",occurred_at:iso(base+1000)};
 const read=(effects,patch={},occupiedIds=[])=>persistedActivityChanges({worldId,plans:[plan],evidence,occupiedIds,rows:[{...record,
  city_meeting:{version:1,plan_id:proof.plan_id,city_ms:Date.parse(proof.observed_city_at),
   observed_city_at:proof.observed_city_at,activity_relationships:effects},...patch}]});
 const result=read([effect]);
 assert.equal(result.length,1);
 assert.equal(result[0].sourceEventKey,record.event_key);
 assert.doesNotMatch(JSON.stringify(result),/закрыто|не записывать|manual/);
 for(const changes of [[null],[effect,effect],[{...effect,character_id:outsider}],[{...effect,trust:1.5}],[{...effect,affection:-6}]]){
  assert.deepEqual(read(changes),[]);
 }
 for(const patch of [{world_id:"elsewhere"},{known_by:[peer,outsider]},{city_meeting:null}]){
  assert.deepEqual(read([effect],patch),[]);
 }
 assert.deepEqual(read([effect],{},[peer]),[]);
});
