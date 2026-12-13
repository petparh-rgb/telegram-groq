/** Reproducible, isolated regression run; no provider or DB sockets. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createWorldLifeSystem} from "../src/world-life.js";
import {cityResidentAddresses} from "../src/city-resident-addresses.js";
import {FIRST_WAVE} from "../src/city-resident-catalog.js";
import {createCityClock,cityTimeAt} from "../src/city-clock.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {enableMaxImba,readEconomyAccounts} from "../src/living-world/city-economy.js";
import {financeRoster} from "../src/living-world/finance-player.js";
import {readCityText,appendCityText} from "../src/city-text-inbox.js";
import {readCitySocial} from "../src/city-social.js";
import {readProjectFunding,resolveProjectFunding,readPublicProjectFundingNews} from "../src/living-world/project-funding.js";
import {readRecentlyAcceptedPublicPlans} from "../src/living-world/public-invitations-bridge.js";
import {advanceLiveAppointmentTick,CITY_APPOINTMENT_POLL_MS} from "../src/living-world/live-appointment-tick.js";
import {readResidentMovementAnchor} from "../src/city-world-location.js";
import {formatPublicAppointmentMemory,projectPublicAppointmentCalendar} from "../src/living-world/public-appointment-lifecycle.js";
import {readConfirmedPlanPresence} from "../src/living-world/live-activity.js";

const H=3600000, D=24*H, STEP=5*60000, rate=12;
const worldId="isolated-audit-663", start=Date.parse("2026-12-21T06:00:00Z");
const iso=n=>new Date(n).toISOString();
const uuid=key=>{const x=createHash("sha256").update(key).digest("hex");return x.slice(0,8)+"-"+x.slice(8,12)+"-4"+x.slice(13,16)+"-a"+x.slice(17,20)+"-"+x.slice(20,32);};
const person=(id,name,age,profession,profile_key,schedule_location,schedule_days=[1,2,3,4,5],schedule_start=9,schedule_end=18,gender="")=>
 ({id,name,age,profession,gender,initiative:8,citySchedule:{profile_key,schedule_location,schedule_days,schedule_start,schedule_end,schedule_activity:"Рабочая смена"}});
const named=[
 person(citySofiaId,"София",28,"Модель и блогер","sofia","gymweights",[1,3,5],11,13,"female"),
 person("5cd10d42-9b81-401b-91f1-ac6c96bdaf64","Алина",27,"Художница","alina","officework",[1,3,5],12,16,"female"),
 person("0129819b-5b1b-4509-bca6-8b4fc08f99ca","Артём",32,"Владелец ресторана","artem","restaurant",[1,2,3,4,5],12,21,"male"),
 person("b8b7189f-29d0-4f06-8a43-d91912128f5f","Роман",31,"Тренер","roman","gymweights",[1,2,3,4,5],12,20,"male"),
 person("99b2b099-9d7a-4bf1-84ad-6ae826d25461","Дарья Лебедева",31,"Журналистка","city-journalist","officework"),
 person("18061db0-feb5-47f2-8b84-e87becd1593b","Кира Левина",29,"Секретарь","max-executive-assistant","officework"),
 person("e45b1892-d41c-4fdd-a206-220d289ea1ab","Андрей Ветров",48,"Мэр","city-mayor","cityhall"),
 person("a46fce3f-2f9c-4759-8283-0b7b31f6480a","Мария",31,"Бариста","maria_barista","cafecounter"),
];
const roster=[...named,...FIRST_WAVE.filter(x=>!named.some(y=>y.name===x.name)).map(p=>person(uuid(p.key),p.name,p.age,p.profession,p.key,p.schedule?.locationId,p.schedule?.days,p.schedule?.start,p.schedule?.end))].map(p=>({...p,cityAddresses:cityResidentAddresses(worldId,p)}));
const artem=named[2].id,alina=named[1].id;
const player=financeRoster(roster,worldId);
const realNow=Date.now;
for(const [flag,value] of Object.entries({LIVING_WORLD_EXPANDED_ZONES_ENABLED:"true",LIVING_WORLD_PRIVATE_EGRESS_ENABLED:"true",
 LIVING_WORLD_SOCIAL_INVITATIONS_ENABLED:"true",LIVING_WORLD_COMMERCE_PHONE_ENABLED:"true",LIVING_WORLD_EXECUTION_ENABLED:"true"}))process.env[flag]=value;
function setup({failure=false,pause=false,fresh=false}={}){
 let now=start, modelCalls=0, motionCaptures=0;
 const directions=[[citySofiaId,artem],[artem,citySofiaId]].map(([character_id,target_character_id])=>({character_id,target_character_id,trust:72,affection:66,sexual_attraction:84,tension:3}));
 const rels=structuredClone(directions);
 const wallet=enableMaxImba({...player,worldId,realMs:start,cityMs:start,sequence:1});
 assert(wallet.ok,JSON.stringify(wallet));
 const events=new Map(),privateMessages=new Map(),motions=new Map(),invites=new Map(),meetings=new Map(),observations=new Map();
 const errors=[],warnings=[],unknowns=new Set(),cancels=[],calendar=new Map(),participantMemories=new Set();
 const clock={...createCityClock(start),rate,...(pause?{paused:true,manualPause:true}:{})};
 let row={world_id:worldId,last_simulated_at:iso(start),updated_at:iso(start),world_state:{
  city_clock:clock,city_clock_checkpoint_ms:start,city_clock_processed_revision:0,
  ...(fresh?{}:{per_character:Object.fromEntries(roster.map((p,i)=>{const locationId=["center","residential","cafe","office"][i%4],observedAt=iso(start);return [p.id,{location:locationId,public_location_id:locationId,public_location_at:observedAt,living_world_last_public_position:{locationId,observedAt}}];}))}),
  living_world_finance_player_id:player.playerId,living_world_city_economy:wallet.state
 }};
 const clone=structuredClone, match=(row,col,want)=> want?.startsWith("eq.") ? String(row[col])===want.slice(3) :
  want?.startsWith("in.(")?want.slice(4,-1).split(",").map(x=>x.replace(/^"|"$/g,"")).includes(String(row[col])):true;
 const queryRows=(rows,q)=>{let r=rows.filter(x=>Object.entries(q).every(([k,v])=>match(x,k,v)));
   if(String(q.order??"").includes(".desc"))r=r.sort((a,b)=>String(b[q.order.split(".")[0]]??"").localeCompare(String(a[q.order.split(".")[0]]??"")));
   return clone(r.slice(0,Number(q.limit??r.length)));};
 function capture(state,prior){
  if(state.living_world_public_appointment_outcomes?.items?.at(-1)?.planId!==prior?.world_state?.living_world_public_appointment_outcomes?.items?.at(-1)?.planId||
     state.city_clock_checkpoint_ms!==prior?.world_state?.city_clock_checkpoint_ms){
   const context={world:state,worldId,characters:roster,realMs:now,cityMs:cityTimeAt(clock,now).getTime()};
   for(const p of projectPublicAppointmentCalendar(context))calendar.set(p.planId+":"+p.characterId,p.status);
   for(const a of state.living_world_public_appointment_outcomes?.items??[]){
    if(a.status!=="met"||meetings.has(a.planId))continue;
    for(const actorId of [a.hostId,a.guestId]){
     const peer=roster.find(c=>c.id===(actorId===a.hostId?a.guestId:a.hostId));
     const memory=formatPublicAppointmentMemory({...context,actorId});
     assert.ok(memory.split("\n").some(line=>line.startsWith(peer.name+": совместное присутствие")&&line.includes(iso(a.observedCityAt).slice(11,16))),
       "both participants can recall the other person and the observed city time");
     participantMemories.add(a.planId+":"+actorId);
    }
   }
  }
  for(const item of state.living_world_execution?.journal??[])if(item.type==="cancel_journey"&&!motions.has(item.id)&&cancels.length<30){
   const prev=prior?.world_state?.per_character?.[item.actorId]??{},trip=prior?.world_state?.living_world_execution?.journeys?.[item.actorId];
   cancels.push({id:item.id,actorId:item.actorId,trip,checkpoint:prior?.last_simulated_at,cityMs:iso(item.cityMs),realAt:item.recordedAt,reason:item.reason,
    activity:prev.current_activity,previousPosition:prev.public_location_id??null,privatePosition:prev.private_zone_id??null,expectedTag:prev.living_world_trip_id??null});
  }
  for(const [map,path] of [[motions,"living_world_execution"],[invites,"living_world_public_invitations"],[meetings,"living_world_public_appointment_outcomes"],[observations,"living_world_presence"]]){
   const rows=state[path]?.items??state[path]?.events??state[path]?.journal??[];
   for(const item of rows)map.set(item.id??item.planId??item.plan_id??JSON.stringify(item),clone(item));
  }
  motionCaptures++;
 }
 const db=async(table,q={},verb="GET",body)=>{
  switch(table){
   case "bot_chat_state":return [{chat_id:"123",active_story_id:null}];
   case "bot_world_accounts":return [{world_id:worldId}];
   case "stories":return [];
   case "bot_city_positions":return [{world_id:worldId,location_id:"office"}];
   case "bot_world_states":{
    if(verb==="PATCH"){if(!["world_id","updated_at","last_simulated_at"].every(k=>match(row,k,q[k])))return [];
      const prior=row;row={...row,...clone(body)};capture(row.world_state,prior);
    }else assert.equal(verb,"GET");
    return [clone(row)];
   }
   case "bot_world_events":
   case "bot_character_private_messages":{
    const ledger=table==="bot_world_events"?events:privateMessages;
    if(verb==="POST"){
      const saved=[];for(const e of (Array.isArray(body)?body:[body]))if(!ledger.has(e.event_key)){
       const ce=clone(e);ledger.set(e.event_key,ce);saved.push(ce);}
      return saved;
    }
    return queryRows([...ledger.values()],q);
   }
   case "character_relationships":{
    if(verb==="GET")return queryRows(rels,q);
    const old=rels.find(r=>r.character_id===body.character_id&&r.target_character_id===body.target_character_id);
    if(old)Object.assign(old,clone(body));else rels.push(clone(body));
    return [clone(old??body)];
   }
   case "city_social_art":case "story_world_events":case "city_checkpoints":case "character_user_relationships":
   case "bot_character_memories":case "character_memories":return [];
   default:unknowns.add(table+":"+verb);return [];
  }
 };
 const groq={chat:{completions:{create:async request=>{
  modelCalls++;
  if(failure)throw Error("isolation: all providers unavailable");
  const w=row.world_state,cityMs=cityTimeAt(clock,now).getTime();
  const next=cityMs+4*H,privateSeed=modelCalls===1;
  const plan=readRecentlyAcceptedPublicPlans(w.living_world_public_invitations,roster,new Date(cityMs),cityMs-48*H);
  const proof=readConfirmedPlanPresence({world:w,worldId,plans:plan,realMs:now,cityMs}).find(p=>p.participant_ids?.includes(citySofiaId)&&p.participant_ids?.includes(artem));
  const result={events:[],per_character:{},public_invitations:[],public_invitation_responses:[],
   ...(privateSeed?{private_messages:[{sender_character_id:citySofiaId,recipient_character_id:alina,message_text:"Тестовый приватный разговор о выставке.",hours_ago:1}]}:{}),
   ...(proof&&proof.participant_ids?{public_meeting_dialogues:[{plan_id:proof.plan_id,occurred_at:proof.observed_city_at,turns:[
    {speaker_id:proof.participant_ids[0],text:"Откроем летний книжный клуб?"},
    {speaker_id:proof.participant_ids[1],text:"Давай начнём с одной встречи."}]}]}:{})};
  if(modelCalls===1)result.public_invitations.push({host_id:citySofiaId,guest_id:artem,location_id:"park",activity:"walk",starts_at:iso(next),ends_at:iso(next+H)});
  return {choices:[{message:{content:JSON.stringify(result)}}]};
 }}}};
 const logger={log(){},warn(...p){warnings.push(p);},error(...p){errors.push(p);}};
 const worker=()=>createWorldLifeSystem({db,groq,logger,loadWorldCharacters:async()=>roster,
   appendResidentFavorText:appendCityText,canExecutePublicMovement:async()=>true,withChatLock:async(_,f)=>f()});
 const stats=()=>{
   const state=row.world_state,cityMs=cityTimeAt(clock,now).getTime();
   const wallets=readEconomyAccounts(state.living_world_city_economy,worldId,now);
   const grants=readProjectFunding({world:state,worldId,cityMs});
   const news=readCitySocial({world:state,worldId,roster,cityMs,realMs:now,news:true})?.posts??[];
   const movements=[...motions.values()];
   const arrivals=movements.filter(x=>x.type==="arrive");
   const conversations=[...events.values()].filter(x=>x.description.includes("летний книжный клуб"));
   const attended=[...meetings.values()].filter(x=>x.status==="met");
   const byResult=kind=>attended.filter(x=>[x.hostId,x.guestId].every(id=>calendar.get(x.planId+":"+id)===kind)).length;
   assert.equal(participantMemories.size,2*attended.length,"each newly confirmed meeting reached both participants");
   const attendanceOnly=byResult("presence_confirmed"),completed=byResult("completed");
   assert.equal(attendanceOnly+completed,attended.length,"every observed meeting has a consistent public outcome");
   const completedInterviews=(state.living_world_city_interviews?.items??[]).filter(r=>r.status==="completed"&&r.endCityAt<=cityMs).length;
   assert.equal(completed,conversations.length+completedInterviews,"only recorded dialogues and completed interviews count in this fixture");
   const result={cityMs:iso(cityMs),residentCount:roster.length,modelCalls,motionCaptures,motions:movements.length,
    departures:movements.filter(x=>x.type==="depart").length,arrivals:arrivals.length,actorsMoving:new Set(arrivals.map(x=>x.actorId)).size,
    uniqueArrivalLocations:new Set(arrivals.map(x=>x.locationId)).size,sofiaArrivals:arrivals.filter(x=>x.actorId===citySofiaId).length,
    invitations:invites.size,inviteStates:Object.entries(Object.groupBy([...invites.values()],x=>x.status)).map(([k,a])=>[k,a.length]),
    meetings:attended.length,participantMemories:participantMemories.size,attendanceOnly,completed,completedInterviews,
    observations:[...observations.values()].filter(x=>x.type==="public_co_presence").length,
    confirmedConversations:conversations.length,confirmedMemories:roster.filter(p=>formatPublicAppointmentMemory({world:state,worldId,actorId:p.id,characters:roster,realMs:now,cityMs}).includes("присутствие")&&!formatPublicAppointmentMemory({world:state,worldId,actorId:p.id,characters:roster,realMs:now,cityMs}).includes("не подтверждено")).length,offscreenEvents:events.size,privateMessageRecords:privateMessages.size,
    interviewStatus:state.living_world_max_interview?.status??null,
    visibleCityText:readCityText({world:state,worldId,roster,cityMs})?.threads?.length??0,kiraTexts:(state.city_text_inbox?.rows??[]).filter(r=>r.sender===named[5].id).length,
    projectRequests:grants?.length??0,civicProjects:(state.living_world_project_funding?.items??[]).filter(r=>r.projectKey.startsWith("civic_")).length,
    fundingNews:readPublicProjectFundingNews({world:state,worldId,cityMs}).length,totalNews:news.length,
    wallets:wallets?.length??null,salariedResidents:wallets?.filter(a=>a.earned>0).length??null,spendingResidents:wallets?.filter(a=>a.spent>0&&a.actorId!==player.playerId).length??null,
    salaryPayments:wallets?.flatMap(a=>a.journal.filter(t=>t.kind==="income")).length??null,
    needRows:Object.keys(state.living_world_resident_needs??{}).length,
    planRows:Object.keys(state.living_world_resident_life_plans??{}).length,
    generatedCkptLagHours:state.city_clock_checkpoint_ms===undefined?null:(cityMs-state.city_clock_checkpoint_ms)/H,
    anchorCount:roster.filter(p=>readResidentMovementAnchor(state,p.id,new Date(now))).length,
    unknownPosition:roster.filter(p=>state.per_character?.[p.id]?.location==="Местоположение не подтверждено").length,
    cancellationReasons:Object.fromEntries(Object.entries(Object.groupBy(movements.filter(x=>x.type==="cancel_journey"),x=>x.reason)).map(([k,a])=>[k,a.length])),
    movementRevision:state.living_world_execution?.revision??0,positionSofia:state.per_character?.[citySofiaId]??null,
    lastMotion:movements.at(-1)?.recordedAt??null,warnings:warnings.length,errors:errors.length};
   if(cancels.length)result.cancelSample=cancels;
   if(errors.length)result.errorSample=errors.slice(0,2);
   if(warnings.length)result.warningSample=warnings.slice(0,2);
   if(unknowns.size)result.mockUnsupported=[...unknowns];
   return result;
 };
 return {snapshot:()=>clone(row),stats,worker,appointments(){
   const next=advanceLiveAppointmentTick({world:row.world_state,worldId,roster,realMs:now,lastSimulatedAt:row.last_simulated_at,expandedZones:true,privateEgress:true});
   if(next!==row.world_state){const prior=row;row={...row,world_state:next,updated_at:iso(now)};capture(next,prior);}
 },set now(value){now=value;},get now(){return now;},grant(first){
   const cityMs=cityTimeAt(clock,now).getTime();
   const pending=readProjectFunding({world:row.world_state,worldId,cityMs}).find(r=>r.title.startsWith("Школа"));
   if(!pending)return "no-school-request";
   const funded=resolveProjectFunding({world:row.world_state,worldId,characters:player.characters,playerId:player.playerId,cityMs,realMs:now,sequence:2,requestId:pending.id,decision:"fund"});
   if(funded.ok)row.world_state=funded.world;
   return funded.ok?"funded-school":"failed:"+funded.reason;
 }};
}
try{
 const cases=[];
 const days=Number(process.env.AUDIT_DAYS??30);
 assert([1,7,30].includes(days));
 for(const scenario of [{name:"healthy"},{name:"provider-outage",failure:true},{name:"manual-pause",pause:true,fresh:true}]){
  const h=setup(scenario);Date.now=()=>h.now;
  let worker=h.worker(),snap=h.snapshot();const results=[];
  for(let i=1;i<=days*D/(rate*STEP);i++){
   for(let j=CITY_APPOINTMENT_POLL_MS;j<=STEP;j+=CITY_APPOINTMENT_POLL_MS){
    h.now=start+(i-1)*STEP+j;h.appointments();
   }
   await worker.tick();
   if([1,7,30].some(d=>i*STEP*rate===d*D)){
    const metrics=h.stats(); if(scenario.name==="healthy"&&i*STEP*rate===D)metrics.isolatedFundingDecision=h.grant();
    results.push(metrics); worker=h.worker();
    if(process.env.AUDIT_PROGRESS)console.error(scenario.name,metrics.cityMs,metrics.arrivals,metrics.meetings);
   }
   if(scenario.pause&&i===5){assert.deepEqual(h.snapshot(),snap);break;}
  }
  cases.push({scenario:scenario.name,results:scenario.pause?[h.stats()]:results});
 }
 console.log(JSON.stringify({version:1,rate,syntheticRoster:roster.length,productionTouched:false,provider:"deterministic stub / forced failure",cases},null,2));
}finally{Date.now=realNow;}
