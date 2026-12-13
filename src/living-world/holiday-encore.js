import {CITY_NEW_YEAR_FRIENDS} from "../night-club.js";
export const ENCORE_ACTIVITY="holiday-encore";
export const ENCORE_LOCATION="clublounge";
const names=["София","Алина","Артём","Роман"];
const guests=[...CITY_NEW_YEAR_FRIENDS].sort();
const hasExactGuests=ids=>Array.isArray(ids)&&ids.length===guests.length&&[...ids].sort().every((id,i)=>id===guests[i]);
const planKey=/^[a-f0-9]{32}$/u;
const stamp=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const date=s=>typeof s==="string"?Date.parse(s):NaN;

function eventOf(world,worldId){
 const p=world?.city_holiday_encore;
 if(!worldId||p?.worldId!==worldId||p.version!==1||!planKey.test(p.planId??"")||!hasExactGuests(p.participantIds)||
    !stamp(p.startsAt)||!stamp(p.endsAt)||p.endsAt-p.startsAt!==2*3600000)return null;
 return p;
}
function matchesProof(p,n){
 return n?.worldId===p.worldId&&n.type==="public_co_presence"&&n.locationId===ENCORE_LOCATION&&
  n.id==="presence-"+p.planId&&hasExactGuests(n.participantIds)&&hasExactGuests(n.knownBy)&&
  stamp(n.cityMs)&&n.cityMs>=p.startsAt&&n.cityMs<p.endsAt&&Number.isFinite(date(n.recordedAt));
}
// Only the existing world executor's scoped public co-presence observation
// can confirm this new gathering. A calendar row or a picture cannot.
export function recordHolidayEncore(world,worldId,observation){
 const p=eventOf(world,worldId);
 if(!p||p.outcome||!matchesProof(p,observation))return world;
 return {...world,city_holiday_encore:{...p,outcome:{
  id:observation.id,worldId,type:observation.type,locationId:observation.locationId,celebration:"toast",
  cityMs:observation.cityMs,recordedAt:observation.recordedAt,
  participantIds:[...observation.participantIds],knownBy:[...observation.knownBy],
 }}};
}
export function normalizeEncoreReplay(world,prior,worldId,commit){
 const p=eventOf(world,worldId),old=eventOf(prior,worldId);
 if(!p?.outcome||old?.outcome||!Number.isFinite(date(commit))||!matchesProof(p,p.outcome))return p??null;
 return {...p,outcome:{...p.outcome,recordedAt:commit,replayed:true}};
}
export function readOwnHolidayEncore({world,worldId,actorId,realMs}={}){
 const p=eventOf(world,worldId), e=p?.outcome;
 if(!p||!matchesProof(p,e)||!e.knownBy.includes(actorId)||!stamp(realMs)||date(e.recordedAt)>realMs)return [];
 return [{id:"encore-"+p.planId,cityMs:e.cityMs,
  text:"Повторный праздничный вечер: в лаунже ночного клуба вместе были "+names.join(", ")+". "+
   (e.celebration==="toast"?"Прозвучал праздничный тост. ":"")+"Записи об алкоголе или подробностях разговора нет."}];
}
export function replyToHolidayEncore({world,worldId,actorId,realMs,query,cityMs,previousTurns=[]}={}){
 const subject=/(?:повторн[а-яё]*|второй|дополнительн[а-яё]*|переигра[а-яё]*)[^.!?]{0,40}(?:вечер|праздник|встреч)|(?:вечер|праздник|встреч)[^.!?]{0,40}повтор/iu;
 const relevant=subject.test(query)||(/кто|с кем|помниш|что было|где|пил[а]?|напил[а-яё]*|секрет|расскаж/iu.test(query)&&
   Array.isArray(previousTurns)&&previousTurns.filter(t=>t?.speaker_type==="user").slice(-1).some(t=>subject.test(t.content)));
 if(!relevant||!guests.includes(actorId))return null;
 const p=eventOf(world,worldId),[own]=readOwnHolidayEncore({world,worldId,actorId,realMs});
 if(own)return /пил[а]?|напил[а-яё]*/iu.test(query)?"Мы встретились в лаунже. Про выпивку не могу сказать наверняка.":own.text;
 if(p&&stamp(cityMs)&&cityMs<p.startsAt)return "Повторный вечер ещё впереди. Договорились встретиться в лаунже клуба в "+new Date(p.startsAt).toISOString().slice(11,16)+".";
 return "Не могу подтвердить, что мы собрались на повторном вечере. Договорённость сама по себе этого не доказывает.";
}

export function projectHolidayEncoreCalendar(world,worldId,cityMs){
 const p=eventOf(world,worldId);
 if(!p||!stamp(cityMs)||!matchesProof(p,p.outcome)||p.outcome.cityMs>cityMs||cityMs-p.endsAt>7*86400000)return [];
 return [{kind:"holiday",name:names.join(", "),activity:"Повторный праздничный вечер · встреча подтверждена",
  locationName:"Ночной клуб · лаунж",startsAt:new Date(p.outcome.cityMs).toISOString(),
  endsAt:new Date(p.endsAt).toISOString()}];
}
export function readHolidayEncoreNews(world,worldId,cityMs){
 const p=eventOf(world,worldId);
 if(!p||!stamp(cityMs)||!matchesProof(p,p.outcome)||p.outcome.cityMs>cityMs||cityMs-p.endsAt>7*86400000)return null;
 return {key:"encore-"+p.planId,at:p.outcome.cityMs,
  title:"Повторный праздничный вечер состоялся",
  text:"Гости собрались в лаунже ночного клуба на отдельном праздничном вечере. Это новое событие города, не запись о ночи с 31 декабря на 1 января.",
 };
}
