// Durable ordinary goals spanning 2–30 city days. Plans are intentions,
 // not evidence. Generic steps use exact saved events; named projects use committed travel.
import {createHash} from "node:crypto";
import {getCityLocation,isStripClubArea} from "../city-navigation.js";
import {cityClockPending,readCityClock} from "../city-clock.js";
import {citySofiaId} from "../city-sofia-wardrobe.js";
const DAY=86400000;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const kinds={routine:["choose_routine","try_routine","review_routine"],learning:["choose_topic","practice","review_progress"],errands:["prepare","complete_errand","review_result"],leisure:["choose_activity","try_activity","review_experience"]};
const alinaId="5cd10d42-9b81-401b-91f1-ac6c96bdaf64";
const romanId="b8b7189f-29d0-4f06-8a43-d91912128f5f";
const namedKinds=Object.freeze({
 trip_with_alina:{actor:citySofiaId,days:12,companion:alinaId,title:"Придумать короткую поездку с Алиной",
  steps:[["catch_up","Увидеться с Алиной и при случае поднять тему поездки"],["compare_options","Прикинуть варианты поездки и что понадобится в дорогу","mallshops"],["check_with_friend","Ещё раз свериться с Алиной, прежде чем что-либо бронировать"]]},
 studio_search:{actor:alinaId,days:10,title:"Подобрать помещение для студии",
  steps:[["shop_area","Присмотреться к торговому центру как к первому варианту","mallshops"],["office_area","Проверить деловой квартал как второй вариант","officelobby"],["compare_locations","Вернуться к торговому центру и сравнить варианты","mallshops"]]},
 tournament_training:{actor:romanId,days:9,title:"Подготовиться к соревнованиям",
  steps:[["training_visit","Выделить время на первую тренировку","gymweights"],["repeat_training","Вернуться в другой день и продолжить подготовку","gymweights"],["final_practice","Запланировать ещё один тренировочный визит перед подведением итогов","gymweights"]]},
});
const named = kind=>Object.hasOwn(namedKinds,kind)?namedKinds[kind]:null;
const slot = p => String(p.actorId)+(named(p.kind)?":named":"");
const limits = 100;
const maybeGoalEvidence=(v,worldId)=>typeof v==="string"&&v.length<=300&&
 v.startsWith("citygoal:"+worldId+":")&&/^(?:lw-[1-9]\d{0,15}|presence-[a-f0-9]{32}):[a-z][a-z0-9-]{1,60}$/u.test(v.slice(("citygoal:"+worldId+":").length));
const rosterOf=characters=>new Set(characters.filter(c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс").slice(0,100).map(c=>String(c.id)));
const idFor=(worldId,actorId,kind,createdAt)=>createHash("sha256").update(JSON.stringify([worldId,actorId,kind,createdAt])).digest("hex").slice(0,32);
function readPlans(previous,worldId,cityMs){
 if(previous==null)return [];
 if(previous.version!==1||!Array.isArray(previous.items)||previous.items.length>limits)return null;
 const out=[],seen=new Set();
 for(const p of previous.items){
  const spec=named(p?.kind);
  if(p?.worldId!==worldId||!key(p.actorId)||(!Object.hasOwn(kinds,p.kind)&&(!spec||spec.actor!==p.actorId))||!time(p.createdAt)||!time(p.dueAt)||p.createdAt>cityMs||p.dueAt-p.createdAt<2*DAY||p.dueAt-p.createdAt>30*DAY||p.id!==idFor(worldId,p.actorId,p.kind,p.createdAt)||!Number.isInteger(p.step)||p.step<0||p.step>3||!Array.isArray(p.evidence)||p.evidence.length!==p.step||new Set(p.evidence).size!==p.step||p.evidence.some(k=>spec?!maybeGoalEvidence(k,worldId):typeof k!=="string"||!k.startsWith("worldlife:"+worldId+":")||k.length>300)||!time(p.updatedAt)||p.updatedAt<p.createdAt||p.updatedAt>cityMs||seen.has(slot(p)))return null;
  seen.add(slot(p));
  out.push({worldId,actorId:p.actorId,kind:p.kind,id:p.id,createdAt:p.createdAt,dueAt:p.dueAt,step:p.step,evidence:[...p.evidence],updatedAt:p.updatedAt});
 }
 return out;
}
export function readLifePlanHints({previous,characters,worldId,cityMs,occupiedIds=[]}={}){
 if(!key(worldId)||!time(cityMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return [];
 const roster=rosterOf(characters),blocked=new Set(occupiedIds.map(String)),rows=readPlans(previous,worldId,cityMs);
 return (rows||[]).filter(p=>roster.has(p.actorId)&&!blocked.has(p.actorId)&&p.step<3&&cityMs<p.dueAt).map(p=>{
  const spec=named(p.kind);
  return {actor_id:p.actorId,plan_id:p.id,kind:p.kind,next_step:spec?spec.steps[p.step][0]:kinds[p.kind][p.step],
   completed_steps:p.step,due_at:new Date(p.dueAt).toISOString(),
   ...(spec?{title:spec.title,next_intention:spec.steps[p.step][1],requires_confirmed_movement:true}:{})};
 });
}
export function advanceLifePlans({previous,characters,worldId,cityMs,occupiedIds=[],proposals,progress,savedRows,runKey,realStart,realEnd}={}){
 if(!key(worldId)||!time(cityMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return previous;
 const roster=rosterOf(characters),blocked=new Set(occupiedIds.map(String)),rows=readPlans(previous,worldId,cityMs);
 // Fail closed on rewind or malformed persisted plans, without discarding history.
 if(rows===null)return previous;
 const byActor=new Map(rows.map(p=>[slot(p),p]));
 const updates=Array.isArray(progress)?progress.slice(0,12):[];
 const evidenceRows=Array.isArray(savedRows)&&typeof runKey==="string"&&runKey.startsWith("worldlife:"+worldId+":")&&time(realStart)&&time(realEnd)&&realStart<=realEnd?savedRows.slice(0,24):[];
 for(const p of rows){
  if(named(p.kind)||!roster.has(p.actorId)||blocked.has(p.actorId)||p.step>=3||cityMs>=p.dueAt||p.updatedAt>=cityMs)continue;
  const matches=updates.filter(x=>x?.actor_id===p.actorId&&x.plan_id===p.id);
  if(matches.length!==1||matches[0].step!==kinds[p.kind][p.step]||typeof matches[0].event_description!=="string"||!matches[0].event_description.trim())continue;
  const e=evidenceRows.filter(r=>r?.world_id===worldId&&r.event_type==="offscreen"&&typeof r.event_key==="string"&&r.event_key.startsWith(runKey+":event:")&&r.event_key.length<=300&&!p.evidence.includes(r.event_key)&&r.description===matches[0].event_description.trim()&&Date.parse(r.occurred_at)>=realStart&&Date.parse(r.occurred_at)<=realEnd&&Array.isArray(r.participant_ids)&&r.participant_ids.length===1&&r.participant_ids[0]===p.actorId&&Array.isArray(r.known_by)&&r.known_by.length===1&&r.known_by[0]===p.actorId);
  if(e.length!==1)continue;
  p.step++;p.evidence.push(e[0].event_key);p.updatedAt=cityMs;
 }
 const candidates=Array.isArray(proposals)?proposals.slice(0,8):[];
 let added=0;
 for(const p of candidates){
  if(added>=2)break;
  if(!roster.has(p?.actor_id)||blocked.has(p.actor_id)||!Object.hasOwn(kinds,p.kind)||!Number.isInteger(p.duration_days)||p.duration_days<2||p.duration_days>30||!time(cityMs+p.duration_days*DAY)||candidates.filter(x=>x?.actor_id===p.actor_id).length!==1)continue;
  const old=byActor.get(p.actor_id);
  // Retain a completed/expired plan for 7 days before replacement.
  if(old&&cityMs<Math.max(old.updatedAt,old.step===3?old.updatedAt:old.dueAt)+7*DAY||!old&&byActor.size>=limits)continue;
  byActor.set(p.actor_id,{worldId,actorId:p.actor_id,kind:p.kind,id:idFor(worldId,p.actor_id,p.kind,cityMs),createdAt:cityMs,dueAt:cityMs+p.duration_days*DAY,step:0,evidence:[],updatedAt:cityMs});added++;
 }
 return {version:1,items:[...byActor.values()].sort((a,b)=>slot(a).localeCompare(slot(b)))};
}

const closed=(plan,cityMs)=>plan.step===3||cityMs>=plan.dueAt;
const distinctDay=(plan,cityMs)=>!plan.step||Math.floor(cityMs/DAY)>Math.floor(plan.updatedAt/DAY);
const publicGoalPlace=id=>Boolean(getCityLocation(id)&&!getCityLocation(id).private&&!isStripClubArea(id));

function exactCityGoalEvidence(world,worldId,realMs,cityMs){
 // These are the server's committed movement and co-presence ledgers. Neither
 // a calendar row, an NPC's position string, nor the text generator can stand in for one.
 const moves=Array.isArray(world?.living_world_execution?.journal)?world.living_world_execution.journal.slice(-128):[];
 const presence=Array.isArray(world?.living_world_presence?.events)?world.living_world_presence.events.slice(-128):[];
 const byEvent=new Map();
 for(const event of [...moves,...presence]){
  const real=Date.parse(event?.recordedAt||"");
  if(event?.worldId!==worldId||!time(event.cityMs)||event.cityMs>cityMs||!Number.isFinite(real)||real>realMs||
     !publicGoalPlace(event.locationId)||!Array.isArray(event.knownBy))continue;
  const arrival=event.type==="arrive"&&Number.isSafeInteger(event.revision)&&event.revision>0&&event.id==="lw-"+event.revision&&
   /^lw-[1-9]\d{0,15}$/u.test(event.tripId||"")&&key(event.actorId)&&event.knownBy.length===1&&event.knownBy[0]===event.actorId&&event.restrictedOrigin!==true;
  const coPresence=event.type==="public_co_presence"&&/^presence-[a-f0-9]{32}$/u.test(event.id||"")&&
   Array.isArray(event.participantIds)&&event.participantIds.length===2&&new Set(event.participantIds).size===2&&
   event.participantIds.every(key)&&event.knownBy.length===2&&event.participantIds.every(id=>event.knownBy.includes(id));
  if(!arrival&&!coPresence)continue;
  const record={id:event.id,cityMs:event.cityMs,locationId:event.locationId,arrival,people:arrival?[event.actorId]:[...event.participantIds].sort()};
  if(!byEvent.has(event.id))byEvent.set(event.id,record);
  else if(JSON.stringify(byEvent.get(event.id))!==JSON.stringify(record))byEvent.set(event.id,null);
 }
 return [...byEvent.values()].filter(Boolean).sort((a,b)=>a.cityMs-b.cityMs||a.id.localeCompare(b.id));
}

function matchesNamedStep(plan, spec, event){
 const place=spec.steps[plan.step][2];
 if(place){
  // A visit to the named place is all this signal proves. The character may
  // have been there for something else; it never proves exercising or paying.
  return event.arrival&&event.people[0]===plan.actorId&&event.locationId===place;
 }
 return !event.arrival&&event.people.includes(plan.actorId)&&event.people.includes(spec.companion)&&
  ["cafe","restaurant","park","waterfront","mall","gym"].includes(getCityLocation(event.locationId)?.parent||event.locationId);
}

export function advanceNamedLifePlans({world,worldId,characters,realMs,cityMs,occupiedIds=[]}={}){
 const previous=world?.living_world_resident_life_plans;
 if(!world||!key(worldId)||!time(realMs)||!time(cityMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds)||
    world.pending_incoming_call||cityClockPending(world)||readCityClock(world.city_clock)?.paused)return previous;
 const rows=readPlans(previous,worldId,cityMs);
 if(!rows)return previous;
 const roster=rosterOf(characters),busy=new Set(occupiedIds.map(String));
 const eligible=(id)=>roster.has(id)&&!busy.has(id)&&!world.per_character?.[id]?.living_world_vacation_id;
 const evidence=exactCityGoalEvidence(world,worldId,realMs,cityMs);
 const bySlot=new Map(rows.map(p=>[slot(p),p]));
 let changed=false;
 for(const [kind,spec] of Object.entries(namedKinds)){
  if(!eligible(spec.actor)||spec.companion&&!eligible(spec.companion))continue;
  const existing=bySlot.get(spec.actor+":named");
  if(!existing){
   if(bySlot.size>=limits||!time(cityMs+spec.days*DAY))continue;
   bySlot.set(spec.actor+":named",{worldId,actorId:spec.actor,kind,id:idFor(worldId,spec.actor,kind,cityMs),
    createdAt:cityMs,dueAt:cityMs+spec.days*DAY,step:0,evidence:[],updatedAt:cityMs});changed=true;
   continue;
  }
  if(existing.step>=3)continue;
  const event=evidence.find(e=>e.cityMs>existing.updatedAt&&e.cityMs<existing.dueAt&&distinctDay(existing,e.cityMs)&&matchesNamedStep(existing,spec,e));
  if(!event)continue;
  existing.step++;existing.updatedAt=event.cityMs;
  existing.evidence.push("citygoal:"+worldId+":"+event.id+":"+event.locationId);changed=true;
 }
 return changed?{version:1,items:[...bySlot.values()].sort((a,b)=>slot(a).localeCompare(slot(b)))}:previous;
}

export function readOwnNamedPlan({world,worldId,actorId,cityMs}){
 if(!key(worldId)||!key(actorId)||!time(cityMs))return null;
 const matches=(readPlans(world?.living_world_resident_life_plans,worldId,cityMs)||[]).filter(p=>p.actorId===actorId&&named(p.kind));
 return matches.length===1?matches[0]:null;
}

export function readLifePlanFreeTimeVisit({world,worldId,actorId,cityMs}={}){
 const plan=readOwnNamedPlan({world,worldId,actorId,cityMs});
 if(!plan||closed(plan,cityMs)||!distinctDay(plan,cityMs)||cityMs<plan.createdAt+30*60_000)return null;
 const hour=new Date(cityMs).getUTCHours();
 if(hour<10||hour>=21)return null;
 const step=named(plan.kind).steps[plan.step];
 if(!step[2])return null;
 return {locationId:step[2],scheduledZoneId:step[2],activity:step[1]};
}

// Only completed, attributable help from an archived fact can become a
// project reminder. A promise, suggestion, schedule or third-party diary
// entry never counts as help, and help alone does not advance travel evidence.
const maxHelp={
 trip_with_alina:[[/(?:подобрал|наш[её]л|сравнил) (?:варианты|маршрут)[^.?!]{0,40}(?:поездки|отдыха)/iu,"Макс помог подобрать варианты поездки."],
  [/(?:прислал|показал) (?:маршрут|варианты поездки)/iu,"Макс поделился вариантами поездки."]],
 studio_search:[[/(?:прислал|показал|наш[её]л) (?:адрес|вариант|помещение)[^.?!]{0,60}(?:для студии|студии)/iu,"Макс помог найти вариант помещения для студии."]],
 tournament_training:[[/(?:составил|прислал|показал) (?:план|программу) тренировок/iu,"Макс помог с планом тренировок."]],
};
function ownArchivedProjectHelp(plan,rows,realMs){
 if(!Array.isArray(rows)||!time(realMs))return "";
 for(const row of rows.slice(0,200).sort((a,b)=>Date.parse(b?.occurred_at)-Date.parse(a?.occurred_at))){
  const at=Date.parse(row?.occurred_at||"");
  if(row?.world_id!==plan.worldId||!key(row.source_story_id)||
     typeof row.event_key!=="string"||!row.event_key.startsWith("story_fact:"+row.source_story_id+":")||
     !Array.isArray(row.known_by)||!row.known_by.includes(plan.actorId)||
     !Array.isArray(row.participant_ids)||!row.participant_ids.includes(plan.actorId)||
     !Number.isFinite(at)||at>realMs||realMs-at>30*DAY)continue;
  const authored=/^Макс\s+([^.!?]{1,140})/u.exec(String(row.description||"").trim())?.[1];
  if(!authored||/(?:^|\s)не(?:\s|$)/iu.test(authored))continue;
  for(const [pattern,label] of maxHelp[plan.kind]||[]){
   const match=pattern.exec(authored);
   if(match?.index===0)return label;
  }
 }
 return "";
}
export function formatOwnLifePlanContext({world,worldId,actorId,cityMs,confirmedStoryFacts,realMs}={}){
 const plan=readOwnNamedPlan({world,worldId,actorId,cityMs});
 if(!plan)return "";
 const spec=named(plan.kind);
 const facts=plan.evidence.map(e=>{
  const keyPart=e.split(":");
  const place=getCityLocation(keyPart.at(-1))?.name;
  return !place?null:keyPart.at(-2).startsWith("presence-")
   ? "вы с Алиной действительно находились вместе в месте «"+place+"» (тема разговора не подтверждена)"
   : "подтверждён визит в место «"+place+"» (конкретные действия там не подтверждены)";
 }).filter(Boolean);
 const help=ownArchivedProjectHelp(plan,confirmedStoryFacts,realMs);
 const current=plan.step===3?"Этапы посещений закрыты. Итог самого дела не подтверждён.":
  cityMs>=plan.dueAt?"Срок намеченных шагов прошёл. Не утверждай, что дело выполнено.":
  "Следующий шаг, пока только намерение: "+spec.steps[plan.step][1]+".";
 return ["ТВОЁ ЛИЧНОЕ ДЕЛО НА НЕСКОЛЬКО ДНЕЙ: "+spec.title+".",
  facts.length?"Подтверждённые отметки: "+facts.join("; ")+".":"Подтверждённых шагов пока нет.",
  current,help,"Не говори, что бронировал(а) поездку, арендовал(а) помещение или выступил(а), без отдельного подтверждения. Не приписывай Максу помощь: если есть подтверждённое событие именно об этом деле, помни только его конкретный вклад.",
 ].join(" ");
}
