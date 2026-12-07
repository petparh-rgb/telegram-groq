// Deterministic fictional public city calendar. Announcements are opportunities,
// not records of attendance, dialogue, closures, or changes to navigation.
import {createHash} from "node:crypto";
const H=3600000,DAY=24*H,MAX=160;
const catalog=[
 {kind:"market",location_id:"center",hour:12,duration:4,title:"Городская ярмарка",notice:"Небольшая ярмарка местных товаров."},
 {kind:"exhibition",location_id:"mall",hour:15,duration:3,title:"Выставка",notice:"Открытая выставка в торговом центре."},
 {kind:"community_walk",location_id:"park",hour:17,duration:2,title:"Прогулка в парке",notice:"Объявлена открытая прогулка для жителей."},
 {kind:"outdoor_music",location_id:"waterfront",hour:18,duration:2,title:"Музыка на набережной",notice:"Запланировано небольшое музыкальное выступление."},
 {kind:"coffee_tasting",location_id:"cafe",hour:16,duration:2,title:"Дегустация кофе",notice:"Кафе объявило дегустацию."},
 {kind:"rain",location_id:null,hour:14,duration:3,title:"Возможный дождь",notice:"Городская сводка сообщает о возможном дожде; это не подтверждение погоды."},
 {kind:"maintenance_notice",location_id:"park",hour:10,duration:3,title:"Объявление о благоустройстве",notice:"Объявлены работы по благоустройству, без изменения доступности маршрутов."}
];
const responses=new Set(["interested","uninterested","discussed","adapted"]);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const hex=v=>typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);
const digest=v=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const adult=c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс";
const idsOf=xs=>Array.isArray(xs)&&xs.length>=1&&xs.length<=4&&xs.every(key)&&new Set(xs).size===xs.length?[...xs].sort():null;
const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&[...a].sort().every((v,i)=>v===b[i]);
function calendarDay(worldId,day){
 if(!time(day)||day%DAY!==0||!time(day+2*DAY))return [];
 const seed=digest([worldId,day,"city-life-v1"]);
 const result=[];
 // One or zero public notices per day; stable across retries and readers.
 if(parseInt(seed.slice(0,8),16)%100>=68)return result;
 const spec=catalog[parseInt(seed.slice(8,16),16)%catalog.length];
 const start=day+spec.hour*H,end=start+spec.duration*H;
 result.push({id:digest([worldId,day,spec.kind]).slice(0,32),kind:spec.kind,location_id:spec.location_id,title:spec.title,notice:spec.notice,announcedAt:day+8*H,startsAt:start,endsAt:end});
 return result;
}
export function readCityLifeCalendar({worldId,cityMs}={}){
 if(!key(worldId)||!time(cityMs))return [];
 const day=Math.floor(cityMs/DAY)*DAY;
 return [day-DAY,day,day+DAY].flatMap(d=>calendarDay(worldId,d)).filter(e=>e.announcedAt<=cityMs&&e.endsAt>=cityMs-DAY).map(e=>({...e,status:cityMs<e.startsAt?"announced":cityMs<e.endsAt?"scheduled_window":"window_elapsed"}));
}
function read(previous,w,cityMs,realMs){
 if(previous==null)return [];
 if(previous.version!==1||!Array.isArray(previous.items)||previous.items.length>MAX)return null;
 const used=new Set(),pairs=new Set(),out=[];
 for(const x of previous.items){
  const ids=idsOf(x?.participantIds),pair=JSON.stringify([x?.noticeId,ids]);
  if(!ids||x.worldId!==w||!hex(x.noticeId)||!responses.has(x.reaction)||!time(x.cityAt)||x.cityAt>cityMs||!time(x.realAt)||x.realAt>realMs||typeof x.eventKey!=="string"||!x.eventKey.startsWith("worldlife:"+w+":")||x.eventKey.length>300||used.has(x.eventKey)||pairs.has(pair)||!readCityLifeCalendar({worldId:w,cityMs:x.cityAt}).some(n=>n.id===x.noticeId))return null;
  used.add(x.eventKey);pairs.add(pair);out.push({worldId:w,noticeId:x.noticeId,participantIds:ids,reaction:x.reaction,cityAt:x.cityAt,realAt:x.realAt,eventKey:x.eventKey});
 }
 return out;
}
export function readCityLifeHints({previous,worldId,cityMs,realMs,characters,occupiedIds=[]}={}){
 if(!key(worldId)||!time(cityMs)||!time(realMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return {notices:[],reactions:[]};
 const rows=read(previous,worldId,cityMs,realMs);
 const roster=new Set(characters.filter(adult).map(c=>String(c.id))),blocked=new Set(occupiedIds.map(String));
 return {notices:readCityLifeCalendar({worldId,cityMs}),reactions:(rows||[]).filter(x=>cityMs-x.cityAt<=7*DAY&&x.participantIds.every(id=>roster.has(id)&&!blocked.has(id))).slice(-24).map(x=>({notice_id:x.noticeId,participant_ids:x.participantIds,reaction:x.reaction}))};
}
export function advanceCityLife({previous,worldId,cityMs,realMs,realStart,characters,occupiedIds=[],proposals,savedRows,runKey,eventCityAt}={}){
 if(!key(worldId)||!time(cityMs)||!time(realMs)||!time(realStart)||realStart>realMs||!Array.isArray(characters)||!Array.isArray(occupiedIds))return previous;
 const rows=read(previous,worldId,cityMs,realMs);
 if(!rows)return previous;
 const out=rows.filter(x=>cityMs-x.cityAt<=7*DAY),used=new Set(out.map(x=>x.eventKey));
 const pairs=new Set(out.map(x=>JSON.stringify([x.noticeId,x.participantIds])));
 const notices=readCityLifeCalendar({worldId,cityMs});
 const roster=new Set(characters.filter(adult).map(c=>String(c.id))),blocked=new Set(occupiedIds.map(String));
 const events=Array.isArray(savedRows)&&typeof runKey==="string"&&runKey.startsWith("worldlife:"+worldId+":")?savedRows.slice(0,24):[];
 let added=0;
 for(const p of Array.isArray(proposals)?proposals.slice(0,8):[]){
  if(added>=3||out.length>=MAX)break;
  const ids=idsOf(p?.participant_ids);
  if(!ids||ids.some(id=>!roster.has(id)||blocked.has(id))||!notices.some(n=>n.id===p.notice_id)||!responses.has(p.reaction)||typeof p.event_description!=="string"||!p.event_description.trim())continue;
  const pair=JSON.stringify([p.notice_id,ids]);
  if(pairs.has(pair))continue;
  const matches=events.filter(e=>e?.world_id===worldId&&e.event_type==="offscreen"&&typeof e.event_key==="string"&&e.event_key.startsWith(runKey+":event:")&&e.event_key.length<=300&&same(e.participant_ids,ids)&&same(e.known_by,ids)&&e.description===p.event_description.trim()&&Date.parse(e.occurred_at)>=realStart&&Date.parse(e.occurred_at)<=realMs);
  if(matches.length!==1||used.has(matches[0].event_key))continue;
  const e=matches[0],at=typeof eventCityAt==="function"?eventCityAt(Date.parse(e.occurred_at)):NaN;
  if(!time(at)||at>cityMs||!readCityLifeCalendar({worldId,cityMs:at}).some(n=>n.id===p.notice_id))continue;
  out.push({worldId,noticeId:p.notice_id,participantIds:ids,reaction:p.reaction,cityAt:at,realAt:Date.parse(e.occurred_at),eventKey:e.event_key});used.add(e.event_key);pairs.add(pair);added++;
 }
 return {version:1,items:out};
}
