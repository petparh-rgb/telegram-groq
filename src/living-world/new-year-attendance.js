import {resolvePhoneTopic} from "../phone-topic-continuity.js";
import {CITY_NEW_YEAR_FRIENDS,cityNewYearParty,isClubPrivateRoom,isClubRoom} from "../night-club.js";
import {getCityLocation} from "../city-navigation.js";

const scope=new Set(CITY_NEW_YEAR_FRIENDS);
const hour=3_600_000, maxSeasons=4, maxRows=scope.size*maxSeasons;
const stamp=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const date=s=>typeof s==="string"?Date.parse(s):NaN;
const eventId=/^lw-[1-9]\d{0,15}$/u;
const publicClubRoom=id=>typeof id==="string"&&isClubRoom(id)&&!isClubPrivateRoom(id)&&!getCityLocation(id)?.private;

function holidayMidnight(cityMs){
 if(!stamp(cityMs))return null;
 const t=new Date(cityMs),phase=cityNewYearParty(t);
 if(phase!=="gathering"&&phase!=="celebrating")return null;
 return Date.UTC(t.getUTCFullYear()+(phase==="gathering"?1:0),0,1);
}
function ledgerRows(ledger,worldId){
 if(ledger==null)return [];
 if(ledger.version!==1||ledger.worldId!==worldId||!Array.isArray(ledger.items)||ledger.items.length>maxRows)return null;
 const keys=new Set();
 for(const a of ledger.items){
  if(!a||!scope.has(a.actorId)||!publicClubRoom(a.locationId)||!eventId.test(a.eventId)||
     a.midnight==null||holidayMidnight(a.cityMs)!==a.midnight||!Number.isFinite(date(a.recordedAt))||
     (a.replayed!==undefined&&a.replayed!==true))return null;
  const key=a.midnight+":"+a.actorId;
  if(keys.has(key))return null;
  keys.add(key);
 }
 return ledger.items;
}

// Called inside the movement executor only after a committed route has
// reached its public destination. Schedules, nearby residents, and
// illustrations can never create this receipt.
export function recordNewYearArrival(ledger,worldId,event){
 if(!worldId||event?.worldId!==worldId||event.type!=="arrive"||!scope.has(event.actorId)||
    !publicClubRoom(event.locationId)||!eventId.test(event.id)||!Number.isFinite(date(event.recordedAt)))return ledger;
 const midnight=holidayMidnight(event.cityMs);
 if(midnight===null)return ledger;
 const rows=ledgerRows(ledger,worldId);
 if(!rows||rows.some(a=>a.midnight===midnight&&a.actorId===event.actorId))return ledger;
 const items=[...rows,{actorId:event.actorId,midnight,cityMs:event.cityMs,
  locationId:event.locationId,eventId:event.id,recordedAt:event.recordedAt}];
 const seasons=[...new Set(items.map(a=>a.midnight))].sort((a,b)=>b-a).slice(0,maxSeasons);
 return {version:1,worldId,items:items.filter(a=>seasons.includes(a.midnight))};
}

export function readOwnNewYearArrivals({world,worldId,actorId,realMs}={}){
 if(!worldId||!scope.has(actorId)||!stamp(realMs))return [];
 return (ledgerRows(world?.living_world_new_year_arrivals,worldId)||[])
  .filter(e=>e.actorId===actorId&&date(e.recordedAt)<=realMs)
  .sort((a,b)=>b.cityMs-a.cityMs);
}
export function normalizeNewYearReplay(ledger,prior,worldId,commit){
 const rows=ledgerRows(ledger,worldId);
 if(!rows||ledger===prior||!Number.isFinite(date(commit)))return prior;
 const known=new Set((ledgerRows(prior,worldId)||[]).map(a=>a.midnight+":"+a.actorId));
 return {...ledger,items:rows.map(a=>known.has(a.midnight+":"+a.actorId)?a:{...a,recordedAt:commit,replayed:true})};
}
export function readOwnNewYearArrivalMemory(args){
 return readOwnNewYearArrivals(args).slice(0,1).map(a=>({
  id:"ny-arrival-"+a.eventId,cityMs:a.cityMs,
  text:"В новогоднюю ночь ты действительно прибыла или прибыл в ночной клуб в "+
   new Date(a.cityMs).toISOString().slice(11,16)+". Прибытие не доказывает, что рядом были друзья или что состоялся разговор.",
 }));
}
export function newYearReference(text){
 return /(?:новогодн[а-яё]*|нов(?:ый|ого|ому|ом|ым)\s+год(?:[ауеом])?|новым\s+годом|31[./-]12|(?:0?1[./-]0?1)(?!\d)|31\s+декабря|1\s+января)/iu.test(String(text||""));
}
const asksPast=/как|где|что|кем|кто|был|пров[её]л|встречал|встретил|видел|помниш|вспомни|зачем|фото|сним|расскаж|почему|вр[её](?:т|шь|те)|лж[её]|врал|точно|правд|алиби/iu;
const future=/буд(?:ет|ешь|ем|ут|у|ете)|следующ[а-яё]*|планиру[а-яё]*|пойд[её]ш[ь]|собира[а-яё]*|предстоящ[а-яё]*/iu;
const photo=/фот[оа]|снимк|кадр|карусел|новост/iu;
const alcohol=/(?:напил[а-яё]*|выпил[а-яё]*|пьян[а-яё]*|алкогол[а-яё]*|шампан[а-яё]*|протрезв[а-яё]*|(?:что|сколько)\s+пил[аи]?)/iu;
const secrecy=/(?:секрет[а-яё]*|скрыва[а-яё]*|недоговарива[а-яё]*|умалчива[а-яё]*|обманыва[а-яё]*|отговарива[а-яё]*|не хочешь рассказывать|вр[её](?:т|шь|те)|лж[её]|врал[аи]?)/iu;
const changesSubject=/(?:сменим тему|давай о другом|не об этом|про другое|перейд[её]м к|забудь об этом)|(?:^|\s)(?:сейчас|сегодня|завтра)[^.!?]{0,40}(?:где|что|как|тренировк|работ|поезд|в клуб)|(?:тренировк|обед|ужин|подар[а-яё]*|работ[а-яё]*|деньг[а-яё]*|дорог[а-яё]*|интервью)/iu;
const directFollowup=/(?:точно|правд|не верю|фото|клуб|дома|с кем|ты там был[аи]?|помниш|не помнишь|что было|как это|та ночь|той ноч[ьи]|ту ночь)|^\s*(?:а |так )?(?:почему|и что|а дальше|дальше|потом|где именно|кто ещ[её]|и всё|да|нет|ладно|понял[аи]?|хорошо)\??[.!\s]*$/iu;
function holidayTopic(query,previousTurns){
 return resolvePhoneTopic(query,previousTurns,{
  opens:q=>newYearReference(q)&&(asksPast.test(q)||/\?/u.test(q)),
  follows:q=>photo.test(q)||alcohol.test(q)||secrecy.test(q)||directFollowup.test(q),
  switches:q=>future.test(q)||(!newYearReference(q)&&changesSubject.test(q)),
 });
}
export function isNewYearRecall(query,previousTurns=[]){return Boolean(holidayTopic(query,previousTurns));}

export function replyToNewYearRecall({world,worldId,actorId,query,previousTurns=[],cityMs,realMs,toast=[]}={}){
 if(!scope.has(actorId))return null;
 const topic=holidayTopic(query,previousTurns);
 if(!topic)return null;
 const yearText=String(query).match(/(?:^|\D)(20\d\d)(?=$|\D)/u)?String(query):topic.anchor;
 const explicitYear=yearText.match(/(?:^|\D)(20\d\d)(?=$|\D)/u);
 const dateRequested=yearText.match(/(?:31[./-]12[./-]?|31\s+декабря\s+)(20\d\d)/iu);
 const nowYear=stamp(cityMs)?new Date(cityMs).getUTCFullYear():null;
 const year=dateRequested?Number(dateRequested[1])+1:explicitYear?Number(explicitYear[1]):nowYear;
 const midnight=year===null?null:Date.UTC(year,0,1);
 const arrival=midnight===null?null:readOwnNewYearArrivals({world,worldId,actorId,realMs}).find(a=>a.midnight===midnight&&a.cityMs<=cityMs);
 const ownToast=midnight===null||!stamp(cityMs)||!Array.isArray(toast)?null:toast.find(t=>
  t?.id==="ny-toast-"+midnight&&stamp(t.cityMs)&&t.cityMs<=cityMs);
 const pictures=photo.test(query)?" В новостях была постановочная карусель. Она не доказывает, кто пришёл.":"";
 const feminine=actorId===CITY_NEW_YEAR_FRIENDS[0]||actorId===CITY_NEW_YEAR_FRIENDS[1];
 const previousClaim=previousTurns.slice(-5).some(r=>r?.speaker_type==="character"&&/(?:был[аи]? дома|пров[её]л[аи]?[^.!?]{0,40}дома|фотошоп|не напивал[асься]*|не хочу вдаваться в детали)/iu.test(r.content||""));
 const repair=previousClaim?"Я раньше "+(feminine?"ответила":"ответил")+" слишком уверенно. ":"";
 if(alcohol.test(query)){
  const drank=feminine?"выпила":"выпил", drinking=feminine?"пила":"пил";
  return repair+(ownToast?"Тост я помню. А что и сколько я "+drank+", сказать не могу.":"Не знаю, "+drinking+" ли я в ту ночь. Не хочу объяснять пробел в памяти алкоголем без оснований.")+pictures;
 }
 if(secrecy.test(query)||/^\s*почему[?! .]*$/iu.test(query)){
  if(ownToast)return repair+(feminine?"Я была":"Я был")+" на тосте в лаунже. Больше того, что помню, я не могу тебе сказать."+pictures;
  if(arrival)return repair+"Я помню, что "+(feminine?"пришла":"пришёл")+" в клуб. А подтверждённых подробностей встречи у меня нет."+pictures;
  return repair+"Дело не в секретах. Я помню план встретиться в клубе, но не могу подтвердить, где "+(feminine?"была":"был")+" в ту ночь."+pictures;
 }
 if(ownToast)return repair+(feminine?"Я была":"Я был")+" в лаунже клуба на новогоднем тосте. "+ownToast.text.replace("В лаунже клуба произнесли новогодний тост. ","").replace(" Это не запись об употреблении алкоголя.","")+pictures;
 if(arrival)return repair+(feminine?"Я пришла":"Я пришёл")+" в ночной клуб в "+new Date(arrival.cityMs).toISOString().slice(11,16)+". С кем я там "+(feminine?"виделась":"виделся")+", точно не помню."+pictures;
 return repair+"Я не могу точно сказать, где "+(feminine?"была":"был")+" в ту ночь. Собирались встретиться в клубе, но не хочу выдавать план за воспоминание."+pictures;
}
