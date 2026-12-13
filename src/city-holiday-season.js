import {CITY_NEW_YEAR_FRIENDS,cityNewYearFriendsWindow,eligibleNightClubVisitor} from "./night-club.js";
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
const venueProgram=[
 ["restaurant","restaurant","resthall",17,21,["Праздничное меню","Зимний ужин"],"В ресторане праздничная вечерняя программа."],
 ["mall","mall","mallshops",11,19,["Подарки в торговом центре","Зимние витрины"],"Торговый центр участвует с сезонной витриной и отделами подарков."],
 ["cinema","mall","mallcinema",15,20,["Зимний киносеанс","Праздничное кино"],"Зимний сеанс в кинотеатре торгового центра."],
 ["gym","gym","gymstudio",14,18,["Открытая тренировка","Новогодняя разминка"],"В фитнес-клубе запланирована открытая праздничная тренировка."],
 ["nightclub","nightclub","clubdance",22,26,["Зимний танцпол","Праздничный диджей-сет"],"Вечерняя музыкальная программа ночного клуба."],
 ["stripclub","stripclub","stripclub",22,26,["Праздничное шоу · 18+","Вечер сценических номеров · 18+"],"Публичная сценическая программа для взрослых. Приватные зоны не входят в афишу."],
];
const commonDayProgram=[
 ["centersquare","center","centersquare",12,20,["Огни городской площади","Прогулка по праздничному центру"],"Праздничная прогулка по центру города."],
 ["park","park","parkalley",13,18,["Зимняя прогулка в парке","Праздничные аллеи"],"Дневная зимняя программа в парке."],
 ["waterfront","waterfront","waterview",15,21,["Огни у воды","Зимняя прогулка по набережной"],"Прогулочная программа на набережной."],
 ["cafe","cafe","cafehall",14,19,["Горячий шоколад в кафе","Зимний вечер в кафе"],"В кафе праздничное меню и зимние напитки."],
];
const artFor={center:"square",park:"park",waterfront:"waterfront",cafe:"cafe",restaurant:"restaurant",mall:"mall",mallcinema:"cinema",gym:"gym",nightclub:"nightclub",stripclub:"stripclub"};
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
 const entries=[{...event(slug,title,locationId,zoneId,midnight+start*H,midnight+end*H,text),featured:true}];
 for(const [code,place,zone,from,to,titles,description] of [...commonDayProgram,...venueProgram]){
  if(commonDayProgram.some(v=>v[0]===code)&&place===locationId)continue;
  if(season.day===0&&code==="nightclub")continue;
  const finish=season.day===10?Math.min(to,24):to;
  entries.push(event(code,titles[(season.day+season.year)%titles.length],place,zone,midnight+from*H,midnight+finish*H,description));
 }
 if(season.day===0)entries.push(event("club","Новогодняя вечеринка","nightclub","clubdance",midnight+22*H,midnight+30*H,
  "В 22:00 открывается танцпол. В полночь встречаем Новый год. Клуб открыт до 06:00."));
 return entries;
}
export function cityHolidayProgram(now,{lookAhead=0}={}){
 if(!(now instanceof Date)||!Number.isFinite(now.getTime()))return [];
 const at=now.getTime();
 const today=programForDay(at),carry=programForDay(at-DAY).filter(e=>e.endsAt>at);
 if(!lookAhead)return [...carry,...today];
 return [...carry,...today,...programForDay(at+DAY)].filter(e=>e.endsAt>at&&e.startsAt<at+lookAhead).sort((a,b)=>a.startsAt-b.startsAt);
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
export function cityHolidayCalendar(now,roster=[]){
 const rows=cityHolidayProgram(now,{lookAhead:DAY}).map(e=>({kind:"holiday",name:"Новогодняя программа",activity:e.title,
  locationName:getCityLocation(e.locationId).name,startsAt:new Date(e.startsAt).toISOString(),endsAt:new Date(e.endsAt).toISOString()}));
 const slot=cityNewYearFriendsWindow(now);
 if(slot&&now.getTime()<slot.endsAt&&CITY_NEW_YEAR_FRIENDS.every(id=>roster.some(p=>String(p.id)===id&&eligibleNightClubVisitor(p))))rows.push({
  kind:"holiday",name:"София, Алина, Артём и Роман",activity:"Новогодняя встреча · запланировано",
  locationName:"Ночной клуб · лаунж",startsAt:new Date(slot.startsAt).toISOString(),endsAt:new Date(slot.endsAt).toISOString(),
 });
 return rows;
}
export function cityHolidayNews(now,roster=[]){
 const season=cityHolidaySeason(now);
 if(!season)return [];
 const events=programForDay(now.getTime());
 const headline=events.filter(e=>e.featured||e.key.endsWith("-club"));
 const others=events.filter(e=>!headline.includes(e));
 const news=headline.map(e=>({key:e.key,at:e.publishedAt,title:e.title,
  text:"Афиша · "+getCityLocation(e.locationId).name+" · "+hh(e.startsAt)+"–"+hh(e.endsAt)+". "+e.text,discussionTopic:"holiday",illustration:e.key.endsWith("-club")?"club-before":artFor[e.locationId]}));
 const listing=(kind,title,entries,illustration)=>{
  if(entries.length)news.push({key:"holiday-"+season.year+"-"+season.day+"-"+kind,at:events[0].publishedAt,title,
   text:entries.map(e=>hh(e.startsAt)+"–"+hh(e.endsAt)+" · "+(getCityLocation(e.zoneId)??getCityLocation(e.locationId)).name+": "+e.title).join("\n"),discussionTopic:"holiday",illustration});
 };
 listing("day","Куда сходить сегодня",others.filter(e=>!["nightclub","stripclub"].includes(e.locationId)),"day");
 listing("night","Ночная программа",others.filter(e=>["nightclub","stripclub"].includes(e.locationId)),"nightclub");
 if(season.day===1){
  const found=roster.filter(p=>p?.citySchedule?.profile_key==="city-mayor"&&String(p.name??"").trim());
  const byline=found.length===1?"Мэр · "+String(found[0].name).trim().slice(0,70):"Мэрия";
  news.unshift({key:"holiday-"+season.year+"-mayor",at:Date.UTC(season.year+1,0,1),title:"Новогоднее обращение мэра",
   text:"Дорогие жители! С Новым годом! Спасибо тем, кто в эту ночь на смене, и всем, кто делает наш город своим домом. Пусть в новом году будет больше поводов собираться вместе. Берегите друг друга и хороших вам праздников!",discussionTopic:"holiday",illustration:"mayor",byline});
 }
 const archive=cityHolidayClubArchive(now);
 if(archive&&season.day===1)news.splice(1,0,archive);
 else if(archive)news.push(archive);
 return news;
}
// Seasonal entries are editorial art, not proof anyone attended. Keep their
// original publication identity while shifting which day's program is shown.
const clubGallery=Object.freeze(["club-arrival","club-tree","club-bar","club-before","club-music","club-midnight","club-terrace","club-lounge","club-karaoke","club-water"]);
export function cityHolidayClubArchive(now){
 if(!(now instanceof Date)||!Number.isFinite(now.getTime()))return null;
 const year=now.getUTCFullYear(),at=Date.UTC(year,0,1);
 if(year<2027)return null;
 return {key:"holiday-"+(year-1)+"-club-gallery",at,title:"Новогодняя ночь в клубе",
  text:"От первых гостей до салюта над городом. Постановочные кадры новогодней ночи.",discussionTopic:"holiday",gallery:clubGallery};
}
export function activeHolidayEvents(now){
 return now instanceof Date?cityHolidayProgram(now).filter(e=>e.startsAt<=now.getTime()&&now.getTime()<e.endsAt):[];
}
export function activeHolidayOuting(now){
 return activeHolidayEvents(now).find(e=>e.featured)??null;
}
// A stable cohort changes with the date. Give each resident a stable first
// choice from the full day/night program rather than switching every tick.
export function cityHolidayOuting(character,now){
 if(!eligibleNightClubVisitor(character))return null;
 const events=activeHolidayEvents(now);
 if(!events.length)return null;
 const hour=now.getUTCHours(),day=Math.floor(now.getTime()/DAY),night=hour>=22||hour<6;
 const teamDay=hour<6?day-1:day;
 const seed=teamDay+"|"+character.id+(night?"|night":"|day");
 let hash=2166136261;
 for(const ch of seed){hash^=ch.charCodeAt(0);hash=Math.imul(hash,16777619)>>>0;}
 if(hash%100>=62)return null;
 const candidates=events.filter(e=>["nightclub","stripclub"].includes(e.locationId)===night&&
  (e.locationId!=="nightclub"||character.citySchedule?.profile_key!=="city-mayor")&&
  (e.locationId!=="stripclub"||String(character.gender??"").toLocaleLowerCase("ru-RU").match(/^(?:male|m|м|мужской|мужчина)$/u)));
 if(!candidates.length)return null;
 const program=programForDay(teamDay*DAY).filter(e=>["nightclub","stripclub"].includes(e.locationId)===night);
 const choice=program[(hash>>>8)%program.length];
 const event=candidates.find(e=>e.key===choice?.key);
 if(!event)return null;
 return {locationId:event.locationId,scheduledZoneId:event.zoneId,activity:event.title,cityHoliday:"winter-season"};
}
