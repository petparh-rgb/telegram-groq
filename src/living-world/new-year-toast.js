import {createHash} from "node:crypto";
import {cityClockPending,readCityClock} from "../city-clock.js";
import {CITY_NEW_YEAR_FRIENDS,cityNewYearFriendsWindow,eligibleNightClubVisitor} from "../night-club.js";

export const NEW_YEAR_FLIRT_CHANCE = 0.8;
const [sofiaId,,artemId,romanId]=CITY_NEW_YEAR_FRIENDS;
const clubLounge="clublounge";
const hour=3_600_000, limit=4;
const allowed=new Set(CITY_NEW_YEAR_FRIENDS);
const valid=(row,worldId)=>row?.worldId===worldId&&Number.isSafeInteger(row.midnight)&&row.midnight>=0&&
 Number.isSafeInteger(row.cityMs)&&row.cityMs>=row.midnight&&row.cityMs<row.midnight+hour&&
 Number.isFinite(Date.parse(row.recordedAt))&&Array.isArray(row.participantIds)&&
 row.participantIds.includes(sofiaId)&&row.participantIds.some(id=>id===artemId||id===romanId)&&
 row.participantIds.every(id=>allowed.has(id))&&new Set(row.participantIds).size===row.participantIds.length&&
 (row.targetId==null||[artemId,romanId].includes(row.targetId)&&row.participantIds.includes(row.targetId));
const toastRows=(world,worldId)=>{
 const ledger=world?.living_world_new_year_toasts;
 const old=world?.living_world_new_year_toast;
 if(ledger!=null&&(ledger.version!==1||ledger.worldId!==worldId||!Array.isArray(ledger.items)||ledger.items.length>limit||
   !ledger.items.every(row=>valid(row,worldId))||new Set(ledger.items.map(row=>row.midnight)).size!==ledger.items.length))return null;
 const latest=[...(ledger?.items??[])];
 if(valid(old,worldId)&&!latest.some(row=>row.midnight===old.midnight))latest.push(old);
 return latest.sort((a,b)=>a.midnight-b.midnight).slice(-limit);
};
export const NEW_YEAR_MEMORY_FIELDS=Object.freeze(["living_world_new_year_arrivals","living_world_new_year_toast","living_world_new_year_toasts"]);
export function preserveNewYearMemory(next,latest){
 for(const key of NEW_YEAR_MEMORY_FIELDS){
  if(Object.hasOwn(latest,key))next[key]=latest[key];
  else delete next[key];
 }
}
export function normalizeNewYearToastsReplay(newWorld,oldWorld,worldId,commit){
 const ledger=newWorld?.living_world_new_year_toasts;
 if(!ledger||ledger===oldWorld?.living_world_new_year_toasts||!Number.isFinite(Date.parse(commit)))return ledger;
 const known=new Set((toastRows(oldWorld,worldId)||[]).map(row=>row.midnight));
 return {...ledger,items:ledger.items.map(row=>known.has(row.midnight)?row:{...row,recordedAt:commit,replayed:true})};
}


// Resolve only once per world and holiday, even if a checkpoint is retried.
export function newYearFlirtRoll(worldId,midnight){
 return createHash("sha256").update(`ny-toast-flirt:${worldId}:${midnight}`).digest().readUInt32BE(0)/2**32;
}

export function advanceNewYearToast({world,worldId,roster,cityMs,realMs}={}){
 if(!worldId||!world||!Array.isArray(roster)||!Number.isSafeInteger(cityMs)||!Number.isSafeInteger(realMs)||
  readCityClock(world.city_clock)?.paused||cityClockPending(world)||world.pending_incoming_call)return world;
 const slot=cityNewYearFriendsWindow(new Date(cityMs));
 if(!slot)return world;
 const midnight=slot.endsAt-3600000;
 const history=toastRows(world,worldId);
 if(cityMs<midnight||cityMs>=slot.endsAt||!history||history.some(row=>row.midnight>=midnight))return world;
 const exec=world.living_world_execution;
 const present=CITY_NEW_YEAR_FRIENDS.filter(id=>{
  if(!roster.some(p=>String(p.id)===id&&eligibleNightClubVisitor(p))||exec?.journeys?.[id])return false;
  const person=world.per_character?.[id];
  if(person?.public_location_id!==clubLounge||person.private_zone_id||person.living_world_home_rest)return false;
  const moves=(exec?.journal??[]).filter(e=>e.worldId===worldId&&e.actorId===id&&["arrive","depart","cancel_journey"].includes(e.type));
  const arrival=moves.at(-1),arrivalReal=Date.parse(arrival?.recordedAt??"");
  return arrival?.type==="arrive"&&arrival.locationId===clubLounge&&arrival.cityMs>=slot.startsAt&&arrival.cityMs<=cityMs&&
   arrival.recordedAt===person.public_location_at&&arrivalReal<=realMs;
 });
 // This is the actual scripted toast at the club, not the calendar plan.
 // At least one of the intended romantic interests must really be present.
 const candidates=[artemId,romanId].filter(id=>present.includes(id));
 if(!present.includes(sofiaId)||!candidates.length)return world;
 const roll=newYearFlirtRoll(worldId,midnight);
 const targetId=roll<NEW_YEAR_FLIRT_CHANCE?candidates[Math.floor((roll/NEW_YEAR_FLIRT_CHANCE)*candidates.length)]:null;
 const toast={worldId,midnight,cityMs,recordedAt:new Date(realMs).toISOString(),participantIds:present,targetId};
 return {...world,living_world_new_year_toast:toast,
  living_world_new_year_toasts:{worldId,version:1,items:[...history,toast].slice(-limit)}};
}

export function readOwnNewYearToast({world,worldId,actorId,realMs,includeArchive=false}={}){
 const rows=(toastRows(world,worldId)||[]).filter(row=>row.participantIds.includes(actorId)&&Date.parse(row.recordedAt)<=realMs);
 return (includeArchive?rows:rows.slice(-1)).flatMap(row=>{
  const names=["София","Алина","Артём","Роман"];
  const present=CITY_NEW_YEAR_FRIENDS.map((id,i)=>row.participantIds.includes(id)?names[i]:null).filter(Boolean);
  const result=[{id:"ny-toast-"+row.midnight,cityMs:row.cityMs,text:"В лаунже клуба произнесли новогодний тост. Участники: "+present.join(", ")+". Это не запись об употреблении алкоголя."}];
  if(row.targetId&&(actorId===sofiaId||actorId===row.targetId)){
   const name=row.targetId===artemId?"Артёма":"Романа";
   result.push({id:"ny-flirt-"+row.midnight,cityMs:row.cityMs,text:"После тоста София первой слегка пофлиртовала: улыбнулась и спросила "+name+", оставит ли он ей следующий танец. Ответа, согласия или близости это не подтверждает."});
  }
  return result;
 });
}
