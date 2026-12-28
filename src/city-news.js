import {readSeasonNews} from "./living-world/novolend-season.js";
import {readBusinessStoryNews} from "./living-world/novolend-business-stories.js";
import {readBankBetrayalNews} from "./living-world/bank-betrayal-case.js";
import {readMunicipalBankNews} from "./living-world/municipal-bank-sale.js";
import {readPublicBusinessTitleNews,readSofiaBankAppointmentNews} from "./living-world/city-business-staff.js";
import {readSofiaAgencyMilestoneNews} from "./living-world/sofia-career-memory.js";
import {readSofiaCareerNews} from "./living-world/sofia-career.js";
import {readHolidayEncoreNews} from "./living-world/holiday-encore.js";
import {readMaxInterviewNews} from "./living-world/max-interview-desk.js";
import {cityHolidayClubArchive,cityHolidayNews} from "./city-holiday-season.js";
import {readCityInterviewNews} from "./living-world/city-interviews.js";
import {readPublicProjectFundingNews} from "./living-world/project-funding.js";
import {readCityVenueIncidentNews} from "./city-venue-life.js";
import {mergePublicPlanResults} from "./city-group-plans.js";

const H=3600000;
const outlets=Object.freeze([
 {name:"Городской вестник",description:"Независимые расследования и интервью Дарьи Лебедевой."},
 {name:"Городская хроника",description:"События Новоленда, решения и их последствия."},
 {name:"Пресс-служба мэрии",description:"Официальные заявления администрации, а не выводы редакции."},
 {name:"Городской взгляд",description:"Авторские колонки и политические обзоры."},
 {name:"Вечерняя волна",description:"Радио: комментарии и дискуссии."},
 {name:"Городской путеводитель",description:"Практическая информация о местах Новоленда."},
]);
const notes=Object.freeze({
 waterfront:["Набережная","В городском путеводителе: набережная подойдёт для прогулки у воды."],
 park:["Городской парк","В городском парке есть аллеи, пруд и спортивная площадка."],
 cityhall:["Мэрия","Мэрия есть на карте центра. Для визита можно выбрать её на карте города."],
});
const topics=Object.freeze({
 coffee:["Встреча за кофе","В городе состоялась запланированная встреча за кофе."],
 walk:["Прогулка","В городе состоялась запланированная прогулка."],
 meal:["Встреча за столом","В городе состоялась запланированная встреча за столом."],
 shopping:["Поход за покупками","В городе состоялся запланированный поход за покупками."],
});
const publicPlaces=new Set(["park","waterfront","cafe","cafehall","cafewindow","cafepatio","restaurant","resthall","restterrace","mall"]);
// Only the confirmed, already-public city calendar is used. No movement
// journal, companion names, story archive, private rooms or raw prose.
export function readCityNews({world,worldId,roster,cityMs,id,liked}){
 const posts=[];
 const push=(key,at,[title,text],discussionTopic,byline,illustration,gallery,publication,sponsored=false,format=null)=>{
  const postId=id(worldId,"news",key);
  posts.push({id:postId,at,title,text,mature:false,liked:liked.has(postId),discussionTopic,publication:publication||(at===null?"Городской путеводитель":byline?"Городской вестник":"Городская хроника"),...(sponsored?{sponsored:true}:{}),...(format?{format}:{}),...(byline?{byline}:{}),...(illustration?{illustration}:{}),...(gallery?{gallery}:{})});
 };
 const holiday=cityHolidayNews(new Date(cityMs),roster);
 const archive=cityHolidayClubArchive(new Date(cityMs));
 if(archive&&!holiday.some(entry=>entry.key===archive.key))holiday.push(archive);
 for(const entry of holiday)push(entry.key,entry.at,[entry.title,entry.text],entry.discussionTopic,entry.byline,entry.illustration,entry.gallery);
 const encore=readHolidayEncoreNews(world,worldId,cityMs);
 if(encore)push(encore.key,encore.at,[encore.title,encore.text],"holiday",undefined,"nightclub");

 for(const entry of [...readMaxInterviewNews({world,worldId,roster,cityMs}),...readCityInterviewNews({world,worldId,roster,cityMs})])
  push(entry.key,entry.at,[entry.title,entry.text],entry.discussionTopic,entry.byline,entry.illustration,undefined,undefined,false,"Интервью");
 for(const entry of readCityVenueIncidentNews({world,worldId,cityMs}))push(entry.key,entry.at,[entry.title,entry.text],entry.discussionTopic,undefined,entry.illustration);
 for(const event of [...readSofiaCareerNews({world,worldId,cityMs}),...readSofiaAgencyMilestoneNews({world,worldId,cityMs})])
   push(event.key,event.at,[event.title,event.text],"city",undefined,"sofia");
 for(const event of readSeasonNews({world,worldId,cityMs}))
   push(event.key,event.at,[event.title,event.text],event.topic,event.byline,undefined,undefined,event.publication);
 for(const event of readBusinessStoryNews({world,worldId,cityMs}))
   push(event.key,event.at,[event.title,event.text],event.topic,event.byline,undefined,undefined,event.publication);
 for(const event of readBankBetrayalNews({world,worldId,cityMs}))
   push(event.key,event.at,[event.title,event.text],"municipal-bank-debate",undefined,"bank",undefined,event.publication,false,event.format);
 for(const event of readMunicipalBankNews({world,worldId,cityMs}))
   push(event.key,event.at,[event.title,event.text],event.topic,event.byline,event.key==="municipal-bank-opposition"&&event.publication?"granov":event.topic==="municipal-bank-election"?"cityhall":"bank",undefined,event.publication,event.sponsored,event.format);
 for(const event of readSofiaBankAppointmentNews({world,worldId,roster,cityMs}))
   push(event.key,event.at,[event.title,event.text],event.topic,undefined,"bank",undefined,event.publication,false,event.format);
 for(const event of readPublicBusinessTitleNews({world,worldId,roster,cityMs}))
   push(event.key,event.at,[event.title,event.text],"city");
 for(const event of readPublicProjectFundingNews({world,worldId,cityMs}))
   push(event.key,event.at,[event.title,event.text],event.discussionTopic,undefined,"max");
 let publishedMeetings=0;
 for(const p of mergePublicPlanResults(world?.public_group_plan_results,[],roster,new Date(cityMs))){
  if(publishedMeetings>=4)break;
  if(p.status==="completed"&&publicPlaces.has(p.location_id)&&Object.hasOwn(topics,p.activity)&&
      cityMs-Date.parse(p.resolved_at)>=2*H){
   push(p.plan_id,Math.floor(Date.parse(p.resolved_at)/(24*H))*24*H,topics[p.activity],({coffee:"cafe",walk:"park",meal:"restaurant",shopping:"shopping"})[p.activity]);
   publishedMeetings++;
  }
 }
 for(const [key,copy] of Object.entries(notes))push(key,null,copy,key);
 return {creatorId:null,authors:[],outlets,posts:posts.sort((a,b)=>(b.at??-1)-(a.at??-1)),mature:false,news:true};
}
