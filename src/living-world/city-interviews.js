// Interview actions are part of the simulator's commit, never inferred
// from acceptance, plans or a model writing that two people met.
import {readCityClock,cityClockPending} from "../city-clock.js";
import {groupPlanId} from "../city-group-plans.js";
import {projectWorldLocation} from "../city-world-location.js";
import {readCityVenueIncidentNews} from "../city-venue-life.js";
import {readPublicProjectFundingNews} from "./project-funding.js";
import {advancePublicInvitations} from "./public-invitations-bridge.js";
import {readConfirmedPlanPresence} from "./live-activity.js";

const M=60_000,H=60*M,D=24*H,MAX=24;
const phases=new Set(["invited","asked","completed","missed"]);
const key=v=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,80}$/u.test(v)&&!["__proto__","constructor","prototype","max","__player__"].includes(v);
const eventKey=v=>typeof v==="string"&&/^[a-zA-Z0-9_:-]{1,100}$/u.test(v);
const planKey=v=>typeof v==="string"&&/^[a-f0-9]{32}$/u.test(v);
const stamp=n=>Number.isSafeInteger(n)&&n>=0&&n<=8_640_000_000_000_000;
const date=s=>typeof s==="string"?Date.parse(s):NaN;
const iso=n=>new Date(n).toISOString();
const profileOf=p=>p?.citySchedule?.profile_key;
const name=p=>typeof p?.name==="string"?p.name.replace(/\s+/gu," ").trim().slice(0,55):"";
const adults=p=>key(p?.id)&&/^\d{1,3}$/u.test(String(p.age??"").trim())&&Number(p.age)>=18&&Number(p.age)<=120&&name(p)&&name(p).toLocaleLowerCase("ru-RU")!=="макс";
function role(characters,profile){
 const candidates=characters.filter(p=>profileOf(p)===profile&&adults(p));
 return candidates.length===1?candidates[0]:null;
}

const topics=Object.freeze({
 park_funding:{
  role:"city-mayor", title:"Интервью: что известно об освещении парка", topic:"cityhall",
  ask:"Что уже подтверждено по освещению аллей: выделение средств или сами работы?",
  answer:"Подтверждён только целевой игровой взнос на освещение аллей. Выполнение работ пока не подтверждено.",
  report:"Участники обсудили целевой игровой взнос на освещение аллей. Выделение средств подтверждено; подтверждения завершённых работ пока нет.",
 },
 cafe_wind:{
  role:"maria_barista", title:"Интервью: почему кафе закрывало террасу", topic:"cafe",
  ask:"Почему обслуживание на террасе прерывалось? Что происходило в основном зале?",
  answer:"Террасу временно закрыли из-за сильных порывов ветра. Основной зал продолжал работать.",
  report:"Террасу временно закрыли из-за сильных порывов ветра. Основной зал тогда продолжал работать.",
 },
});

function sources(world,worldId,cityMs){
 const park=readPublicProjectFundingNews({world,worldId,cityMs})
  .filter(e=>e.discussionTopic==="cityhall"&&e.title==="Макс поддержал проект: Освещение аллей городского парка")
  .map(e=>({id:e.key,at:e.at,topic:"park_funding"}));
 const cafe=readCityVenueIncidentNews({world,worldId,cityMs})
  .filter(e=>e.discussionTopic==="cafe"&&e.title==="Кафе закрыло террасу из-за ветра")
  .map(e=>({id:e.key,at:e.at,topic:"cafe_wind"}));
 return [...park,...cafe].filter(e=>eventKey(e.id)&&stamp(e.at)&&e.at<=cityMs);
}

function readLedger(world,worldId){
 const raw=world?.living_world_city_interviews;
 if(raw==null)return [];
 if(raw.version!==1||raw.worldId!==worldId||!Array.isArray(raw.items)||raw.items.length>MAX)return null;
 const plans=new Set(),used=new Set();
 for(const r of raw.items){
  if(!r||!planKey(r.planId)||!eventKey(r.sourceId)||!Object.hasOwn(topics,r.topic)||!phases.has(r.status)||
     !key(r.hostId)||!key(r.guestId)||r.hostId===r.guestId||plans.has(r.planId)||used.has(r.sourceId)||
     !stamp(r.sourceAt)||!stamp(r.createdCityAt)||r.sourceAt>r.createdCityAt||!stamp(r.endCityAt)||r.createdCityAt>=r.endCityAt||
     !Array.isArray(r.turns)||r.turns.length>2)return null;
  if(r.status==="invited"&&r.turns.length!==0||r.status==="asked"&&r.turns.length!==1||
     r.status==="completed"&&r.turns.length!==2||r.status==="missed"&&r.turns.length>1)return null;
  for(let i=0;i<r.turns.length;i++){
   const t=r.turns[i],p=r.turns[i-1];
   if(t?.actorId!==(i===0?r.hostId:r.guestId)||t.text!==(i===0?topics[r.topic].ask:topics[r.topic].answer)||
      !stamp(t.realAt)||!stamp(t.cityAt)||t.cityAt<r.createdCityAt||t.cityAt>=r.endCityAt||
      (p&&(t.realAt<=p.realAt||t.cityAt<=p.cityAt)))return null;
  }
  plans.add(r.planId);used.add(r.sourceId);
 }
 return raw.items;
}
const invitationOf=(world,r)=>(Array.isArray(world.living_world_public_invitations?.items)?world.living_world_public_invitations.items:[]).find(x=>
 x.id===r.planId&&x.hostId===r.hostId&&x.guestId===r.guestId&&x.plan?.activity==="interview"&&x.plan.location_id==="cafe"&&
 Array.isArray(x.plan.participant_ids)&&x.plan.participant_ids.length===2&&x.plan.participant_ids.includes(r.hostId)&&
 x.plan.participant_ids.includes(r.guestId)&&groupPlanId(x.plan)===r.planId&&date(x.plan.ends_at)===r.endCityAt);

function hasInterviewPresence(world,worldId,row,plan,realMs,cityMs){
 if(cityMs<date(plan.starts_at)||cityMs>=date(plan.ends_at))return false;
 const now=new Date(realMs);
 if(![row.hostId,row.guestId].every(id=>{
  const p=projectWorldLocation({world_state:world},id,now);
  return p?.locationId===plan.location_id&&date(p.observedAt)>=realMs-15*M;
 }))return false;
 return readConfirmedPlanPresence({worldId,world,plans:[plan],realMs,cityMs}).length===1;
}
const isUnfinished=r=>r.status==="invited"||r.status==="asked";
function interviewCandidate({world,worldId,characters,cityMs,items}){
 if(items.some(r=>isUnfinished(r)||cityMs-r.createdCityAt<2*D))return null;
 const journalist=role(characters,"city-journalist");
 if(!journalist||world.per_character?.[journalist.id]?.living_world_vacation_id)return null;
 for(const source of sources(world,worldId,cityMs).sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id))){
  if(cityMs-source.at>5*D||items.some(r=>r.sourceId===source.id))continue;
  const guest=role(characters,topics[source.topic].role);
  if(!guest||guest.id===journalist.id||world.per_character?.[guest.id]?.living_world_vacation_id)continue;
  return {source,journalist,guest};
 }
 return null;
}

export function advanceCityInterviews({world,worldId,characters,realMs,cityMs,allowProposals=true}={}){
 if(!world||!key(worldId)||!Array.isArray(characters)||characters.length>100||!stamp(realMs)||!stamp(cityMs)||
    world.pending_incoming_call||cityClockPending(world)||readCityClock(world.city_clock)?.paused)return world;
 const previous=readLedger(world,worldId);if(!previous)return world;
 let changed=false;
 const items=previous.map(r=>{
  if(!isUnfinished(r))return r;
  const invitation=invitationOf(world,r);
  if(cityMs>=r.endCityAt||["declined","expired"].includes(invitation?.status)){
   changed=true;return {...r,status:"missed"};
  }
  const topic=topics[r.topic],resolvedAt=date(invitation?.resolvedAt);
  if(invitation?.status!=="accepted"||!Number.isFinite(resolvedAt)||resolvedAt<r.createdCityAt||resolvedAt>=date(invitation.plan.starts_at)||
     role(characters,"city-journalist")?.id!==r.hostId||role(characters,topic.role)?.id!==r.guestId||
     !hasInterviewPresence(world,worldId,r,invitation.plan,realMs,cityMs))return r;
  if(r.status==="invited"){
   changed=true;
   return {...r,status:"asked",turns:[{actorId:r.hostId,text:topic.ask,realAt:realMs,cityAt:cityMs}]};
  }
  const question=r.turns[0];
  if(realMs-question.realAt<M||cityMs<=question.cityAt)return r;
  changed=true;
  return {...r,status:"completed",turns:[question,{actorId:r.guestId,text:topic.answer,realAt:realMs,cityAt:cityMs}]};
 });

 const candidate=allowProposals&&interviewCandidate({world,worldId,characters,cityMs,items});
 const checkpoint={version:1,worldId,items};
 if(!candidate)return changed?{...world,living_world_city_interviews:checkpoint}:world;
 const {source,journalist,guest}=candidate;
 const soon=Math.ceil((cityMs+3*H)/(30*M))*30*M;
 for(let start=soon;start+H<=cityMs+D;start+=30*M){
  const hour=new Date(start).getUTCHours();
  if(hour<9||hour>=21)continue;
  const proposal={host_id:journalist.id,guest_id:guest.id,location_id:"cafe",activity:"interview",starts_at:iso(start),ends_at:iso(start+H)};
  const result=advancePublicInvitations({ledger:world.living_world_public_invitations,plans:world.public_group_plans,proposals:[proposal],responses:[],characters,now:new Date(cityMs)});
  const accepted=result.valid&&result.ledger.items.find(r=>r.status==="pending"&&r.hostId===journalist.id&&r.guestId===guest.id&&r.plan?.activity==="interview"&&r.plan.starts_at===proposal.starts_at);
  if(!accepted||items.some(r=>r.planId===accepted.id))continue;
  const next={planId:accepted.id,hostId:journalist.id,guestId:guest.id,sourceId:source.id,sourceAt:source.at,
   topic:source.topic,createdCityAt:cityMs,endCityAt:start+H,status:"invited",turns:[]};
  return {...world,living_world_public_invitations:result.ledger,public_group_plans:result.plans,
   living_world_city_interviews:{...checkpoint,items:[...items,next].slice(-MAX)}};
 }
 return changed?{...world,living_world_city_interviews:checkpoint}:world;
}

export function cityInterviewsWorkDue(world,worldId,cityMs){
 const items=readLedger(world,worldId);
 return !!items?.some(r=>isUnfinished(r)&&cityMs>=r.endCityAt);
}

export function readCityInterviewNews({world,worldId,roster,cityMs}={}){
 if(!stamp(cityMs)||!Array.isArray(roster))return [];
 const journalist=role(roster,"city-journalist");
 if(!journalist)return [];
 const support=new Map(sources(world,worldId,cityMs).map(x=>[x.id,x]));
 return (readLedger(world,worldId)||[]).filter(r=>{
  if(r.status!=="completed"||r.hostId!==journalist.id||role(roster,topics[r.topic].role)?.id!==r.guestId)return false;
  const source=support.get(r.sourceId),publicationAt=r.turns[1].cityAt+20*M;
  return !!source&&source.topic===r.topic&&source.at===r.sourceAt&&publicationAt<=cityMs&&cityMs-publicationAt<=7*D;
 }).sort((a,b)=>b.turns[1].cityAt-a.turns[1].cityAt).slice(0,4).map(r=>{
  const topic=topics[r.topic];
  return {key:"interview:"+r.planId,at:r.turns[1].cityAt+20*M,title:topic.title,
   text:topic.report,discussionTopic:topic.topic,byline:name(journalist)};
 });
}

export function formatOwnCityInterviewContext({world,worldId,actorId,cityMs}={}){
 if(!stamp(cityMs)||!key(actorId))return "";
 const entries=(readLedger(world,worldId)||[]).filter(r=>
  [r.hostId,r.guestId].includes(actorId)&&r.status==="completed"&&r.turns[1].cityAt<=cityMs&&cityMs-r.turns[1].cityAt<=7*D);
 return entries.slice(-2).map(r=>"Твоё состоявшееся игровое интервью: "+topics[r.topic].title+". Краткий факт: "+topics[r.topic].report).join("\n");
}
