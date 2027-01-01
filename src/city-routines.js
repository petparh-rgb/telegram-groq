import { compactRoutineForecast } from "./world-background-priority.js";
import { isSofiaHomeMorning } from "./shared-home-presence.js";
import {isVictoriaHouseholdResident} from "./city-victoria-household.js";
import { formatCityClock, getCityLocation, isStripClubArea, isStripClubOpen, cityPlaceIdentity } from "./city-navigation.js";
import { CITY_ZONE_GROUPS } from "./city-zones.js";
import { citySofiaId } from "./city-sofia-wardrobe.js";
import {CITY_NEW_YEAR_ACTIVITY,CITY_NEW_YEAR_FRIENDS_ACTIVITY,cityNewYearFriendsAt,eligibleNightClubVisitor,isCityNewYearParty,isClubRoom,isNightClubOpen} from "./night-club.js";

// Times are city UTC hours. Routines are defaults, not records of past events.
// Public co-location is a meeting opportunity, never proof of a conversation.
const plans = {
  "софия": { work: "center", start: 10, end: 15, after: "gym", from: 16, until: 18, days: [1, 2, 4, 6], weekend: "waterfront" },
  "роман": { work: "gym", start: 9, end: 19, after: "cafe", from: 19, until: 20, days: [1, 2, 3, 4, 5, 6], weekend: "park" },
  "алина": { work: "office", start: 10, end: 17, after: "cafe", from: 17, until: 19, weekend: "park" },
  "анна": { work: "center", start: 12, end: 16, after: "mall", from: 16, until: 18, weekend: "cafe" },
  "артем": { work: "office", start: 9, end: 18, after: "restaurant", from: 19, until: 21, weekend: "waterfront" },
  "виктория": { work: "office", start: 9, end: 17, after: "mall", from: 18, until: 19, weekend: "cafe" },
  "влад": { work: "office", start: 10, end: 18, after: "gym", from: 18, until: 20, weekend: "park" },
  "дарья": { work: "center", start: 10, end: 16, after: "waterfront", from: 16, until: 19, weekend: "park" },
  "дмитрий": { work: "office", start: 8, end: 17, after: "park", from: 18, until: 19, weekend: "restaurant" },
  "илья": { work: "office", start: 10, end: 18, after: "cafe", from: 18, until: 20, weekend: "mall" },
  "сюзи": { work: "center", start: 11, end: 15, after: "mall", from: 15, until: 17, weekend: "waterfront" },
};
// Sofia's World schedule is an optional circuit, not a series of scripted
// encounters. Stable blocks leave time for real travel and accepted plans.
const sofiaLunch=["waterfront","cafe","cafe","restaurant","cafe","restaurant","mall"];
const sofiaAfternoon=["park",null,null,"mall",null,"park",null];
const sofiaEvening=["waterfront","cafe","park","waterfront","restaurant","mall","cafe"];
const sofiaLeisureRooms={
  cafe:["cafewindow","cafepatio","cafehall"],
  restaurant:["resthall","restterrace","restbar"],
  mall:["mallshops","mallfood","mallcinema"],
  park:["parkalley","parklake","parkgarden","parkbenches"],
  waterfront:["waterwalk","waterpier","waterview","waterbenches"],
  center:["centerstreet","centersquare"],
  gym:["gymcardio","gymweights","gymstudio"],
  nightclub:["clubbar","clubdance","clublounge"],
};
export const sofiaEveningReturnHour=20.5;
export const isSofiaEveningReturnWindow=now=>{
 const hour=now.getUTCHours()+now.getUTCMinutes()/60;
 return hour>=sofiaEveningReturnHour||hour<6;
};
function sofiaLocalOuting(day,hour){
  if(hour>=10&&hour<12&&(day===0||day===6))return day===0?"park":"cafe";
  if(hour>=12.5&&hour<14.5)return sofiaLunch[day];
  if(hour>=15&&hour<18.5)return sofiaAfternoon[day];
  if(hour>=18.5&&hour<sofiaEveningReturnHour)return sofiaEvening[day];
  return null;
}
const normalWorkdays = [1, 2, 3, 4, 5];
export function sofiaTrainingSlot(now){const hour=now.getUTCHours()+now.getUTCMinutes()/60;return plans["софия"].days.includes(now.getUTCDay())&&hour>=plans["софия"].from&&hour<plans["софия"].until;}
const normalize = name => String(name || "").trim().toLocaleLowerCase("ru-RU").replace(/ё/g, "е");

// Stable daily variation for ordinary leisure only. Calendar forecasts,
// location views and meeting validation all use the same calculation.
const leisureAlternatives = Object.freeze(["park", "cafe", "mall", "waterfront", "restaurant"]);
function dailyLeisureLocation(character, preferred, now) {
  // Keep the preferred activity on roughly half of days. Do not change
  // a scheduled training session or working hours.
  if (!leisureAlternatives.includes(preferred)) return preferred;
  const key = String(character.id) + "|" + now.toISOString().slice(0, 10);
  let hash = 2166136261;
  for (const ch of key) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619) >>> 0;
  if (hash % 2 === 0) return preferred;
  const choices = leisureAlternatives.filter(id => id !== preferred);
  // Keep the existing authored preferences stronger than other options.
  // Every ordinary alternative remains possible; no new traits are inferred.
  const habits=residentLeisure[normalize(character.name)]||[];
  return weightedLeisureChoice(choices,habits,hashKey(key+"|alternative"));
}

function isAdult(character) {
  const age = String(character?.age ?? "").trim();
  return /^\d+$/.test(age) && Number(age) >= 18 && Number(age) <= 120;
}


// Registered weekly slots override the built-in forecast only while active.
// They do not create an observation or claim a visit occurred.
const registeredLocations = new Set(["nightclub","clubbar","reception","gymweights","cafecounter","restaurant","mallshops","residential","center","cityhall","bank","park","stripclub","officework"]);
const nightParkKeys = new Set(["night-park-lika", "night-park-timur"]);
export const isNightParkResident = person => nightParkKeys.has(person?.citySchedule?.profile_key);
const stripClubStaffKeys = new Set(["stripclub-manager", "stripclub-bartender", "stripclub-dancer-nika", "stripclub-dancer-maya"]);
export const isStripClubStaff = person => stripClubStaffKeys.has(person?.citySchedule?.profile_key);
export function isNightParkWindow(now) {
  const hour = now instanceof Date ? now.getUTCHours() : NaN;
  return hour >= 22 || hour < 6;
}
export function residentPublicLocationAllowed(person, locationId, now) {
  if(isCityNewYearParty(now)&&eligibleNightClubVisitor(person)&&isClubRoom(locationId))
    return Boolean(getCityLocation(locationId)&&!getCityLocation(locationId).private);
  if (isStripClubArea(locationId) && !isStripClubOpen(now)) return false;
  if (isStripClubStaff(person)) {
    const place = getCityLocation(locationId);
    return Boolean(place && !place.private && (place.id === "stripclub" || place.parent === "stripclub") && isStripClubOpen(now));
  }
  if (!isNightParkResident(person)) return true;
  const place = getCityLocation(locationId);
  return Boolean(place && !place.private && (place.id === "park" || place.parent === "park") && isNightParkWindow(now));
}

export function registeredRoutine(character, now) {
  const slot = character?.citySchedule;
  if (!slot || !Array.isArray(slot.schedule_days) || !slot.schedule_days.length ||
      slot.schedule_days.length > 7 || new Set(slot.schedule_days).size !== slot.schedule_days.length ||
      slot.schedule_days.some(day => !Number.isInteger(day) || day < 0 || day > 6) ||
      !Number.isInteger(slot.schedule_start) || !Number.isInteger(slot.schedule_end) ||
      slot.schedule_start < 0 || slot.schedule_start > 23 || slot.schedule_end < 0 ||
      slot.schedule_end > 23 || slot.schedule_start === slot.schedule_end ||
      !registeredLocations.has(slot.schedule_location) || typeof slot.schedule_activity !== "string" ||
      !slot.schedule_activity.trim() || slot.schedule_activity.length > 120) return null;
  const loc = getCityLocation(slot.schedule_location);
  if (!loc || loc.private || !residentPublicLocationAllowed(character, loc.id, now)) return null;
  if (loc.id === "stripclub" && !isStripClubOpen(now)) return null;
  if ((loc.id === "nightclub" || loc.id === "clubbar") && !isNightClubOpen(now)) return null;
  const day = now.getUTCDay(), hour = now.getUTCHours() + now.getUTCMinutes()/60;
  const start = slot.schedule_start, end = slot.schedule_end;
  const active = start < end ? slot.schedule_days.includes(day) && hour >= start && hour < end
    : (slot.schedule_days.includes(day) && hour >= start) || (slot.schedule_days.includes((day+6)%7) && hour < end);
  if (!active) return null;
  const parent = loc.parent || (loc.id === "reception" ? "gym" : loc.id === "clubbar" ? "nightclub" : loc.id);
  return {characterId:String(character.id),name:String(character.name),locationId:parent,activity:slot.schedule_activity.trim(),scheduledZoneId:loc.id === parent ? null : loc.id};
}

// Optional personal outings in stable blocks; work and registered shifts win.
// An outing is a possible destination for a registered resident. The
// executor still requires a committed origin and arrival.
const residentLeisure = Object.freeze({
  "софия":["cafe","mall","waterfront","park"],
  "роман":["park","cafe","waterfront","restaurant"],
  "алина":["cafe","mall","park"],"анна":["mall","cafe","waterfront"],
  "артем":["restaurant","waterfront","park"],"виктория":["mall","cafe","park"],
  "влад":["gym","park","waterfront"],"дарья":["waterfront","park","cafe"],
  "дмитрий":["park","restaurant","cafe"],"илья":["cafe","restaurant","mall"],
  "сюзи":["mall","waterfront","cafe"],
  "марк":["center","waterfront","park","cafe"],"денис":["cafe","park","mall"],
  "никита":["center","cafe","waterfront"],"елена":["mall","cafe","park"],
  "сергей":["gym","park","cafe"],"мария":["park","mall","waterfront"],
  "павел":["cafe","park","waterfront"],"кристина":["cafe","park","restaurant"],
  "андрей":["center","park","waterfront"],"ольга":["mall","center","cafe"]
});
const ordinaryWorkplaces=["office","center","cafe","mall","bank"];
const outingActivities = {cafe:"Свободное время",mall:"Свободное время",waterfront:"Свободное время",park:"Свободное время",restaurant:"Свободное время",center:"Свободное время",gym:"Свободное время",office:"Свободное время",bank:"Свободное время"};
// Named residents who already have leisure tastes but no authored work block.
// A forecast only: it does not record that they arrived or finished a task.
function ordinaryWorkday(character, now) {
  const name = normalize(character?.name);
  if (!Object.hasOwn(residentLeisure, name) || Object.hasOwn(plans, name)) return null;
  if (isNightParkResident(character) || isStripClubStaff(character)) return null;
  const day = now.getUTCDay();
  const hour = now.getUTCHours() + now.getUTCMinutes() / 60;
  if (!normalWorkdays.includes(day) || hour < 10 || hour >= 16) return null;
  const locationId = weightedLeisureChoice(ordinaryWorkplaces, residentLeisure[name], hashKey(String(character.id) + "|work"));
  if (!locationId) return null;
  return { characterId: String(character.id), name: String(character.name), locationId, activity: "Рабочие дела" };
}
function hashKey(key){let hash=2166136261;for(const ch of key)hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0;return hash;}
// Stable weighted choice: first authored preference has weight 3, second
// has weight 2, and other places have weight 1. No attendance is inferred.
export function weightedLeisureChoice(choices,preferences,hash){
  const weights=choices.map(id=>{const index=preferences.indexOf(id);return index===0?3:index===1?2:1;});
  const total=weights.reduce((a,b)=>a+b,0);
  if(!total||!Number.isSafeInteger(hash)||hash<0)return null;
  let draw=hash%total;
  for(let i=0;i<choices.length;i++){if(draw<weights[i])return choices[i];draw-=weights[i];}
  return null;
}
export function personalOuting(character, now, includeUnscheduled = false){
  if (isNightParkResident(character) || isStripClubStaff(character)) return null;
  const name=normalize(character?.name), choices=Object.hasOwn(residentLeisure,name)
    ? residentLeisure[name] : includeUnscheduled ? ["cafe","park","waterfront","mall","restaurant"] : null;
  if(!choices||!name||name==="макс"||!character?.id||!isAdult(character))return null;
  const hour=now.getUTCHours()+now.getUTCMinutes()/60;
  const block=hour>=8&&hour<10?"morning":hour>=13&&hour<15?"afternoon":hour>=19&&hour<22?"evening":null;
  if(!block||name==="софия"&&character.cityAddresses?.home?.unitId==="home"&&isSofiaEveningReturnWindow(now))return null;
  const seed=String(character.id)+"|"+now.toISOString().slice(0,10)+"|"+block;
  // Rest days and at-home time remain possible; never fill every empty slot.
  if(hashKey(seed+"|attendance")%100>=55)return null;
  const locationId=weightedLeisureChoice(choices,choices,hashKey(seed+"|place"));
  return {characterId:String(character.id),name:String(character.name),locationId,activity:outingActivities[locationId]};
}

function baseCityRoutine(character, now = new Date()) {
  if (!character?.id || !isAdult(character)) return null;
  const name = normalize(character.name);
  if (!name || name === "макс") return null;
  const newYearFriends=cityNewYearFriendsAt(character,now);
  if(newYearFriends)return {characterId:String(character.id),name:String(character.name),locationId:"nightclub",
    scheduledZoneId:newYearFriends.zoneId,activity:CITY_NEW_YEAR_FRIENDS_ACTIVITY,cityHoliday:"new-year"};
  if(isCityNewYearParty(now)&&eligibleNightClubVisitor(character))
    return {characterId:String(character.id),name:String(character.name),locationId:"nightclub",scheduledZoneId:"clubdance",
      activity:CITY_NEW_YEAR_ACTIVITY,cityHoliday:"new-year"};
  if (isVictoriaHouseholdResident(character)) {
    const day=now.getUTCDay(), hour=now.getUTCHours()+now.getUTCMinutes()/60;
    const person={characterId:String(character.id),name:String(character.name)};
    if(day===3&&hour>=13&&hour<15)return {...person,locationId:"mall",activity:"Личные покупки"};
    if(day===6&&hour>=14&&hour<16)return {...person,locationId:"park",activity:"Прогулка"};
    if(hour>=23||hour<6)return {...person,locationId:"residential",activity:"Свободное время",plannedHomeRest:true,homeUnitId:"home"};
    return {...person,locationId:"home",activity:"Дома по расписанию"};
  }
  if (isStripClubStaff(character)) return registeredRoutine(character, now);
  if (isSofiaHomeMorning(character, now)) {
    return { characterId: String(character.id), name: String(character.name), locationId: "home", activity: "Дома по расписанию" };
  }
  if(name==="роман"&&sofiaTrainingSlot(now))return {characterId:String(character.id),name:String(character.name),locationId:"gym",activity:"Работа в зале"};
  const registered = registeredRoutine(character, now);
  if (isNightParkResident(character)) return registered;
  if (registered) return registered;
  const hourAtAgency=now.getUTCHours()+now.getUTCMinutes()/60;
  if(String(character.id)===citySofiaId&&character.sofiaOwnsAgency&&
     normalWorkdays.includes(now.getUTCDay())&&hourAtAgency>=13&&hourAtAgency<18)
    return {characterId:String(character.id),name:String(character.name),locationId:"modelagency",
      scheduledZoneId:"modelagencystudio",activity:"Работа в модельном агентстве"};
  const plan = Object.hasOwn(plans, name) ? plans[name] : null;
  if (!plan) {
    const work = ordinaryWorkday(character, now);
    if (work) return work;
    if (Object.hasOwn(residentLeisure, name) || character.citySchedule) {
      const outing = personalOuting(character, now);
      if (outing) return outing;
    }
    return null;
  }
  const day = now.getUTCDay();
  const hour = now.getUTCHours() + now.getUTCMinutes() / 60;
  if (!Number.isFinite(hour)) throw new TypeError("Invalid city time");
  const working = (name === "роман" ? plan.days : normalWorkdays).includes(day);
  let locationId = null, activity = "Вне общественных локаций";
  if (name === "софия" && sofiaTrainingSlot(now)) {
    locationId = "gym"; activity = "Тренировка";
  } else if(name==="софия"&&sofiaLocalOuting(day,hour)){
    locationId=sofiaLocalOuting(day,hour); activity="Свободное время";
  } else if (working && hour >= plan.start && hour < plan.end) {
    locationId = plan.work;
    activity = name === "роман" ? "Работа в зале" : ["анна", "сюзи"].includes(name) ? "Личные дела" : "Рабочие дела";
  } else if (working && name !== "софия" && hour >= plan.from && hour < plan.until) {
    locationId = dailyLeisureLocation(character, plan.after, now); activity = "Свободное время";
  } else if (!working && hour >= 12 && hour < 15) {
    locationId = dailyLeisureLocation(character, plan.weekend, now); activity = "Свободное время";
  }
  if(!locationId){const outing=personalOuting(character,now);if(outing)return outing;}
  // Optional evening outing, stable for one night across midnight.
  // This is a forecast only: not proof of attendance or alcohol consumption.
  if(!locationId&&isNightClubOpen(now)&&(hour>=22||hour<2)){
    const night=new Date(now.getTime()-(hour<6?86400000:0));
    const key=String(character.id)+"|"+night.toISOString().slice(0,10)+"|nightclub";
    let hash=2166136261;
    for(const ch of key)hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0;
    const chance=[5,6].includes(night.getUTCDay())?30:12;
    if(hash%100<chance){locationId="nightclub";activity="Свободное время";}
  }
  return { characterId: String(character.id), name: String(character.name), locationId, activity };
}

// Calendar forecasts and both appointment systems sample the same routine
// boundaries, including Sofia's half-hour transitions.
export const nextCityRoutineBoundary = (at, end) => Math.min(end, (Math.floor(at / 900000) + 1) * 900000);

export const isSofiaSharedHomeResident = character => normalize(character?.name)==="софия"&&character?.cityAddresses?.home?.unitId==="home";

function unmanagedCityRoutine(character, now = new Date()) {
  const base=baseCityRoutine(character,now),addresses=character?.cityAddresses;
  if(isVictoriaHouseholdResident(character))return base;
  if(!addresses)return base;
  const hour=now.getUTCHours(), night=isSofiaSharedHomeResident(character)?isSofiaEveningReturnWindow(now):hour>=23||hour<6;
  // A registered night shift or a planned outing wins. Sleep is a private
  // home objective, not attendance at a public location.
  if(night&&!base?.locationId)
    return {characterId:String(character.id),name:String(character.name),locationId:"residential",
      activity:"Свободное время",plannedHomeRest:true,homeUnitId:addresses.home.unitId};
  if(isNightParkResident(character)||isStripClubStaff(character))return base;
  // Actual registered shifts retain their hours and venue. Ordinary legacy
  // work blocks can now use a real workplace room instead of an arbitrary zone.
  if(base?.locationId&&["Рабочие дела","Работа в зале"].includes(base.activity)){
    const place=cityPlaceIdentity(addresses.work.locationId);
    if(place)return {...base,locationId:place.buildingId||place.locationId,scheduledZoneId:place.roomId,workplaceId:addresses.work.id};
  }
  const h=now.getUTCHours();
  if(!addresses.work.scheduled&&!Object.hasOwn(plans,normalize(character.name))&&[1,3,5].includes(now.getUTCDay())&&h>=13&&h<16&&
     (!base?.locationId||base.activity==="Свободное время")){
    const place=cityPlaceIdentity(addresses.work.locationId);
    if(place)return {characterId:String(character.id),name:String(character.name),locationId:place.buildingId||place.locationId,
      scheduledZoneId:place.roomId,workplaceId:addresses.work.id,activity:"Рабочие дела"};
  }
  if(!base?.locationId&&h>=2&&h<8&&addresses.home.locationId==="residential")
    return {characterId:String(character.id),name:String(character.name),locationId:"residential",activity:"Возвращается в жилой район",homeUnitId:addresses.home.unitId};
  return base;
}

export function getCityRoutine(character, now = new Date()){
 let base=unmanagedCityRoutine(character,now);
 if(base?.locationId&&character?.cityStaffReleased?.some(r=>r.locationId===base.locationId||
    r.locationId===base.scheduledZoneId||getCityLocation(base.locationId)?.parent===r.locationId)&&
    !["Свободное время","Тренировка"].includes(base.activity)&&!base.cityHoliday)base=null;
 const hourOfDay=now.getUTCHours(),weekDay=now.getUTCDay();
 const bankDuty=String(character?.id)===citySofiaId&&isAdult(character)?character.cityBusinesses?.find(b=>
   b.id==="bank"&&b.role==="manager"&&b.since<=now.getTime()):null;
 const leadsBank=Boolean(bankDuty);
 const firstDayPassed=leadsBank&&Math.floor(bankDuty.since/86400000)<Math.floor(now.getTime()/86400000);
 // An actual bank appointment is her primary weekday job, ahead of the
 // previous gym/leisure/agency routine; plans are not observed presence.
 if(firstDayPassed&&weekDay>=1&&weekDay<=5&&hourOfDay>=10&&hourOfDay<17&&!base?.cityHoliday)
   return {characterId:String(character.id),name:String(character.name),locationId:"bank",activity:"Управление городским банком",
    businessRole:"manager",cityBusinessId:"bank",...(character.cityAddresses?.work?.locationId==="bank"?{workplaceId:character.cityAddresses.work.id}:{})};
 if(!character?.cityBusinesses?.length||!isAdult(character)||base?.cityHoliday||
   base?.locationId&&!base.plannedHomeRest&&base.activity!=="Свободное время")return base;
 const hour=now.getUTCHours(),day=now.getUTCDay(),night=hour===22||hour===23;
 const dayWindow=[10,11,17,18].includes(hour);
 if(!night&&!dayWindow)return base;
 const eligible=character.cityBusinesses.filter(b=>{
   const live=b.locationId==="nightclub"||b.locationId==="stripclub";
   return !(leadsBank&&b.id==="bank")&&b.since<=now.getTime()&&live===night&&residentPublicLocationAllowed(character,b.locationId,now)&&
     (b.locationId!=="nightclub"||eligibleNightClubVisitor(character))&&getCityLocation(b.locationId);
 });
 if(!eligible.length)return base;
 const job=eligible[(day+(night?0:hour>=17?1:0))%eligible.length],loc=getCityLocation(job.locationId);
 return {characterId:String(character.id),name:String(character.name),locationId:loc.parent??loc.id,
  scheduledZoneId:loc.id,activity:(job.role==="employee"?"Работа в заведении: ":"Управление: ")+job.name,businessRole:job.role,cityBusinessId:job.id};
}

export function formatRoutineReplyContext(character, cityTime) {
  const current = getCityRoutine(character, cityTime);
  const upcoming = compactRoutineForecast(character, cityTime.getTime(), getCityRoutine).intervals
    .filter(slot => Date.parse(slot.from) - cityTime.getTime() <= 6 * 3600000)
    .filter(slot => slot.activity !== current?.activity || slot.optional_location).slice(0, 2);
  return [
    "Текущее время города: " + formatCityClock(cityTime) + ".",
    character.cityAddresses ? "Твои закреплённые места: "+character.cityAddresses.home.label+"; работа — "+character.cityAddresses.work.label+". Адрес не доказывает текущее присутствие." : "",
    current?.locationId ? "По распорядку сейчас: " + (current.plannedHomeRest?"Возвращение домой и ночной сон":current.activity) + " (" + (getCityLocation(current.locationId)?.name || "место не уточнено") + ")." : "",
    ...upcoming.map(slot => "По распорядку с " + formatCityClock(new Date(slot.from)) + ": " + slot.activity + "."),
    "На прямой вопрос о времени, планах или спешке сначала ответь по существу от первого лица. Распорядок подсказывает планы, но сам по себе не подтверждает, где ты сейчас. Если план неизвестен, скажи об этом естественно.",
  ].filter(Boolean).join(" ");
}

// Preserve the building-level routine for calendars and established plans.
 // A finer forecast chooses one public zone per hour, never a private room.
export function getCityZoneRoutine(character,now=new Date()){
  const routine=getCityRoutine(character,now);
  if(!routine?.locationId||routine.plannedHomeRest)return routine;
  if(routine.scheduledZoneId)return {...routine,parentLocationId:routine.locationId,locationId:routine.scheduledZoneId};
  if (isNightParkResident(character)) return routine; // Find them at the main park, not a random subarea.
  let candidates=(CITY_ZONE_GROUPS[routine.locationId]||[]).filter(z=>!z.private).map(z=>z.id);
  if(routine.locationId==="nightclub"){
    candidates=["clubdance","clubbar","clublounge"];
  }else if(routine.locationId==="gym"){
    candidates=routine.activity==="Тренировка"?["gymcardio","gymweights","gymstudio"]:
      ["reception","gymweights","gymstudio","gymlounge"];
  }else if(routine.locationId==="office"&&routine.activity==="Рабочие дела"){
    candidates=["officework","officework","officework","officebreak"];
  }
  if(normalize(character.name)==="софия"&&Object.hasOwn(sofiaLeisureRooms,routine.locationId)){
    const rooms=sofiaLeisureRooms[routine.locationId].filter(id=>candidates.includes(id));
    // Related rooms cycle in order without picking waiting/parking areas
    // or repeating the same room in consecutive hours of a visit.
    if(rooms.length){
      const offset=now.getUTCDay()+now.getUTCHours();
      const locationId=rooms[offset%rooms.length];
      return {...routine,parentLocationId:routine.locationId,locationId};
    }
  }
  if(!candidates.length)return routine;
  const key=String(character.id)+"|"+Math.floor(now.getTime()/3600000);
  let hash=2166136261;
  for(const ch of key)hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0;
  return {...routine,parentLocationId:routine.locationId,locationId:candidates[hash%candidates.length]};
}

export function getCityVisitors(characters, locationId, now = new Date()) {
  const location=getCityLocation(locationId);
  if(!location||location.private||locationId==="home")return [];
  const unique = new Map();
  for (const character of characters || []) {
    const routine = getCityRoutine(character, now);
    const zone=getCityZoneRoutine(character,now);
    if (routine?.locationId === locationId) unique.set(routine.characterId, routine);
    else if(zone?.locationId===locationId)unique.set(zone.characterId,zone);
  }
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name, "ru"));
}
