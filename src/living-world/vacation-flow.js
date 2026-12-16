// Confirmed world state only. A reservation is not a departure, a due date
// is not an arrival, and a private experience is not a dialogue with Max.
import {cityClockPending,readCityClock} from "../city-clock.js";
import {getCityLocation,isSharedHomeLocation} from "../city-navigation.js";
import {isPublicMovementLocation,projectWorldLocation} from "../city-world-location.js";
import {confirmedSharedHome} from "../shared-home-presence.js";
import {readPublicGroupPlans} from "../city-group-plans.js";
import {projectCityPlayerInvitations} from "../city-player-invitations.js";
import {citySofiaId} from "../city-sofia-wardrobe.js";
import {cityArtemId,cityVladId,cityDmitryId} from "../city-story-compositions.js";
import {readSofiaRelationshipTrial} from "./sofia-relationship-trial.js";
import {financeRoster} from "./finance-player.js";
import {applyCommerceAction} from "./city-inventory.js";
import {CITY_COAST_LABEL,CITY_COAST_VOUCHER,CITY_VACATION_DAY,CITY_VACATION_HOME_HOLD} from "./vacation-config.js";

const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/u.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const hex=v=>typeof v==="string"&&/^[a-f0-9]{32}$/u.test(v);
const stamp=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const isAdult=c=>/^\d{1,3}$/u.test(String(c?.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120;
const isSofia=c=>String(c?.name??"").trim().toLocaleLowerCase("ru-RU")==="софия";
const statusKey="living_world_vacations";
const source=(world,id,suffix)=>"worldlife:"+world+":vacation:"+id+":"+suffix;
const stages=new Set(["accepted","away","returned"]);
const plans=[
 "Прогулка вдоль берега, обед на открытой террасе и тихий вечер под шум моря.",
 "Утро у моря, прогулка до обзорной площадки и чай с видом на закат.",
 "Прогулка по набережной, чтение у воды и ужин на летней террасе.",
];

// A private, owner-directed trip is independent of gifts and wallets.
export const groupVacationField="living_world_group_vacation";
const groupFlightMs=90*60000, groupStayMs=3*CITY_VACATION_DAY;
const readGroup=(world,worldId)=>{
 const row=world?.[groupVacationField], ids=row?.participantIds;
 return row?.version===1&&row.worldId===worldId&&hex(row.id)&&
  Array.isArray(ids)&&ids.length===4&&ids.every(key)&&new Set(ids).size===ids.length&&
  stamp(row.createdRealAt)&&["scheduled","flying","away","returned"].includes(row.status)?row:null;
};
const groupDue=r=>r.arriveCityAt+groupStayMs;
const coastSharedHour=60;
const coastCast=[citySofiaId,cityArtemId,cityVladId,cityDmitryId];
const isCoastCast=ids=>coastCast.every(id=>ids.includes(id));
function ownSharedCoastMemory(row,actorId,cityMs,realMs){
 const m=row.sharedMemory;
 if(row.sharedMeetingPlanned!==true||row.romancePlan!=="coast-v1"||!isCoastCast(row.participantIds)||
    !row.participantIds.includes(actorId)||!stamp(row.arriveCityAt)||!stamp(row.arriveRealAt)||
    m?.id!==row.id+"-all"||!stamp(m.cityMs)||m.cityMs<row.arriveCityAt+coastSharedHour*3600000||
    m.cityMs>=groupDue(row)||m.cityMs>cityMs||!stamp(m.realMs)||m.realMs<=row.arriveRealAt||m.realMs>realMs)return "";
 return " ОБЩЕЕ ВОСПОМИНАНИЕ: в конце отпуска София, Артём, Влад и Дмитрий встретились вчетвером. Сохранён только факт встречи. Вспоминай от первого лица, если тема уместна; не выдавай несохранённые подробности за общий факт.";
}
const coastLoveStories=[
 {partner:cityArtemId,name:"Артём",hour:6,note:"После вечерней прогулки Артём предложил остаться вдвоём. София сама потянулась за поцелуем; оба подтвердили, что хотят продолжить. Они провели страстную ночь. Софии запомнилось, как спокойно они говорили о желаниях и границах."},
 {partner:cityVladId,name:"Влад",hour:28,note:"После танца на террасе София сама предложила Владу уединиться. Он ответил, что тоже этого хотел. Их близость была дерзкой и игривой; Софии запомнился их смех после того, как стихла музыка."},
 {partner:cityDmitryId,name:"Дмитрий",hour:51,note:"Дмитрий дождался, пока София сама позовёт его после позднего ужина. Они открыто сказали, чего хотят друг от друга, и провели страстный вечер вдвоём. Софии запомнилась нежность, с которой он остался рядом после."},
];
function ownGroupLoveMemories(row,actorId,cityMs,realMs){
 if(row?.romancePlan!=="coast-v1"||!stamp(row.arriveCityAt)||!stamp(row.arriveRealAt)||
   !Array.isArray(row.privateMemories)||row.privateMemories.length>coastLoveStories.length)return [];
 const seen=new Set(), own=[];
 for(const m of row.privateMemories){
  const scene=coastLoveStories.find(v=>v.partner===m?.partnerId);
  if(!scene||m.id!==row.id+"-"+scene.partner||seen.has(scene.partner)||
   !row.participantIds.includes(scene.partner)||!row.participantIds.includes(citySofiaId)||
   !stamp(m.cityMs)||m.cityMs<row.arriveCityAt+scene.hour*3600000||m.cityMs>=groupDue(row)||
   !stamp(m.realMs)||m.realMs<=row.arriveRealAt)return [];
  seen.add(scene.partner);
  if(m.cityMs<=cityMs&&m.realMs<=realMs&&(actorId===citySofiaId||actorId===scene.partner)){
   own.push(new Date(m.cityMs).toISOString()+" — "+scene.note);
  }
 }
 return own;
}
function advanceGroupLoveMemories({row,world,worldId,realMs,cityMs}){
 if(row.romancePlan!=="coast-v1"||cityMs>=groupDue(row))return row;
 const partners=readSofiaRelationshipTrial({world,worldId,realMs});
 if(partners.length!==3||!row.participantIds.includes(citySofiaId)||partners.some(id=>!row.participantIds.includes(id)))return row;
 const prior=row.privateMemories??[];
 if(!Array.isArray(prior)||prior.length>3||ownGroupLoveMemories(row,citySofiaId,cityMs,realMs).length!==prior.length)return row;
 const next=coastLoveStories.find(scene=>cityMs>=row.arriveCityAt+scene.hour*3600000&&!prior.some(m=>m.partnerId===scene.partner));
 if(next)return {...row,privateMemories:[...prior,{id:row.id+"-"+next.partner,partnerId:next.partner,cityMs,realMs}]};
 if(row.sharedMeetingPlanned===true&&row.sharedMemory===undefined&&prior.length===coastLoveStories.length&&
    isCoastCast(row.participantIds)&&cityMs>=row.arriveCityAt+coastSharedHour*3600000)
  return {...row,sharedMemory:{id:row.id+"-all",cityMs,realMs}};
 return row;
}
export const hasGroupVacationWork=world=>["scheduled","flying","away"].includes(world?.[groupVacationField]?.status);
export function advanceGroupVacation({world,worldId,characters,realMs,cityMs,blocked=false,occupiedIds=[]}={}){
 const row=readGroup(world,worldId);
 if(!row||row.status==="returned"||blocked||!Array.isArray(occupiedIds)||cityClockPending(world)||
   readCityClock(world.city_clock)?.paused||world.pending_incoming_call||
   !stamp(realMs)||!stamp(cityMs)||realMs<=row.createdRealAt)return world;
 const f=financeRoster(characters,worldId,world.living_world_finance_player_id);
 if(!f)return world;
 const cast=row.participantIds.map(id=>f.characters.find(c=>String(c.id)===id&&id!==f.playerId&&isAdult(c)));
 if(cast.some(c=>!c)||cast.filter(isSofia).length!==1)return world;
 const people=world.per_character??{}, busy=new Set(occupiedIds.map(String));
 if(row.participantIds.some(id=>busy.has(id)||!people[id]||people[id].living_world_trip_id||people[id].hotel_booking_id))return world;
 if(row.status==="scheduled"){
  if(row.participantIds.some(id=>residentIsVacationing(world,id)||hasAppointment(world,f.characters,id,cityMs,groupFlightMs+groupStayMs)))return world;
  if(!stamp(cityMs+groupFlightMs+groupStayMs))return world;
  const next={...people};
  for(const id of row.participantIds){
   const {living_world_home_rest,living_world_home_egress,city_npc_home_arrival,...p}=people[id];
   next[id]={...p,living_world_vacation_id:row.id,location:"В отъезде",current_activity:"Перелёт на побережье",
     public_location_id:null,public_location_at:null,public_movement:null,private_zone_id:null,private_zone_at:null,shared_home_at:null,shared_home_morning:false};
  }
  return {...world,per_character:next,[groupVacationField]:{...row,status:"flying",departCityAt:cityMs,departRealAt:realMs}};
 }
 if(!stamp(row.departCityAt)||!stamp(row.departRealAt)||realMs<=row.departRealAt||
    row.participantIds.some(id=>people[id].living_world_vacation_id!==row.id))return world;
 if(row.status==="flying"){
  if(cityMs<row.departCityAt+groupFlightMs||!stamp(cityMs+groupStayMs))return world;
  const next={...people};
  for(const id of row.participantIds)next[id]={...people[id],current_activity:"Отдых за городом"};
  return {...world,per_character:next,[groupVacationField]:{...row,status:"away",arriveCityAt:cityMs,arriveRealAt:realMs}};
 }
 if(!stamp(row.arriveCityAt)||!stamp(row.arriveRealAt)||realMs<=row.arriveRealAt)return world;
 if(cityMs<groupDue(row)){
  const advanced=advanceGroupLoveMemories({row,world,worldId,realMs,cityMs});
  return advanced===row?world:{...world,[groupVacationField]:advanced};
 }
 const next={...people},at=new Date(realMs).toISOString();
 for(const c of cast){
  const id=String(c.id), {living_world_vacation_id,...p}=people[id],home=isSofia(c);
  const arrival=home?"homeliving":"residential";
  next[id]={...p,location:getCityLocation(arrival).name,current_activity:"Вернулся с отдыха",
   public_location_id:home?null:arrival,public_location_at:home?null:at,public_movement:null,
   ...(home?{}:{living_world_last_public_position:{locationId:arrival,observedAt:at}}),
   private_zone_id:home?arrival:null,private_zone_at:home?at:null,shared_home_at:null,shared_home_morning:false,
   living_world_vacation_rest_until:cityMs+CITY_VACATION_HOME_HOLD,last_background_update_at:at};
 }
 return {...world,per_character:next,[groupVacationField]:{...row,status:"returned",returnedCityAt:cityMs,returnedRealAt:realMs}};
}

export function readVacations(world,worldId,realMs,cityMs){
 if(!key(worldId)||!stamp(realMs)||!stamp(cityMs))return null;
 const raw=world?.[statusKey], inventory=world?.living_world_city_inventory;
 if(raw==null)return [];
 if(raw.version!==1||raw.worldId!==worldId||!Array.isArray(raw.records)||raw.records.length>100||!Array.isArray(inventory?.gifts)||!Array.isArray(inventory?.items))return null;
 const seen=new Set(),active=new Set();
 for(const r of raw.records){
  const g=inventory.gifts.find(g=>g.id===r?.id),item=inventory.items.find(i=>i.id===g?.itemId);
  if(!hex(r?.id)||seen.has(r.id)||!key(r.actorId)||!stages.has(r.status)||!g||g.status!=="accepted"||g.resolutionKey!==source(worldId,r.id,"accept")||g.toId!==r.actorId||
       item?.sku!==CITY_COAST_VOUCHER||item.ownerId!==r.actorId||item.quantity!==1||!stamp(r.acceptedCityAt)||r.acceptedCityAt>cityMs||
       !stamp(g.resolvedRealAt)||g.resolvedRealAt>realMs)return null;
  seen.add(r.id);
  if(r.status!=="returned"){
   if(active.has(r.actorId))return null;
   active.add(r.actorId);
  }
  if(r.status==="accepted"){
   if(r.departCityAt!==undefined||r.dueCityAt!==undefined||r.returnedCityAt!==undefined||r.returnId!==undefined)return null;
   continue;
  }
  if(item.usage?.consumed!==1||!getCityLocation(r.returnId)||
    !(r.returnId==="homeliving"||isPublicMovementLocation(r.returnId))||
    !stamp(r.departCityAt)||r.departCityAt<r.acceptedCityAt||r.departCityAt>cityMs||!stamp(r.departRealAt)||r.departRealAt<=g.resolvedRealAt||r.departRealAt>realMs||
    !stamp(r.dueCityAt)||r.dueCityAt-r.departCityAt!==CITY_VACATION_DAY)return null;
  if(r.status==="away"){
   if(r.returnedCityAt!==undefined||r.returnedRealAt!==undefined)return null;
  }else if(!stamp(r.returnedCityAt)||r.returnedCityAt<r.dueCityAt||r.returnedCityAt>cityMs||!stamp(r.returnedRealAt)||r.returnedRealAt<=r.departRealAt||r.returnedRealAt>realMs)return null;
 }
 return structuredClone(raw.records);
}

export const hasVacationMarker=person=>hex(person?.living_world_vacation_id);
export const residentIsVacationing=(world,id)=>hasVacationMarker(world?.per_character?.[String(id)]);

export function hasVacationWork(world) {
 const rows=world?.[statusKey]?.records,inv=world?.living_world_city_inventory;
 return Boolean(Array.isArray(rows)&&rows.some(r=>r?.status!=="returned")||
  Array.isArray(inv?.gifts)&&Array.isArray(inv?.items)&&inv.gifts.some(g=>g?.status==="pending"&&inv.items.some(i=>i?.id===g.itemId&&i.sku===CITY_COAST_VOUCHER)));
}

function hasAppointment(world,characters,id,cityMs,duration=CITY_VACATION_DAY){
 const end=cityMs+duration;
 return projectCityPlayerInvitations(world,characters,cityMs).some(p=>p.characterId===id&&p.status==="accepted"&&p.startsAt<end&&p.endsAt>cityMs)||
   readPublicGroupPlans(world.public_group_plans,characters,new Date(cityMs)).some(p=>p.participant_ids.includes(id)&&Date.parse(p.starts_at)<end&&Date.parse(p.ends_at)>cityMs);
}

function returnAnchor(world,c,realMs){
 const row={world_state:world},now=new Date(realMs);
 const point=projectWorldLocation(row,c.id,now);
 if(isSofia(c)&&(point||confirmedSharedHome(row,c,now)))return "homeliving";
 return isPublicMovementLocation(point?.locationId)?point.locationId:null;
}

// One transition per voucher per existing idle-world lock/commit. Duration
// follows the same city clock as the rest of Living World, including skips.
export function advanceCityVacations({world,worldId,characters,realMs,cityMs,
  blocked=false,occupiedIds=[]}={}){
 if(!world||blocked||!Array.isArray(occupiedIds)||cityClockPending(world)||readCityClock(world.city_clock)?.paused||world.pending_incoming_call||
   !stamp(realMs)||!stamp(cityMs)||!Array.isArray(characters))return world;
 const f=financeRoster(characters,worldId,world.living_world_finance_player_id);
 let inventory=world.living_world_city_inventory;
 if(!f||!Array.isArray(inventory?.gifts)||!Array.isArray(inventory.items))return world;
 const rows=readVacations(world,worldId,realMs,cityMs);
 if(!rows)return world;
 const revision=world.living_world_phone_revision??0;
 if(!Number.isSafeInteger(revision)||revision<0||revision>=Number.MAX_SAFE_INTEGER)return world;
 const people={...(world.per_character??{})},busy=new Set(occupiedIds.map(String));
 const roster=new Map(f.characters.filter(c=>String(c.id)!==f.playerId&&isAdult(c)).map(c=>[String(c.id),c]));
 let changed=false;
 // A resident can receive only one pending vacation at a time; ordinary
 // gifts may be received later without losing or consuming the voucher.
 const alreadyOnTrip=new Set(rows.filter(r=>r.status!=="returned").map(r=>r.actorId));
 for(const r of rows){
  const c=roster.get(r.actorId),p=people[r.actorId];
  if(!c||busy.has(r.actorId)||p?.living_world_trip_id||hasVacationMarker(p)&&p.living_world_vacation_id!==r.id||r.status==="returned")continue;
  const g=inventory.gifts.find(x=>x.id===r.id);
  if(r.status==="accepted"){
   const previousTrip=rows.find(x=>x.actorId===r.actorId&&x.status==="returned"&&x.returnedCityAt+CITY_VACATION_HOME_HOLD>cityMs);
   const id=returnAnchor(world,c,realMs);
   if(previousTrip||!id||realMs<=g.resolvedRealAt||!stamp(cityMs+CITY_VACATION_DAY)||hasAppointment(world,f.characters,r.actorId,cityMs))continue;
   const use=applyCommerceAction({previous:inventory,worldId,characters:f.characters,actorId:r.actorId,cityMs,realMs,
     action:{kind:"consume",item_id:g.itemId,quantity:1},operationSource:source(worldId,r.id,"redeem")});
   if(!use.ok)continue;
   inventory=use.state;
   Object.assign(r,{status:"away",departCityAt:cityMs,departRealAt:realMs,dueCityAt:cityMs+CITY_VACATION_DAY,returnId:id});
   people[r.actorId]={...p,living_world_vacation_id:r.id,location:"В отъезде",current_activity:"Отдых за городом",
     public_location_id:null,public_location_at:null,public_movement:null,private_zone_id:null,private_zone_at:null,shared_home_at:null,shared_home_morning:false};
   changed=true;
  }else if(r.status==="away"&&hasVacationMarker(p)&&p.living_world_vacation_id===r.id&&cityMs>=r.dueCityAt&&realMs>r.departRealAt){
   if(r.returnId==="homeliving"&&!isSofia(c))continue;
   const at=new Date(realMs).toISOString(),home=r.returnId==="homeliving";
   const {living_world_vacation_id,...rest}=p;
   people[r.actorId]={...rest,location:getCityLocation(r.returnId).name,current_activity:"Вернулся с отдыха",
     public_location_id:home?null:r.returnId,public_location_at:home?null:at,public_movement:null,
     ...(home?{}:{living_world_last_public_position:{locationId:r.returnId,observedAt:at}}),
     private_zone_id:home?r.returnId:null,private_zone_at:home?at:null,shared_home_at:null,shared_home_morning:false,
     living_world_vacation_rest_until:cityMs+CITY_VACATION_HOME_HOLD,last_background_update_at:at};
   Object.assign(r,{status:"returned",returnedCityAt:cityMs,returnedRealAt:realMs});
   changed=true;
  }
 }
 for(const g of inventory.gifts.filter(g=>g.status==="pending"&&g.fromId===f.playerId).slice(0,100)){
  if(rows.length>=100)break;
  const c=roster.get(g.toId),item=inventory.items.find(i=>i.id===g.itemId);
  if(!c||item?.sku!==CITY_COAST_VOUCHER||item.quantity!==1||busy.has(g.toId)||alreadyOnTrip.has(g.toId)||realMs-g.offeredRealAt<60000||
    residentIsVacationing(world,g.toId)||world.per_character?.[g.toId]?.living_world_trip_id)continue;
  const decision=applyCommerceAction({previous:inventory,worldId,characters:f.characters,actorId:g.toId,cityMs,realMs,
    action:{kind:"accept_gift",gift_id:g.id},operationSource:source(worldId,g.id,"accept")});
  if(!decision.ok)continue;
  inventory=decision.state;
  rows.push({id:g.id,actorId:g.toId,status:"accepted",acceptedCityAt:cityMs});
  alreadyOnTrip.add(g.toId);changed=true;
 }
 return changed?{...world,per_character:people,living_world_city_inventory:inventory,living_world_phone_revision:revision+1,
  [statusKey]:{version:1,worldId,records:rows}}:world;
}

export function projectVacationForOwner({world,worldId,cityMs,realMs,playerId}){
 const rows=readVacations(world,worldId,realMs,cityMs);
 if(!rows)return [];
 return rows.filter(r=>world.living_world_city_inventory.gifts.some(g=>g.id===r.id&&g.fromId===playerId)).slice(-20)
   .map(r=>({giftId:r.id,characterId:r.actorId,status:r.status,
    ...(r.status==="away"?{dueCityAt:r.dueCityAt}:r.status==="returned"?{returnedCityAt:r.returnedCityAt}:{})}));
}

export function vacationDueForResident(world,worldId,id,cityMs,realMs){
 if(!residentIsVacationing(world,id))return null;
 const group=readGroup(world,worldId);
 if(group?.participantIds.includes(String(id))&&world.per_character[String(id)].living_world_vacation_id===group.id&&
    group.status==="away"&&stamp(group.arriveCityAt)&&group.arriveCityAt<=cityMs&&stamp(group.arriveRealAt)&&group.arriveRealAt<=realMs)return groupDue(group);
 return readVacations(world,worldId,realMs,cityMs)?.find(r=>r.status==="away"&&r.actorId===String(id)&&
   r.id===world.per_character[String(id)].living_world_vacation_id)?.dueCityAt??null;
}

export function formatOwnVacationContext({world,worldId,actorId,cityMs,realMs,roster=[]}){
 const group=readGroup(world,worldId);
 const stage=group?.status;
 const marker=world?.per_character?.[actorId]?.living_world_vacation_id;
 if(group?.participantIds.includes(actorId)&&stage!=="scheduled"&&stamp(group.departCityAt)&&group.departCityAt<=cityMs&&
   stamp(group.departRealAt)&&group.departRealAt<=realMs&&
   (stage==="returned"?stamp(group.returnedRealAt)&&group.returnedRealAt<=realMs&&stamp(group.returnedCityAt)&&group.returnedCityAt<=cityMs:marker===group.id)){
  const names=group.participantIds.filter(id=>id!==actorId).map(id=>roster.find(c=>String(c.id)===id)?.name)
    .filter(x=>typeof x==="string"&&x.trim()).map(x=>x.replace(/[\r\n]/gu," ").slice(0,60)).join(", ");
  const phase=stage==="flying"?"Сейчас летишь на побережье.":stage==="away"?"Вы уже прилетели и отдыхаете на побережье.":"Вы уже вернулись с побережья.";
  const intimate=ownGroupLoveMemories(group,actorId,cityMs,realMs);
  const shared=ownSharedCoastMemory(group,actorId,cityMs,realMs);
  return "ПОДТВЕРЖДЁННАЯ ЛИЧНАЯ ПОЕЗДКА: "+phase+(names?" Твои спутники: "+names+".":"")+
   (intimate.length?" ТВОИ ЛИЧНЫЕ ВОСПОМИНАНИЯ О БЛИЗОСТИ: "+intimate.join(" ")+" Это состоявшиеся эпизоды, не предложения. Если тебя прямо спрашивают и ты решаешь рассказать, говори от первого лица, не добавляя чужих эпизодов.":"")+
   shared+" Это личный опыт участников. Не считай, что Макс или другие жители уже знают состав или эпизоды. Не рассказывай автоматически и не выдумывай разговоры и события.";
 }
 const rows=readVacations(world,worldId,realMs,cityMs);
 const done=rows?.filter(r=>r.status==="returned"&&r.actorId===actorId).slice(-3);
 if(!done?.length)return "";
 return "ТВОЙ ПОДТВЕРЖДЁННЫЙ ОТДЫХ (личный опыт, не разговор с Максом):\n"+
  done.map(r=>"- Вернулся/вернулась "+new Date(r.returnedCityAt).toISOString()+" по времени города. "+CITY_COAST_LABEL+". "+plans[parseInt(r.id.slice(0,4),16)%plans.length]).join("\n")+
  "\nЕсли Макс действительно заговорит с тобой после возвращения (особенно дома) и тема уместна, можешь рассказать об отдыхе своими словами. Не утверждай, что уже рассказал(а) ему об этом, и не добавляй спутников или другие события.";
}

// A small, participant-scoped factual anchor is kept outside large, trimmed
// diaries. It confirms the trip, not what a player was previously told.
const completedCoastMarker="ПОДТВЕРЖДЁННОЕ ВОЗВРАЩЕНИЕ С ПОБЕРЕЖЬЯ:";
export function formatOwnCompletedCoastReceipt({world,worldId,actorId,cityMs,realMs}={}){
 const row=readGroup(world,worldId);
 if(row?.status!=="returned"||!row.participantIds.includes(actorId)||
  ![row.departCityAt,row.arriveCityAt,row.returnedCityAt,cityMs,row.departRealAt,row.arriveRealAt,row.returnedRealAt,realMs].every(stamp)||
  !(row.departCityAt<=row.arriveCityAt&&row.arriveCityAt<=row.returnedCityAt&&row.returnedCityAt<=cityMs&&
    row.departRealAt<=row.arriveRealAt&&row.arriveRealAt<=row.returnedRealAt&&row.returnedRealAt<=realMs))return "";
 const ownCast=actorId===citySofiaId&&isCoastCast(row.participantIds);
 const companions=ownCast?" Ты ездила с Артёмом, Владом и Дмитрием. Если Макс прямо спрашивает, кто был в этой поездке, не отрицай их присутствие.":"";
 return completedCoastMarker+" Ты действительно летал(а) в отпуск на побережье и уже вернулся/вернулась."+companions+
  " Если Макс прямо спросил об этой поездке, не отрицай её и не подменяй планом или фантазией. Не утверждай, что уже рассказывал(а) Максу. Не перечисляй спутников или личные подробности автоматически.";
}
// Used before the phone's generic encounter and AI paths. It answers a
// question about the confirmed trip, not about anyone's private conduct.
export function replyFromOwnCoastCompanions({question,previousTurns=[],...scope}={}){
 const row=readGroup(scope.world,scope.worldId);
 if(scope.actorId!==citySofiaId||!row||!isCoastCast(row.participantIds)||!formatOwnCompletedCoastReceipt(scope))return "";
 const normalize=value=>String(value??"").trim().toLowerCase().replace(/ё/g,"е");
 const q=normalize(question);
 if(!q||q.length>180||/[*«»"]|(?:собира|планиру|следующ|хочешь|если бы|представь|что было между|откровенн)/u.test(q))return "";
 const topic=/поездк|отпуск|побереж|на море/u;
 const travel=/ездила|летала|слетала|поехала|улетела/u;
 const named=/артем|влад(?:ом|а|у|е)?(?![а-я])|дмитри/u;
 const prior=previousTurns.filter(x=>x?.speaker_type==="user").slice(-4).some(x=>topic.test(normalize(x.content)));
 const asksWith=/с кем/u.test(q)&&(topic.test(q)||travel.test(q)||prior);
 const confirmsNamed=travel.test(q)&&named.test(q)&&q.includes(" с ");
 const shortFollowup=prior&&/^(?:а )?(?:парни|парни были с тобой|они были с тобой|а?\s*спутники)[?!. ]*$/u.test(q);
 if(!asksWith&&!confirmsNamed&&!shortFollowup)return "";
 return "На побережье мы ездили вчетвером: я, Артём, Влад и Дмитрий.";
}

export function extractCompletedCoastReceipt(value){
 return String(value??"").split("\n").find(line=>line.startsWith(completedCoastMarker))??"";
}
export function directCompletedCoastReply({fact,actorId,question,avoid=""}={}){
 if(actorId!==citySofiaId||!extractCompletedCoastReceipt(fact))return "";
 const q=String(question??"").trim().toLowerCase().replace(/ё/g,"е");
 // Only a question about whether the last vacation happened. Questions about
 // partners, exact dates or details stay in the normal grounded dialogue.
 if(!q||q.length>115||/\*|[«»"]|(?:с кем|куда|когда|почему|что (?:было|делал)|подробност|план|собира|если|хочешь|куда-нибудь)/u.test(q))return "";
 const asks=/^(?:ну[ ,]+|софия[ ,]+|макс[ :]+)*(?:ты\s+)?(?:помнишь\s+(?:(?:свой|свою|последнюю|тот|ту|ту самую|этот|эту|про)\s+)*(?:отпуск|поездку|путешествие)|(?:была|летала|слетала|ездила|вернулась)\s+(?:(?:на|в|с|из)\s+)?(?:отпуск[ае]?|поездк[еиу]|побережь[ея]|мор[ея])|как\s+(?:прош[её]л\s+(?:твой\s+)?отпуск|прошла\s+(?:твоя\s+)?поездка|слетала(?:\s+(?:на|к)\s+(?:мор[ею]|побережь[ею]))?))[?!. ]*$/u.test(q);
 if(!asks)return "";
 const answers=["Да, помню. Я летала на побережье и уже вернулась.","Да, поездка была. Я отдохнула на побережье и вернулась в Новоленд."];
 return answers.find(a=>!String(avoid??"").includes(a))??"";
}
