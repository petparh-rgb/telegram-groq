import {randomUUID} from "node:crypto";
import {getCityLocation} from "./city-navigation.js";
import {getCityZoneRoutine,isNightParkResident,isStripClubStaff,nextCityRoutineBoundary} from "./city-routines.js";
import {readPublicGroupPlans} from "./city-group-plans.js";
import {isCityPublicAppointmentOpen} from "./city-public-meeting-hours.js";
import {normalizeResidentInitiative} from "./city-initiative.js";

const M=60000,H=60*M,MAX=24;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const PLAYER_INVITATION_VENUES=Object.freeze(["cafe","cafehall","cafewindow","cafepatio","restaurant","resthall","restterrace","park","waterfront","mall","nightclub","clubvip","stripclub","stripclubvip"]);
const allowedVenue=v=>PLAYER_INVITATION_VENUES.includes(v);
const adult=c=>uuid.test(String(c?.id||""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name||"").trim().toLowerCase()!=="макс";
const time=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const statuses=["pending","accepted","declined","cancelled","met"];
const rowValid=r=>r&&uuid.test(r.id)&&uuid.test(r.characterId)&&allowedVenue(r.locationId)&&["from_max","to_max"].includes(r.direction)&&statuses.includes(r.status)&&!(r.direction==="from_max"&&r.status==="pending")&&time(r.createdAt)&&time(r.startsAt)&&time(r.endsAt)&&r.createdAt<r.startsAt&&r.endsAt-r.startsAt===120*M&&r.startsAt-r.createdAt<=18*H;
function ledgerItems(raw){
 if(raw==null)return [];
 if(raw.version!==1||!Array.isArray(raw.items)||raw.items.length>MAX||!raw.items.every(rowValid)||new Set(raw.items.map(r=>r.id)).size!==raw.items.length)return null;
 return raw.items;
}
const isFree=(resident,start,end,routine)=> {
 for(let at=start;at<end;at=nextCityRoutineBoundary(at,end)){
  const r=routine(resident,new Date(at));
  if(r?.locationId&&r.activity!=="Свободное время")return false;
 }
 return true;
};
const overlap=(a,b)=>a.startsAt<b.endsAt&&b.startsAt<a.endsAt;
const keep=(r,at)=>r.endsAt+72*H>at;
const parkOnly=isNightParkResident;
const onVacation=(world,id)=>Boolean(world?.per_character?.[String(id)]?.living_world_vacation_id);
const canSchedule=c=>adult(c)&&!isStripClubStaff(c);
export const cityInvitationVenues=c=>isStripClubStaff(c)?[]:parkOnly(c)?["park"]:PLAYER_INVITATION_VENUES;
const nightWindow=(start,end)=>{
 const date=new Date(start);const hour=date.getUTCHours();
 if(hour>=6&&hour<22)return false;
 const midnight=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate());
 return end<=midnight+(hour>=22?30:6)*H;
};
const bounded=(n,fallback)=>n!=null&&n!==""&&Number.isFinite(Number(n))?Math.min(100,Math.max(0,Number(n))):fallback;
// Tension is not rejection by itself when the bond is strong. Offer a low-key
// conversation, not an automatic reconciliation or any action for Max.
const strongBond=(trust,affection)=>trust>=75&&affection>=75;
function compatible(row,resident,all,{roster,world,cityMs,routine}){
 if(!isCityPublicAppointmentOpen(row.locationId,row.startsAt,row.endsAt))return false;
 if(parkOnly(resident)?row.locationId!=="park"||!nightWindow(row.startsAt,row.endsAt):!isFree(resident,row.startsAt,row.endsAt,routine))return false;
 if(all.some(r=>r.id!==row.id&&r.status==="accepted"&&overlap(row,r)))return false; // Max cannot be in two places
 return !readPublicGroupPlans(world?.public_group_plans,roster,new Date(cityMs)).some(p=>p.participant_ids.includes(row.characterId)&&overlap(row,{startsAt:Date.parse(p.starts_at),endsAt:Date.parse(p.ends_at)}));
}
// Only accepted appointments reserve time. Keep these out of the public
// calendar and its size limit: Max is never a participant in an NPC plan.
export function playerMeetingReservations(world,cityMs){
 return (ledgerItems(world?.city_player_invitations)??[]).filter(r=>
  r.status==="accepted"&&r.createdAt<=cityMs&&cityMs<r.endsAt
 ).map(r=>({participant_ids:[r.characterId],starts_at:new Date(r.startsAt).toISOString(),ends_at:new Date(r.endsAt).toISOString()}));
}

function firstSlot(base,resident,all,ctx){
 const earliest=Math.ceil((ctx.cityMs+40*M)/(15*M))*15*M;
 for(let startsAt=earliest;startsAt<=ctx.cityMs+18*H;startsAt+=15*M){
  const row={...base,startsAt,endsAt:startsAt+120*M};
  if(compatible(row,resident,all,ctx))return row;
 }
 return null;
}
export function parseCityPlayerInvitation(raw){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const keys=Object.keys(raw);
 if(raw.action==="invite"&&keys.length===3&&typeof raw.characterId==="string"&&uuid.test(raw.characterId)&&allowedVenue(raw.locationId))return {action:raw.action,characterId:raw.characterId,locationId:raw.locationId};
 if(["accept","decline","cancel","join"].includes(raw.action)&&keys.length===2&&typeof raw.id==="string"&&uuid.test(raw.id))return {action:raw.action,id:raw.id};
 return null;
}

function fail(message){return {ok:false,message};}
function commit(items,item,message){
 const other=items.filter(r=>r.id!==item.id);
 const discardable=other.filter(r=>!["pending","accepted"].includes(r.status)||r.endsAt<=item.createdAt);
 const trim=other.length>=MAX?discardable.sort((a,b)=>a.createdAt-b.createdAt)[0]?.id:null;
 if(other.length>=MAX&&!trim)return fail("Слишком много открытых приглашений.");
 return {ok:true,ledger:{version:1,items:[...other.filter(r=>r.id!==trim),item]},item,message};
}

export function changeCityPlayerInvitation({action,world,roster=[],relations=[],cityMs,routine=getCityZoneRoutine,newId=randomUUID,occupiedIds=[],preferredStartsAt=null}={}){
 const ctx={roster,world,cityMs,routine};
 const parsed=parseCityPlayerInvitation(action),all=ledgerItems(world?.city_player_invitations);
 if(!time(cityMs)||!all||!parsed||!Array.isArray(roster))return fail("Приглашения пока недоступны.");
 const items=all.filter(r=>keep(r,cityMs));
 if(parsed.action==="invite"){
  const resident=roster.find(c=>adult(c)&&String(c.id)===parsed.characterId);
  if(!resident||occupiedIds.includes(parsed.characterId)||onVacation(world,parsed.characterId))return fail("Персонаж сейчас недоступен.");
  if(isStripClubStaff(resident))return fail("С этим сотрудником можно пообщаться в клубе во время смены.");
  if(parkOnly(resident)&&parsed.locationId!=="park")return fail("С этим персонажем можно встретиться только в парке ночью.");
  if(items.some(r=>r.characterId===parsed.characterId&&((r.status==="pending"&&r.startsAt>cityMs)||(r.status==="accepted"&&r.endsAt>cityMs))))return fail("С этим персонажем уже есть приглашение или встреча.");
  if(items.some(r=>r.direction==="from_max"&&r.characterId===parsed.characterId&&cityMs-r.createdAt<20*M))return fail("Персонаж уже ответил недавно. Попробуй позже.");
  const relation=relations.find(r=>String(r.character_id)===parsed.characterId);
  const trust=bounded(relation?.trust,50),affection=bounded(relation?.affection,0);
  const hostile=trust<15||bounded(relation?.tension,0)>=85&&!strongBond(trust,affection);
  const base={id:newId(),characterId:parsed.characterId,locationId:parsed.locationId,direction:"from_max",createdAt:cityMs,status:"accepted"};
  if(preferredStartsAt!==null&&(!time(preferredStartsAt)||preferredStartsAt<cityMs+10*M||preferredStartsAt>cityMs+18*H))
   return fail("На это время пока нельзя назначить встречу. Предложи время в ближайшие 18 игровых часов.");
  const preferred=preferredStartsAt===null?null:{...base,startsAt:preferredStartsAt,endsAt:preferredStartsAt+120*M};
  const row=!hostile&&(preferred?compatible(preferred,resident,items,ctx)&&preferred:firstSlot(base,resident,items,ctx));
  if(row)return commit(items,row,"Приглашение принято. Встреча появится в списке; деньги не списаны.");
  return commit(items,{...base,status:"declined",startsAt:cityMs+40*M,endsAt:cityMs+160*M},hostile?"Персонаж не хочет встречаться сейчас.":preferred?"В это время не получится. Предложи другое?":"У персонажа нет подходящего времени.");
 }
 const row=items.find(r=>r.id===parsed.id);
 const resident=row&&roster.find(c=>canSchedule(c)&&String(c.id)===row.characterId);
 if(!resident||row.createdAt>cityMs)return fail("Приглашение больше недоступно.");
 if(parsed.action==="join")return fail("Открой встречу из карты.");
 if(parsed.action==="cancel"){
  if(row.status!=="accepted"||row.endsAt<=cityMs)return fail("Эту встречу уже нельзя отменить.");
  return commit(items,{...row,status:"cancelled"},"Встреча отменена.");
 }
 if(row.direction!=="to_max"||row.status!=="pending"||row.startsAt<=cityMs)return fail("Приглашение уже закрыто.");
 if(parsed.action==="decline")return commit(items,{...row,status:"declined"},"Приглашение отклонено.");
 if(occupiedIds.includes(row.characterId)||onVacation(world,row.characterId)||!compatible(row,resident,items,ctx))return fail("Обстоятельства изменились, это время уже недоступно.");
 return commit(items,{...row,status:"accepted"},"Встреча запланирована. Макс остаётся на месте, деньги не списаны.");
}

// An NPC makes an offer, never a choice on behalf of Max. This path does not
// need a text provider or a refreshed public position to propose a future plan.
export function proposeCityPlayerInvitation({world,roster=[],relations=[],cityMs,routine=getCityZoneRoutine,newId=randomUUID}={}){
 const all=ledgerItems(world?.city_player_invitations);
 if(!all||!time(cityMs))return null;
 const items=all.filter(r=>keep(r,cityMs));
 if(items.some(r=>r.direction==="to_max"&&
     ((r.status==="pending"&&r.startsAt>cityMs)||cityMs-r.createdAt<6*H)))return null;
 const candidates=roster.filter(c=>canSchedule(c)&&!onVacation(world,c.id)).map(c=>{
  const id=String(c.id),r=relations.find(x=>String(x.character_id)===id);
  const trust=bounded(r?.trust,0),affection=bounded(r?.affection,0),tension=bounded(r?.tension,0);
  const initiative=normalizeResidentInitiative(c.initiative);
  const latest=Math.max(0,...items.filter(x=>x.characterId===id&&x.direction==="to_max").map(x=>x.createdAt));
  return {c,id,trust,affection,tension,initiative,latest,score:trust+affection+6*initiative-tension};
 }).filter(x=>x.trust>=35&&(x.tension<70||strongBond(x.trust,x.affection))&&x.initiative>=4&&(!x.latest||cityMs-x.latest>=24*H)&&
  !items.some(r=>r.characterId===x.id&&r.status==="accepted"&&r.endsAt>cityMs));
 candidates.sort((a,b)=>a.latest-b.latest||b.score-a.score||a.id.localeCompare(b.id));
 for(const candidate of candidates){
  const {c,id,trust,affection,tension}=candidate;
  const locationId=parkOnly(c)?"park":tension<70&&trust+affection>=95?"restaurant":"cafe";
  // More time for the owner to see and respond to an NPC invitation.
  const row=firstSlot({id:newId(),characterId:id,direction:"to_max",locationId,createdAt:cityMs,status:"pending"},c,items, {world,roster,cityMs:cityMs+135*M,routine});
  if(row&&rowValid(row)){
   const result=commit(items,row,"");
   if(result.ok)return {...result,name:String(c.name).replace(/[\r\n]/g," ").slice(0,80)};
  }
 }
 return null;
}

export function projectCityPlayerInvitations(world,roster,cityMs){
 const names=new Map((roster||[]).filter(canSchedule).map(c=>[String(c.id),String(c.name).slice(0,80)]));
 if(!time(cityMs))return [];
 return (ledgerItems(world?.city_player_invitations)||[]).filter(r=>r.createdAt<=cityMs&&keep(r,cityMs)&&names.has(r.characterId)).map(r=>({
  id:r.id,characterId:r.characterId,name:names.get(r.characterId),locationId:r.locationId,
  locationName:getCityLocation(r.locationId).name,direction:r.direction,
  status:(r.status==="pending"&&r.startsAt<=cityMs)||(r.status==="accepted"&&r.endsAt<=cityMs)?"expired":r.status,
  due:r.status==="accepted"&&r.startsAt<=cityMs&&r.endsAt>cityMs,
  startsAt:r.startsAt,endsAt:r.endsAt,
 })).sort((a,b)=>(b.status==="pending")-(a.status==="pending")||(b.status==="accepted")-(a.status==="accepted")||b.startsAt-a.startsAt);
}
export function dueCityPlayerMeetings(world,cityMs){
 if(!time(cityMs))return [];
 return (ledgerItems(world?.city_player_invitations)||[]).filter(r=>r.createdAt<=cityMs&&r.status==="accepted"&&
  r.startsAt-30*M<=cityMs&&r.endsAt>cityMs&&isCityPublicAppointmentOpen(r.locationId,r.startsAt,r.endsAt));
}
export function cityPlayerMeetingAt(world,characterId,cityMs){
 return dueCityPlayerMeetings(world,cityMs).find(r=>r.characterId===characterId)||null;
}
// An autonomous greeting creates a separate story. The same arrival belongs
// to the booking even if Max has already closed the scheduled conversation.
export function isPlayerMeetingArrival(world,characterId,locationId,cityMs,arrivalCityMs){
 return (ledgerItems(world?.city_player_invitations)??[]).some(r=>
  r.characterId===characterId&&r.locationId===locationId&&["accepted","met"].includes(r.status)&&
  r.createdAt<=cityMs&&r.startsAt-30*M<=cityMs&&arrivalCityMs<r.endsAt);
}
export function markCityPlayerMeetingMet({world,id,characterId,locationId,cityMs}){
 const row=cityPlayerMeetingAt(world,characterId,cityMs);
 if(!row||row.id!==id||row.locationId!==locationId||row.startsAt>cityMs)return null;
 return {version:1,items:ledgerItems(world.city_player_invitations).map(r=>r.id===id?{...r,status:"met"}:r)};
}


// Only a currently active scene recorded for this exact invitation can be
// returned after a lost response. Historical or unrelated scenes stay closed.
export function readActiveCityPlayerMeeting(world,{invitationId,characterId,locationId,activeStoryId}={}){
 if(!uuid.test(String(activeStoryId??"")))return null;
 const row=ledgerItems(world?.city_player_invitations)?.find(r=>r.id===invitationId&&r.status==="met"&&
  r.characterId===characterId&&r.locationId===locationId&&r.storyId===String(activeStoryId));
 return row?.storyId??null;
}
