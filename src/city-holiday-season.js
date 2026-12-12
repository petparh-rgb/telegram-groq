import {eligibleNightClubVisitor} from "./night-club.js";
import {getCityLocation} from "./city-navigation.js";

const H=3600000,DAY=24*H;
const dayProgram=Object.freeze({
 0:["fair","Новогодняя ярмарка","center","centersquare",12,20,"На площади пройдёт новогодняя ярмарка. В 22:00 праздник продолжится в ночном клубе."],
 1:["park","Новогодняя прогулка","park","parkalley",13,18,"Днём в парке запланирована праздничная прогулка."],
 2:["waterfront","Зимняя набережная","waterfront","waterview",13,18,"Дневная программа на набережной: прогулки и фото у воды."],
 3:["cafe","Встречи за горячим шоколадом","cafe","cafehall",14,19,"В кафе запланирован праздничный день горячего шоколада."],
 4:["fair","Подарочная ярмарка","center","centersquare",12,19,"На городской площади запланирована ярмарка подарков."],
 5:["park","Зимние игры","park","parkalley",13,18,"В парке запланирована дневная программа зимних игр."],
 6:["waterfront","Огни набережной","waterfront","waterview",16,21,"Вечером на набережной в программе зимняя прогулка."],
 7:["cafe","Праздничные встречи в кафе","cafe","cafewindow",14,19,"Дневные встречи за столиками у окна внесены в программу кафе."],
 8:["fair","Зимняя ярмарка","center","centersquare",12,19,"На площади снова запланирована зимняя ярмарка."],
 9:["park","Зимний парк","park","parkalley",13,18,"В парке запланирован зимний прогулочный день."],
 10:["finale","Закрытие праздничного сезона","center","centersquare",16,21,"Финал праздничной программы пройдёт на городской площади."],
});
export function cityHolidaySeason(now){
 if(!(now instanceof Date)||!Number.isFinite(now.getTime()))return null;
 const year=now.getUTCFullYear(),m=now.getUTCMonth(),d=now.getUTCDate();
 if(m===11&&d===31)return {year,day:0,endsAt:Date.UTC(year+1,0,11)};
 if(m===0&&d<=10)return {year:year-1,day:d,endsAt:Date.UTC(year,0,11)};
 return null;
}
function programForDay(at){
 const date=new Date(at),season=cityHolidaySeason(date);
 if(!season)return [];
 const midnight=Math.floor(at/DAY)*DAY;
 const [slug,title,locationId,zoneId,start,end,text]=dayProgram[season.day];
 const event=(slug,title,locationId,zoneId,startsAt,endsAt,text)=>({
  key:"holiday-"+season.year+"-"+season.day+"-"+slug,title,locationId,zoneId,startsAt,endsAt,text,publishedAt:midnight,
 });
 const entries=[event(slug,title,locationId,zoneId,midnight+start*H,midnight+end*H,text)];
 if(season.day===0)entries.push(event("club","Новогодняя вечеринка","nightclub","clubdance",midnight+22*H,midnight+30*H,
  "В 22:00 открывается танцпол. В полночь встречаем Новый год. Клуб открыт до 06:00."));
 return entries;
}
export function cityHolidayProgram(now,{lookAhead=0}={}){
 if(!(now instanceof Date)||!Number.isFinite(now.getTime()))return [];
 const at=now.getTime();
 const today=programForDay(at),carry=programForDay(at-DAY).filter(e=>e.endsAt>at);
 if(!lookAhead)return [...carry,...today];
 return [...carry,...today,...programForDay(at+DAY)].filter(e=>e.endsAt>at&&e.startsAt<at+lookAhead);
}
export function cityHolidayBanner(now){
 const season=cityHolidaySeason(now);
 if(!season)return null;
 const events=cityHolidayProgram(now).filter(e=>e.endsAt>now.getTime());
 const event=events.find(e=>e.startsAt<=now.getTime())??events[0];
 return {title:"Новогодние дни · 31 декабря — 10 января",
  ...(event?{text:event.title+" · "+getCityLocation(event.locationId).name+" · "+hh(event.startsAt)+"–"+hh(event.endsAt)}:{text:"Праздничная программа на сегодня завершена."})};
}
const hh=at=>new Date(at).toISOString().slice(11,16);
export function cityHolidayCalendar(now){
 return cityHolidayProgram(now,{lookAhead:DAY}).map(e=>({kind:"holiday",name:"Новогодняя программа",activity:e.title,
  locationName:getCityLocation(e.locationId).name,startsAt:new Date(e.startsAt).toISOString(),endsAt:new Date(e.endsAt).toISOString()}));
}
export function cityHolidayNews(now){
 const season=cityHolidaySeason(now);
 if(!season)return [];
 return programForDay(now.getTime()).map(e=>({key:e.key,at:e.publishedAt,title:e.title,
  text:"Афиша · "+getCityLocation(e.locationId).name+" · "+hh(e.startsAt)+"–"+hh(e.endsAt)+". "+e.text,discussionTopic:"holiday"}));
}
export function activeHolidayOuting(now){
 return now instanceof Date?programForDay(now.getTime()).find(e=>e.locationId!=="nightclub"&&e.startsAt<=now.getTime()&&now.getTime()<e.endsAt)??null:null;
}
// A stable cohort changes with the event/date and protects ordinary jobs and
// commitments upstream. It is an itinerary only, never proof of attendance.
export function cityHolidayOuting(character,now){
 const event=activeHolidayOuting(now);
 if(!event||!eligibleNightClubVisitor(character))return null;
 let hash=2166136261;
 for(const ch of event.key+"|"+character.id){hash^=ch.charCodeAt(0);hash=Math.imul(hash,16777619)>>>0;}
 if(hash%100>=38)return null;
 return {locationId:event.locationId,scheduledZoneId:event.zoneId,activity:event.title,cityHoliday:"winter-season"};
}
