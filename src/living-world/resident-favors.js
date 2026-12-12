import {createHash} from "node:crypto";
import {cityClockPending,readCityClock} from "../city-clock.js";
import {getCityLocation} from "../city-navigation.js";
import {groupPlanId,normalizePublicGroupPlan,mergePublicPlanResults} from "../city-group-plans.js";
import {readCityVenueCondition} from "../city-venue-life.js";
import {readConfirmedPlanPresence} from "./live-activity.js";
import {advancePublicInvitations} from "./public-invitations-bridge.js";
import {readSponsorshipSignals} from "./project-funding.js";
import {readOwnNamedPlan} from "./resident-life-plans.js";

const H=3600000, M=60000, DAY=24*H, MAX=32, OPEN=6;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const token=/^[a-f0-9]{32}$/u;
const stamp=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const digest=(...bits)=>createHash("sha256").update(JSON.stringify(bits)).digest("hex").slice(0,32);
const places=Object.freeze({
 cafe:{title:"В кафе",activity:"coffee"},park:{title:"В парке",activity:"walk"},
 restaurant:{title:"В ресторане",activity:"meal"},waterfront:{title:"На набережной",activity:"walk"},
 gym:{title:"В спортзале",activity:"workout"},
});
const types=Object.freeze({invite:"Пригласить на встречу",date:"Пригласить на свидание",relay:"Передать сообщение",
 venue:"Уточнить обстановку",progress:"Спросить о личном плане"});
const invitationKind=kind=>kind==="invite"||kind==="date";
const towardGuest=kind=>invitationKind(kind)||kind==="relay";
const validRelay=text=>typeof text==="string"&&text.trim()===text&&text.length>0&&text.length<=500&&!/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(text);
const stages=new Set(["pending","accepted","declined","invited","agreed","guest_declined","met","reported","unconfirmed","cancelled","expired"]);
const live=new Set(["pending","accepted","invited","agreed"]);
const pause=/устал|измотан|нездоров|приболел|раздраж|побыть одн|не хочет общаться/iu;
const trainZones=new Set(["gym","gymweights","gymcardio"]);
const labelName=c=>String(c?.name||"").replace(/\s+/gu," ").trim().slice(0,70);
const isAdult=c=>uuid.test(String(c?.id||""))&&/^\d{1,3}$/u.test(String(c.age))&&+c.age>=18&&+c.age<=120&&labelName(c)&&labelName(c).toLocaleLowerCase("ru-RU")!=="макс";

function readRows(world,worldId){
 const raw=world?.city_resident_favors;
 if(!raw)return [];
 if(raw.version!==1||raw.worldId!==worldId||!Array.isArray(raw.items)||raw.items.length>MAX)return null;
 const ids=new Set();
 for(const r of raw.items){
  if(!r||!token.test(r.id)||!uuid.test(r.nonce)||r.id!==digest(worldId,"favor",r.nonce)||ids.has(r.id)||
    !uuid.test(r.actorId)||!Object.hasOwn(types,r.kind)||!stages.has(r.status)||
    !stamp(r.createdAt)||!stamp(r.updatedAt)||r.updatedAt<r.createdAt||
    (towardGuest(r.kind)?(!uuid.test(r.guestId)||r.guestId===r.actorId):r.guestId!==null)||
    (invitationKind(r.kind)?(!Object.hasOwn(places,r.place)||typeof r.afterTraining!=="boolean"):
      (r.afterTraining!==false||(r.kind==="venue"? !["cafe","restaurant"].includes(r.place):r.place!==null)))||
    (r.kind==="relay"?!validRelay(r.note):r.note!=null)||
    (r.planId!==null&&!token.test(r.planId))||typeof r.report!=="string"||r.report.length>560)return null;
  ids.add(r.id);
 }
 return raw.items;
}
const writeRows=(world,worldId,items)=>({...world,city_resident_favors:{version:1,worldId,items}});
const busyResident=(world,id)=>Boolean(world.per_character?.[id]?.living_world_vacation_id)||
 pause.test(String(world.per_character?.[id]?.current_mood||""));
const formatHour=at=>new Date(at).toISOString().slice(11,16);
export function parseCityFavorAction(payload){
 if(!payload||typeof payload!=="object"||Array.isArray(payload))return null;
 const {action,nonce,id,kind,actorId,guestId,place,afterTraining,note}=payload;
 if(action==="cancel")
  return token.test(String(id||""))&&Object.keys(payload).length===2?{action,id}:null;
 if(action!=="submit"||!uuid.test(String(nonce||""))||!uuid.test(String(actorId||""))||!Object.hasOwn(types,kind)||
    Object.keys(payload).some(k=>!["action","nonce","kind","actorId","guestId","place","afterTraining","note"].includes(k)))return null;
 if(towardGuest(kind)&&(!uuid.test(String(guestId||""))||actorId===guestId))return null;
 if(invitationKind(kind)){
  if(!Object.hasOwn(places,place)||typeof afterTraining!=="boolean"||note!==undefined)return null;
 }else if(kind==="relay"){
  if(typeof note!=="string"||!validRelay(note.trim())||place!==undefined||afterTraining!==undefined)return null;
 }else if(guestId!==undefined||note!==undefined||afterTraining!==undefined||kind==="venue"&&!["cafe","restaurant"].includes(place)||kind==="progress"&&place!==undefined)return null;
 return {action,nonce:nonce.toLowerCase(),kind,actorId,guestId:guestId??null,place:place??null,afterTraining:afterTraining??false,note:note?.trim()??null};
}
export function readCityFavors({world,worldId,roster,cityMs}){
 const rows=readRows(world,worldId);
 const people=new Map((roster||[]).filter(isAdult).map(c=>[c.id,labelName(c)]));
 return {available:rows!==null,contacts:[...people].map(([id,name])=>({id,name})),items:(rows??[]).filter(r=>r.createdAt<=cityMs&&people.has(r.actorId))
  .slice(-16).reverse().map(r=>({id:r.id,actorId:r.actorId,name:people.get(r.actorId),kind:r.kind,title:types[r.kind],status:r.status,
    guest:people.get(r.guestId)??null,place:places[r.place]?.title??null,afterTraining:r.afterTraining,report:r.report,
    canCancel:["pending","accepted"].includes(r.status)}))};
}
export function changeCityFavor({world,worldId,roster,cityMs,input}){
 const rows=readRows(world,worldId),fail=message=>({ok:false,world,message});
 if(!rows||!stamp(cityMs)||!input||typeof worldId!=="string"||cityClockPending(world))return fail("Поручение пока недоступно.");
 if(input.action==="cancel"){
  const row=rows.find(r=>r.id===input.id&&r.createdAt<=cityMs&&["pending","accepted"].includes(r.status));
  if(!row)return fail("Это поручение уже нельзя отменить.");
  return {ok:true,world:writeRows(world,worldId,rows.map(r=>r===row?{...r,status:"cancelled",updatedAt:cityMs,report:"Отменено Максом до исполнения."}:r))};
 }
 if(input.action!=="submit"||!roster.some(c=>c.id===input.actorId&&isAdult(c))||
   (input.guestId&&!roster.some(c=>c.id===input.guestId&&isAdult(c))))return fail("Этот житель недоступен.");
 const id=digest(worldId,"favor",input.nonce);
 const known=rows.find(r=>r.id===id);
 if(known){
  if(["actorId","kind","guestId","place","afterTraining","note"].some(k=>(known[k]??null)!==(input[k]??null)))return fail("Поручение с этим номером уже отправлено.");
  return {ok:true,world};
 }
 if(rows.filter(r=>live.has(r.status)).length>=OPEN||rows.some(r=>r.actorId===input.actorId&&live.has(r.status)))
  return fail("Сначала дождись ответа на предыдущее поручение этому жителю.");
 const item={id,nonce:input.nonce,kind:input.kind,actorId:input.actorId,guestId:input.guestId,place:input.place,
  afterTraining:input.afterTraining,note:input.note??null,createdAt:cityMs,updatedAt:cityMs,status:"pending",report:"Ждём решения жителя.",planId:null};
 return {ok:true,world:writeRows(world,worldId,[...rows.filter(r=>live.has(r.status)||cityMs-r.updatedAt<7*DAY).slice(-MAX+1),item])};
}
function confirmedArrival(world,worldId,actorId,locations,since,cityMs,realMs){
 const entries=world?.living_world_execution?.journal;
 return Array.isArray(entries)&&entries.slice(-128).some(e=>e?.worldId===worldId&&e.type==="arrive"&&e.actorId===actorId&&
    Number.isSafeInteger(e.revision)&&e.revision>0&&e.id==="lw-"+e.revision&&/^lw-[1-9]\d{0,15}$/u.test(e.tripId||"")&&
    Array.isArray(e.knownBy)&&e.knownBy.length===1&&e.knownBy[0]===actorId&&locations.has(e.locationId)&&
    stamp(e.cityMs)&&e.cityMs>=since&&e.cityMs<=cityMs&&Number.isFinite(Date.parse(e.recordedAt))&&Date.parse(e.recordedAt)<=realMs);
}
export function residentFavorWorkDue(world,worldId,cityMs){
 const rows=readRows(world,worldId);
 return rows?.some(r=>live.has(r.status)&&cityMs>=r.updatedAt+15*M)??false;
}
function candidateInvitation(r,world,roster,cityMs){
 const now=new Date(cityMs),next=Math.ceil((cityMs+3*H)/H)*H;
 for(let start=next;start<cityMs+23*H;start+=H){
  const base={location_id:r.place,activity:places[r.place].activity,starts_at:new Date(start).toISOString(),ends_at:new Date(start+H).toISOString()};
  const plan=normalizePublicGroupPlan({...base,participant_ids:[r.actorId,r.guestId]},roster,now);
  if(!plan)continue;
  const result=advancePublicInvitations({ledger:world.living_world_public_invitations,plans:world.public_group_plans,characters:roster,now,
    proposals:[{...base,host_id:r.actorId,guest_id:r.guestId}]});
  const id=groupPlanId(plan);
  if(result.valid&&result.ledger.items.some(x=>x.id===id&&x.status==="pending")&&!world.living_world_public_invitations?.items?.some(x=>x.id===id))
   return {id,plan,ledger:result.ledger,plans:result.plans};
 }
 return null;
}
export function advanceResidentFavors({world,worldId,roster,cityMs,realMs,appendText,replay=false}){
 if(!Array.isArray(roster)||!stamp(realMs)||!residentFavorWorkDue(world,worldId,cityMs)||world.pending_incoming_call||
   cityClockPending(world)||readCityClock(world.city_clock)?.paused||typeof appendText!=="function")return world;
 const rows=readRows(world,worldId),people=new Map(roster.filter(isAdult).map(c=>[c.id,c]));
 let next=world,changed=false;
 const out=rows.map(r=>{
  if(!live.has(r.status)||cityMs<r.updatedAt+15*M||(replay&&r.status==="pending"))return r;
  const actor=people.get(r.actorId),guest=people.get(r.guestId);
  const post=(status,report,patch={})=>{
   const updated={...r,...patch,status,report,updatedAt:cityMs};
   const saved=appendText({world:next,worldId,roster,senderId:r.actorId,recipientId:"max",text:report,eventKey:"favor:"+r.id+":"+status,cityMs});
   // Keep the evidence-backed state even if the bounded inbox is unavailable.
   if(saved&&saved!==next)next=saved;
   changed=true;return updated;
  };
  if(!actor||towardGuest(r.kind)&&!guest){
   changed=true;return {...r,status:"unconfirmed",report:"Поручение не подтверждено: житель недоступен.",updatedAt:cityMs};
  }
  const guestName=labelName(guest);
  if(cityMs-r.createdAt>2*DAY)return post("expired","Время вышло. Подтверждённого результата нет.");
  if(r.status==="pending"){
   const loyalty=readSponsorshipSignals({world:next,worldId,actorId:r.actorId,cityMs}).loyalty;
   const interest=Number(actor.initiative)||5;
   const chance=Math.min(88,Math.max(20,40+interest*3+loyalty));
   const decides=parseInt(digest(r.id,"resident-decision").slice(0,4),16)%100;
   if(busyResident(next,r.actorId)||decides>=chance)
    return post("declined","Сегодня не возьмусь. Спасибо, что спросил.");
   if(invitationKind(r.kind))return post("accepted",r.afterTraining?"Попробую после визита в зал. За чужой ответ не обещаю.":"Могу предложить встречу. Решение будет за вторым человеком.");
   return post("accepted",r.kind==="progress"?"Могу рассказать, что у меня с этим планом.":r.kind==="relay"?"Могу передать. За чужой ответ не обещаю.":"Посмотрю, когда буду на месте.");
  }
  if(r.status==="accepted"&&r.kind==="progress"){
   const plan=readOwnNamedPlan({world:next,worldId,actorId:r.actorId,cityMs});
   const steps=plan?.evidence?.filter(e=>typeof e==="string"&&e.startsWith("citygoal:"+worldId+":lw-")).length||0;
   return post("reported",steps?"Есть подтверждённый прогресс по моему плану. Сколько шагов получилось: "+steps+".":"Пока нечего подтвердить по моему плану. Обещать результат не буду.");
  }
  if(r.status==="accepted"&&r.kind==="venue"){
   if(!confirmedArrival(next,worldId,r.actorId,new Set([r.place,...(r.place==="cafe"?["cafehall","cafewindow","cafepatio"]:["resthall","restterrace"])]),r.updatedAt,cityMs,realMs))return r;
   if(replay)return post("reported","Я заходил туда. Как там сейчас, не скажу.");
   const venue=readCityVenueCondition({world:next,worldId,roster,locationId:r.place,realMs,cityMs});
   return post("reported",venue?.notice||"Добраться получилось. "+(venue?.crowdLabel?venue.crowdLabel+".":"Насколько сейчас людно, не скажу."));
  }
  if(r.status==="accepted"&&r.kind==="relay"){
   if(busyResident(next,r.actorId))return r;
   const delivered=appendText({world:next,worldId,roster,senderId:r.actorId,recipientId:r.guestId,
     text:"Макс попросил передать: «"+r.note+"»",eventKey:"favor:"+r.id+":relay",cityMs});
   if(!delivered||delivered===next)return r;
   next=delivered;
   return post("reported","Сообщение передано. Ответа от адресата пока не подтверждаю.");
  }
  if(r.status==="accepted"&&invitationKind(r.kind)){
   if(r.afterTraining&&!confirmedArrival(next,worldId,r.actorId,trainZones,r.updatedAt,cityMs-H,realMs))return r;
   if(busyResident(next,r.actorId))return r;
   const candidate=candidateInvitation(r,next,roster,cityMs);
   if(!candidate)return r;
   next={...next,living_world_public_invitations:candidate.ledger,public_group_plans:candidate.plans};
   const guestMessage=(r.kind==="date"?"Хочешь сходить на свидание ":"Хочешь встретиться ")+places[r.place].title.toLocaleLowerCase("ru-RU")+"? Предлагаю "+formatHour(Date.parse(candidate.plan.starts_at))+" (время города). Если не подходит, всё нормально.";
   next=appendText({world:next,worldId,roster,senderId:r.actorId,recipientId:r.guestId,text:guestMessage,eventKey:"favor:"+r.id+":invite",cityMs})||next;
   return post("invited","Приглашение для «"+guestName+"» отправлено. Пока без ответа.",{planId:candidate.id});
  }
  const row=next.living_world_public_invitations?.items?.find(x=>x.id===r.planId&&x.hostId===r.actorId&&x.guestId===r.guestId);
  if(!row)return post("unconfirmed","Не могу подтвердить, чем закончилось приглашение.");
  if(r.status==="invited"){
   if(row.status==="declined")return post("guest_declined","Приглашение отклонено. Не настаиваю.");
   if(row.status==="expired"||row.status==="pending"&&Date.parse(row.plan.starts_at)<=cityMs)
    return post("unconfirmed","Ответ на приглашение не подтверждён. Встречу не считаю состоявшейся.");
   if(row.status==="accepted")return post("agreed","Приглашение принято. Пока только договорились, встречи ещё не подтверждаю.");
   // Allow the existing simulator first chance to respond. If it has
   // not done so, use only this guest's initiative/current state, never
   // the sponsor's score. A decline carries no relationship penalty.
   if(cityMs>=r.updatedAt+90*M&&row.status==="pending"){
    const voluntaryChance=Math.min(78,Math.max(32,44+(Number(guest.initiative)||5)*3));
    const willing=!busyResident(next,r.guestId)&&parseInt(digest(r.planId,r.guestId,"guest-decision").slice(0,4),16)%100<voluntaryChance;
    const answer=advancePublicInvitations({ledger:next.living_world_public_invitations,plans:next.public_group_plans,characters:roster,
      now:new Date(cityMs),responses:[{invitation_id:r.planId,actor_id:r.guestId,decision:willing?"accept":"decline"}]});
    const confirmed=answer.valid&&answer.ledger.items.some(x=>x.id===r.planId&&x.status===(willing?"accepted":"declined"));
    if(confirmed){
     next={...next,living_world_public_invitations:answer.ledger,public_group_plans:answer.plans};
     next=appendText({world:next,worldId,roster,senderId:r.guestId,recipientId:r.actorId,
       text:willing?"Да, мне подходит. Договорились.":"Спасибо за приглашение. В этот раз не получится.",
       eventKey:"favor:"+r.id+":guest-answer",cityMs})||next;
     return willing?post("agreed","Приглашение принято. Пока только договорились, встречи ещё не подтверждаю."):
       post("guest_declined","Приглашение отклонено. Не настаиваю.");
    }
   }
   return r;
  }
  if(r.status==="agreed"&&Date.parse(row.plan.ends_at)<=cityMs){
   const evidence=readConfirmedPlanPresence({world:next,worldId,plans:[row.plan],cityMs,realMs});
   const result=mergePublicPlanResults(next.public_group_plan_results,[],roster,new Date(cityMs)).find(x=>x.plan_id===r.planId);
   if(evidence.some(e=>e.plan_id===r.planId)||result?.status==="completed")
    return post("met","Мы действительно были вместе "+places[r.place].title.toLocaleLowerCase("ru-RU")+". Других выводов из встречи не делаю.");
   return post("unconfirmed","Договорённость была, но подтвердить встречу не могу.");
  }
  return r;
 });
 return changed?writeRows(next,worldId,out):world;
}
