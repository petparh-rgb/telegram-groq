import {createHash} from "node:crypto";
import {cityClockPending,readCityClock} from "./city-clock.js";
import {registeredRoutine} from "./city-routines.js";
import {projectWorldLocation} from "./city-world-location.js";
import {citySofiaId} from "./city-sofia-wardrobe.js";

const H=3_600_000,DAY=24*H,M=60_000,DURATION=90*M,CLUB_DURATION=45*M,REPEAT=5*DAY;
const LIMIT=6,WITNESSES=4,LOOKBACK=20*M;
const KIND="cafe-terrace-wind", CLUB="club-soundcheck";
const duration=kind=>kind===KIND?DURATION:kind===CLUB?CLUB_DURATION:0;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const token=/^[a-f0-9]{32}$/u;
const stamp=n=>Number.isSafeInteger(n)&&n>=0&&n<=8_640_000_000_000_000;
const own=value=>typeof value==="string"&&value.length>0&&value.length<=120;
const digest=(...bits)=>createHash("sha256").update(JSON.stringify(bits)).digest("hex").slice(0,32);
const cafePlaces=new Set(["cafe","cafehall","cafewindow","cafepatio","cafecounter"]);
const clubPlaces=new Set(["nightclub","clubfoyer","clubdance","clubbar","clublounge"]);
const clubCopies=Object.freeze({
 staff:["Пауза между сетами","Пока проверяли звук, гостей направляли в лаунж. Бар оставили открытым."],
 sofia:["В лаунже тоже жизнь","На танцполе сделали паузу, зато в лаунже наконец-то можно было разговаривать, не перекрикивая музыку."],
 visitor:["Музыка взяла паузу","Музыку на танцполе поставили на паузу для проверки звука. Бар и лаунж оставались открыты."],
});
const diningPlaces=new Set(["restaurant","restlobby","resthall","restbar","restterrace"]);
const copies=Object.freeze({
 staff:["Что поменялось у стойки","Террасу закрыли из-за ветра, зато внутри продолжали наливать кофе. Тем, кто собирался на воздух, предлагали сесть в зале."],
 sofia:["Кофе не на террасе","Сегодня в кафе террасу закрыли из-за ветра. Оно и к лучшему: на улице я бы только и делала, что ловила салфетки."],
 visitor:["С улицы в зал","На террасе сегодня не посидишь: её закрыли, пока не стихнет ветер. Внутри кафе работало как обычно."],
});

function eligibleRoster(roster){
 if(!Array.isArray(roster)||roster.length>100)return [];
 return roster.filter(p=>uuid.test(String(p?.id||""))&&/^\d{1,3}$/u.test(String(p.age??""))&&
   +p.age>=18&&+p.age<=120&&String(p.name||"").trim().toLowerCase()!=="макс");
}
function readLedger(world,worldId){
 const raw=world?.city_venue_incidents;
 if(raw==null)return [];
 if(raw.version!==1||raw.worldId!==worldId||!Array.isArray(raw.items)||raw.items.length>LIMIT)return null;
 const ids=new Set();
 for(const event of raw.items){
  if(!event||!duration(event.kind)||!token.test(event.id)||ids.has(event.id)||!stamp(event.from)||!stamp(event.until)||
     !stamp(event.realAt)||event.until-event.from!==duration(event.kind)||!Array.isArray(event.witnesses)||event.witnesses.length>WITNESSES)return null;
  ids.add(event.id);
  const seen=new Set();
  for(const w of event.witnesses){
   if(!w||!uuid.test(w.actorId)||seen.has(w.actorId)||!Object.hasOwn(copies,w.role)||!stamp(w.realAt)||
      w.realAt<event.realAt||!stamp(w.at)||w.at<event.from||w.at>=event.until||
      (w.role==="sofia")!==(w.actorId===citySofiaId))return null;
   seen.add(w.actorId);
  }
 }
 return raw.items;
}
function activeIncident(world,worldId,cityMs,kind=null){
 return readLedger(world,worldId)?.findLast(e=>(kind===null||e.kind===kind)&&e.from<=cityMs&&e.until>cityMs)??null;
}
function freshPublicVenue(world,actorId,realMs){
 const observed=projectWorldLocation({world_state:world},actorId,new Date(realMs));
 return observed&&realMs-Date.parse(observed.observedAt)<=LOOKBACK?observed:null;
}
function activeBarista(person,locationId,cityMs){
 if(locationId!=="cafecounter")return false;
 const shift=registeredRoutine(person,new Date(cityMs));
 return shift?.scheduledZoneId==="cafecounter"||
   /барист|сотрудни[кц] кафе|официант/u.test(String(person.profession||"").toLocaleLowerCase("ru-RU"));
}

// A closure starts only when processed by the simulation during opening hours.
// Time skipping over a potential opportunity does not fabricate an incident.
export function advanceCityVenueIncidents({world,worldId,roster,realMs,cityMs}={}){
 if(!world||!own(worldId)||!stamp(realMs)||!stamp(cityMs)||cityClockPending(world)||
   readCityClock(world.city_clock)?.paused)return world;
 const previous=readLedger(world,worldId);
 if(!previous)return world; // Respect an unknown future or invalid ledger version.
 const hour=new Date(cityMs).getUTCHours();
 let incident=activeIncident(world,worldId,cityMs);
 if(!incident){
  const day=new Date(cityMs);
  // Don't interrupt the fixed New Year's Eve program. An ordinary sound
  // check only becomes an event if the simulation actually visits the time.
  const allowedNight=(hour===22||hour===23)&&!(day.getUTCMonth()===11&&day.getUTCDate()===31);
  const kind=hour>=9&&hour<20?KIND:allowedNight?CLUB:null;
  if(!kind||previous.some(e=>e.kind===kind&&cityMs-e.from<REPEAT)||!stamp(cityMs+duration(kind)))return world;
  if(kind===CLUB&&!eligibleRoster(roster).some(p=>clubPlaces.has(freshPublicVenue(world,p.id,realMs)?.locationId)))return world;
  incident={id:digest(worldId,kind,cityMs),kind,from:cityMs,until:cityMs+duration(kind),realAt:realMs,witnesses:[]};
 }
 const existing=previous.some(e=>e.id===incident.id);
 if(realMs<incident.realAt)return world;
 const seen=new Set(incident.witnesses.map(w=>w.actorId)),witnesses=[];
 for(const person of eligibleRoster(roster)){
  const actorId=String(person.id);
  if(seen.has(actorId))continue;
  const point=freshPublicVenue(world,actorId,realMs);
  if(!point||!(incident.kind===CLUB?clubPlaces:cafePlaces).has(point.locationId)||(existing&&Date.parse(point.observedAt)<incident.realAt))continue;
  const role=actorId===citySofiaId?"sofia":(incident.kind===CLUB?point.locationId==="clubdance"&&registeredRoutine(person,new Date(cityMs))?.scheduledZoneId==="clubdance":activeBarista(person,point.locationId,cityMs))?"staff":"visitor";
  witnesses.push({actorId,role,at:cityMs,realAt:realMs});
  seen.add(actorId);
 }
 // Reserve one slot each for Sofia and the on-site staff perspective so a
 // crowd cannot fill the whole record before either arrives.
 const important=[...incident.witnesses,...witnesses];
 let selected=[];
 for(const role of ["sofia","staff","visitor"])selected.push(...important.filter(w=>w.role===role).slice(0,role==="visitor"?WITNESSES-2:1));
 if(existing&&selected.length===incident.witnesses.length&&selected.every((w,i)=>w===incident.witnesses[i]))return world;
 incident={...incident,witnesses:selected};
 const items=[...previous.filter(e=>e.id!==incident.id),incident].sort((a,b)=>a.from-b.from).slice(-LIMIT);
 return {...world,city_venue_incidents:{version:1,worldId,items}};
}

function venueFor(locationId){
 if(cafePlaces.has(locationId))return "cafe";
 if(diningPlaces.has(locationId))return "restaurant";
 if(clubPlaces.has(locationId))return "nightclub";
 return null;
}
export function readCityVenueCondition({world,worldId,roster,locationId,realMs,cityMs}={}){
 const venueId=venueFor(locationId);
 if(!venueId||!own(worldId)||!stamp(realMs)||!stamp(cityMs))return null;
 const h=new Date(cityMs).getUTCHours();
 const usualPeak=venueId==="cafe"?h>=8&&h<11||h>=17&&h<20:venueId==="nightclub"?h>=22||h<2:h>=18&&h<22;
 const label=venueId==="cafe"?(h>=8&&h<11?"Утренний кофе":h>=17&&h<20?"Вечерний поток":"Между часами пик"):
   (venueId==="nightclub"?"Вечер в клубе":h>=12&&h<15?"Обеденное время":h>=18&&h<22?"Время ужина":"Между часами пик");
 const visitorPoints=eligibleRoster(roster).map(p=>[p,freshPublicVenue(world,p.id,realMs)])
   .filter(([p,point])=>point&&venueFor(point.locationId)===venueId&&!activeBarista(p,point.locationId,cityMs));
 const seenCount=visitorPoints.length;
 const crowd=seenCount>=4?"busy":seenCount>=1?"steady":"unconfirmed";
 const crowdLabel=crowd==="busy"?"Сейчас людно":crowd==="steady"?"Есть посетители":null;
 const windowBusy=venueId==="cafe"&&visitorPoints.filter(([,point])=>point.locationId==="cafewindow").length>=3;
 const event=venueId==="cafe"?activeIncident(world,worldId,cityMs,KIND):venueId==="nightclub"?activeIncident(world,worldId,cityMs,CLUB):null;
 return {venueId,label,usualPeak,crowd,crowdLabel,windowBusy,...(event?.kind===CLUB?{
   notice:"На танцполе проверяют звук. Бар и лаунж открыты.",
   closedZone:"clubdance",alternativeZone:"clublounge",
 } :event?{
   notice:"Столики на террасе временно не обслуживаются из-за ветра. Зал открыт.",
   closedZone:"cafepatio",alternativeZone:"cafehall",
 }:{} )};
}

// Ordinary unreserved walk-ins can choose another room. A date, booking,
// named shift, or purposeful needs-driven trip retains its exact destination.
export function adjustCityVenueRoutine({world,worldId,roster,routine,character,realMs,cityMs}={}){
 if(!routine||routine.scheduledZoneId||routine.meetingId||routine.needKind||
   routine.activity!=="Свободное время"||!stamp(cityMs)||!stamp(realMs)||!own(worldId))return routine;
 if(routine.locationId==="cafepatio"&&activeIncident(world,worldId,cityMs,KIND))
   return {...routine,parentLocationId:"cafe",locationId:"cafehall"};
 if(routine.locationId==="clubdance"&&activeIncident(world,worldId,cityMs,CLUB))
   return {...routine,parentLocationId:"nightclub",locationId:"clublounge"};
 // No fictional seat allocation. Some visitors prefer a quieter main room
 // when several residents are actually present at the window.
 if(routine.locationId==="cafewindow"&&digest(worldId,character?.id,Math.floor(cityMs/(2*H))).charCodeAt(0)%2===0&&
   readCityVenueCondition({world,worldId,roster,locationId:"cafewindow",realMs,cityMs})?.windowBusy)
   return {...routine,parentLocationId:"cafe",locationId:"cafehall"};
 return routine;
}

export function readCityVenueIncidentNews({world,worldId,cityMs}={}){
 if(!stamp(cityMs)||!own(worldId))return [];
 const entries=(readLedger(world,worldId)||[]).filter(e=>e.from<=cityMs&&cityMs-e.from<=10*DAY).slice(-4).reverse();
 return entries.flatMap(e=>e.kind===CLUB?[{
  key:e.id,at:e.from,title:"Ночной клуб взял паузу на проверку звука",
  text:cityMs<e.until?"Диджей-сет поставили на паузу. Бар и лаунж открыты.":"Проверка звука закончилась. На танцполе снова музыка.",
  illustration:"nightclub",discussionTopic:"nightclub",
 }]:[{
  key:e.id,at:e.from,title:"Кафе закрыло террасу из-за ветра",
  text:cityMs<e.until?"Сильные порывы ветра вынудили временно прекратить обслуживание на террасе. Внутренний зал продолжает работать.":
    "Обслуживание на террасе временно прекращали из-за сильного ветра. Зал продолжал работать; ограничение уже снято.",
  discussionTopic:"cafe",
 },{
  key:e.id+":venue",at:e.from,title:"У стойки кафе",
  text:cityMs<e.until?"На террасе сегодня слишком ветрено. Если хотели сесть снаружи, заходите в основной зал.":
    "Снова можно сесть снаружи. Если внутри было шумно, на террасе теперь спокойно.",
  discussionTopic:"cafe",
 }]);
}
export function readCityVenueIncidentWitnessPosts({world,worldId,cityMs,realMs}={}){
 if(!stamp(cityMs)||!stamp(realMs)||!own(worldId))return [];
 return (readLedger(world,worldId)||[]).filter(e=>e.until<=cityMs&&cityMs-e.from<=10*DAY).slice(-3).reverse()
  .flatMap(e=>e.witnesses.filter(w=>w.realAt+20*M<=realMs)
    .map(w=>({id:digest(worldId,e.id,"witness",w.actorId),actorId:w.actorId,at:e.until,
      title:(e.kind===CLUB?clubCopies:copies)[w.role][0],text:(e.kind===CLUB?clubCopies:copies)[w.role][1],discussionTopic:e.kind===CLUB?"nightclub":"cafe"})));
}

export function formatCityVenueIncidentContext({world,worldId,characterId,cityMs,realMs}={}){
 if(!uuid.test(String(characterId||""))||!own(worldId)||!stamp(cityMs)||!stamp(realMs))return "";
 const event=(readLedger(world,worldId)||[]).findLast(e=>e.from<=cityMs&&cityMs-e.from<=5*DAY&&
   e.witnesses.some(w=>w.actorId===characterId&&w.at<=cityMs&&w.realAt<=realMs));
 if(!event)return "";
 const witness=event.witnesses.find(w=>w.actorId===characterId&&w.at<=cityMs&&w.realAt<=realMs);
 if(event.kind===CLUB)return "Подтверждённое личное наблюдение в клубе: на танцполе поставили музыку на паузу для проверки звука, бар и лаунж оставались открыты. "+
   (cityMs>=event.until?"Музыка уже вернулась. ":"Проверка ещё идёт. ")+"Не выдумывай спутников, встречи или отношения.";
 return "Подтверждённое личное наблюдение в кафе: террасу временно закрыли из-за ветра, зал продолжал работать. "+
   (witness.role==="staff"?"Ты была или был у стойки во время работы кафе. ":"Ты была или был в кафе в это время. ")+
   (cityMs>=event.until?"Террасу уже открыли. ":"Ограничение ещё действует. ")+
   "Упоминай, только если уместно. Не выдумывай покупки, спутников или время встречи.";
}
