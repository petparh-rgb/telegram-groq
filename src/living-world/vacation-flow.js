// Confirmed world state only. A reservation is not a departure, a due date
// is not an arrival, and a private experience is not a dialogue with Max.
import {cityClockPending,readCityClock} from "../city-clock.js";
import {getCityLocation,isSharedHomeLocation} from "../city-navigation.js";
import {isPublicMovementLocation,projectWorldLocation} from "../city-world-location.js";
import {confirmedSharedHome} from "../shared-home-presence.js";
import {readPublicGroupPlans} from "../city-group-plans.js";
import {projectCityPlayerInvitations} from "../city-player-invitations.js";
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

function hasAppointment(world,characters,id,cityMs){
 const end=cityMs+CITY_VACATION_DAY;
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
  if(!c||busy.has(r.actorId)||p?.living_world_trip_id||r.status==="returned")continue;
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
 return readVacations(world,worldId,realMs,cityMs)?.find(r=>r.status==="away"&&r.actorId===String(id)&&
   r.id===world.per_character[String(id)].living_world_vacation_id)?.dueCityAt??null;
}

export function formatOwnVacationContext({world,worldId,actorId,cityMs,realMs}){
 const rows=readVacations(world,worldId,realMs,cityMs);
 const done=rows?.filter(r=>r.status==="returned"&&r.actorId===actorId).slice(-3);
 if(!done?.length)return "";
 return "ТВОЙ ПОДТВЕРЖДЁННЫЙ ОТДЫХ (личный опыт, не разговор с Максом):\n"+
  done.map(r=>"- Вернулся/вернулась "+new Date(r.returnedCityAt).toISOString()+" по времени города. "+CITY_COAST_LABEL+". "+plans[parseInt(r.id.slice(0,4),16)%plans.length]).join("\n")+
  "\nЕсли Макс действительно заговорит с тобой после возвращения (особенно дома) и тема уместна, можешь рассказать об отдыхе своими словами. Не утверждай, что уже рассказал(а) ему об этом, и не добавляй спутников или другие события.";
}
