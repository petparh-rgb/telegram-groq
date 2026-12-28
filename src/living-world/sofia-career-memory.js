import {formatSeasonActorMemory} from "./novolend-season.js";
import {formatSofiaShowContext} from "./novolend-business-stories.js";
import {enqueueSofiaPhoneUpdate} from "./sofia-phone-updates.js";
import {getGossipCareerImpact} from "./sofia-gossip.js";
import {citySofiaId} from "../city-sofia-wardrobe.js";
import {appendCityText,readCityText} from "../city-text-inbox.js";
import {projectWorldLocation} from "../city-world-location.js";
import {cityBusinessListing} from "./business-market-catalog.js";
import {readStaffHistory} from "./city-business-staff.js";
import {readSofiaCareer} from "./sofia-career.js";

export const sofiaCareerMemoryField="city_sofia_career_memory";
const H=3600000,DAY=24*H;
const time=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const known=(e,at)=>time(e?.at)&&e.at<=at;
const read=(world,worldId)=>{
 const s=world?.[sofiaCareerMemoryField];
 return s?.worldId===worldId&&s.actorId===citySofiaId&&Array.isArray(s.milestones)&&Array.isArray(s.roles)&&Array.isArray(s.shared)
  ?s:{worldId,actorId:citySofiaId,milestones:[],roles:[],shared:[],lastShareAt:null};
};
const put=(world,state)=>({...world,[sofiaCareerMemoryField]:state});
const agencyProjects=[
 {id:"portfolio",minimumDays:0,recognition:8,respect:4,title:"«Линия» представила первое портфолио",
  publicText:"София собрала и выпустила первое портфолио агентства. В нём показаны направления, с которыми будет работать студия.",
  text:"Я собрала первое портфолио «Линии». Теперь у агентства есть что показать, а не только красивое название.",
  message:"Макс, я закончила первое портфолио «Линии». До этого было немного страшно, а сейчас впервые чувствую, что у агентства появился свой почерк."},
 {id:"casting",minimumDays:3,recognition:10,respect:5,title:"«Линия» открыла набор на кастинг",
  publicText:"София объявила открытый набор. Студия принимает заявки, результаты отбора будут отдельно.",
  text:"Я открыла приём заявок на кастинг, но отбор ещё впереди.",
  message:"Я открыла набор на наш первый кастинг. Хочется увидеть не только опытных моделей, но и тех, кто пока не решался попробовать."},
 {id:"lookbook",minimumDays:7,recognition:14,respect:7,title:"Агентство «Линия» выпустило лукбук",
  publicText:"София закончила студийный лукбук агентства. Подготовленные образы теперь собраны в отдельную подборку.",
  text:"Я закончила и выпустила студийный лукбук «Линии».",
  message:"Лукбук готов. Помнишь, я хотела сама придумывать съёмки? Сегодня пересмотрела подборку и подумала: вот, это уже не просто разговоры."},
];
const publicRoleCopy=(kind,name)=>kind==="assign"?"Макс назначил меня управляющей: "+name+". Бизнес по-прежнему его.":
 kind==="end"?"Я больше не управляю заведением «"+name+"».":"Макс подарил мне бизнес «"+name+"». Теперь я его владелица.";
export function rememberSofiaBusinessRole({world,worldId,listingId,kind,revision,cityMs}){
 const listing=cityBusinessListing(listingId);
 if(listing?.kind!=="business_purchase"||!["assign","end","gift"].includes(kind)||!Number.isSafeInteger(revision)||!time(cityMs))return world;
 if(kind==="gift"&&listingId==="model-agency")return world; // The career opening is the canonical gift record.
 const m=read(world,worldId),id="role-"+revision;
 if(m.roles.some(x=>x.id===id))return world;
 return put(world,{...m,roles:[...m.roles,{id,at:cityMs,listingId,kind}].slice(-30)});
}

const agencyLocation=id=>id==="modelagency"||id==="modelagencystudio";
function agencyVisit({world,worldId,cityMs}){
 const a=readSofiaCareer(world,worldId).agency,m=read(world,worldId);
 if(a?.ownerId!==citySofiaId||!time(a.openedAt)||a.openedAt>cityMs)return null;
 const eligible=at=>time(at)&&at>=a.openedAt&&at<=cityMs;
 const remembered=m.firstAgencyVisit;
 if(remembered?.arrivalId&&eligible(remembered.at))return remembered;
 const arrival=world.living_world_execution?.journal?.find(e=>e?.type==="arrive"&&e.worldId===worldId&&
  e.actorId===citySofiaId&&agencyLocation(e.locationId)&&e.id&&eligible(e.cityMs));
 if(arrival)return {at:arrival.cityMs,arrivalId:arrival.id};
 const milestone=m.milestones.find(x=>x.arrivalId&&eligible(x.at));
 return milestone?{at:milestone.at,arrivalId:milestone.arrivalId}:null;
}
function facts({world,worldId,cityMs}){
 const gossipImpact = getGossipCareerImpact({world,worldId,cityMs});
 if(gossipImpact)events.push({id:'gossip-impact',at:cityMs,topic:'reputation',text:gossipImpact,reply:gossipImpact,message:gossipImpact});
 const c=readSofiaCareer(world,worldId),m=read(world,worldId),events=[];
 const a=c.agency,f=c.foundation;
 if(a?.ownerId===citySofiaId&&known({at:a.openedAt},cityMs))events.push({id:"agency",at:a.openedAt,topic:"agency",
  text:"«Линия» теперь моё модельное агентство, Макс оформил его на меня."+(a.storyId&&c.dream?.storyId===a.storyId?" Я рассказала Максу о своей мечте, а он сам предложил помочь.":""),
  reply:"Макс, «Линия» теперь моя. Ты помог мне начать, а команду и съёмки я хочу строить сама.",
  message:"Макс, «Линия» уже на мне. Я правда рада, что взялась за это. Хочу сначала разобраться со студией и понять, с чего начать."});
 if(f?.ownerId===citySofiaId&&known({at:f.openedAt},cityMs)){
  events.push({id:"foundation",at:f.openedAt,topic:"foundation",
   text:"Я открыла фонд «Открытые двери» на стартовый бюджет, который предоставил Макс. Открытие фонда ещё не означает, что помощь уже дошла.",
   reply:"Фонд «Открытые двери» работает. Ты помог со стартовым бюджетом, а я занимаюсь тем, кому мы сможем помочь.",
   message:"Макс, я начала работу с «Открытыми дверями». Хочу, чтобы от фонда была конкретная польза, а не просто новость об открытии."});
  for(const g of (f.grants??[]).slice(0,10))if(known(g,cityMs)&&Number.isSafeInteger(g.index)&&g.index>=0&&typeof g.title==="string"){
   const label="«"+g.title+"»";
   events.push({id:"grant-"+g.index,at:g.at,topic:"foundation",recognition:3,respect:6,
    text:"Фонд выделил средства на проект "+label+". Результат проекта пока не подтверждён.",
    reply:"Из последних новостей фонда: мы выделили средства на проект "+label+". О результате пока рано говорить.",
    message:"Макс, у меня есть новость по фонду: выделили средства на проект "+label+". Теперь хочу проследить, как пойдёт работа."});
  }
 }
 for(const x of m.milestones){
  const task=agencyProjects.find(t=>t.id===x.id);
  if(task&&known(x,cityMs)&&a?.ownerId===citySofiaId)events.push({...task,at:x.at,topic:"agency",reply:task.text});
 }
 for(const x of m.roles){
  const offer=cityBusinessListing(x.listingId);
  if(offer&&known(x,cityMs)&&["assign","end","gift"].includes(x.kind)){
   const text=publicRoleCopy(x.kind,offer.name);
   events.push({id:x.id,at:x.at,topic:"role",listingId:offer.id,label:offer.name,text,reply:text});
  }
 }
 for(const e of readStaffHistory({world,worldId,actorId:citySofiaId,cityMs})){
  const name=cityBusinessListing(e.listingId)?.name;
  if(!name)continue;
  const text=(e.kind==="hire"?"Я приняла в команду: ":e.kind==="assign"?"Я выбрала управляющего: ":
    e.kind==="fire"?"Я завершила работу с сотрудником: ":e.kind==="appoint_deputy"?"Я назначила своим заместителем: ":"Я сменила управляющего: ")+e.workerName+". Заведение: "+name+".";
  events.push({id:e.id,at:e.at,topic:"staff",text,reply:text,
   message:"Макс, новость по команде. "+text});
 }
 return events.sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));
}
const pendingCareerReply=(p,cityMs,topic)=>{
 if(p?.ownerId!==citySofiaId||!time(p.cityAt)||p.cityAt>cityMs||!p.receiptId)return null;
 if(p.listingId==="model-agency"&&topic!=="foundation")return p.ownedGift?
   "Макс, ты подтвердил, что отдаёшь мне «Линию». После нашей сцены она перейдёт ко мне.":
   "Макс, агентство уже оплачено. После нашей сцены «Линию» оформят на меня.";
 if(p.listingId==="sofia-foundation"&&topic!=="agency")
   return "Стартовый бюджет фонда уже выделен. Я смогу запустить «Открытые двери» после нашей сцены.";
 return null;
};
export function formatSofiaCareerMemory({world,worldId,actorId,cityMs}){
 const seasonMemory=formatSeasonActorMemory({world,worldId,actorId,cityMs});
 if(actorId!==citySofiaId)return seasonMemory;
 const events=facts({world,worldId,cityMs}),career=readSofiaCareer(world,worldId);
 const roles=Object.entries(world?.city_owned_businesses?.worldId===worldId?(world.city_owned_businesses.entries??{}):{}).flatMap(([id,e])=>{
  const business=cityBusinessListing(id);
  if(!business||!e)return [];
  if(e.recipientId===actorId&&known({at:e.transferredAt},cityMs)&&id!=="model-agency")return ["Я владею бизнесом «"+business.name+"»: Макс его подарил."];
  if(e.managerId===actorId&&known({at:e.appointedAt},cityMs)){
   if(id==="bank"){
    const staff=world.city_business_staff?.worldId===worldId?world.city_business_staff.entries?.bank:null;
    if(staff&&staff.managerId!==actorId)return [];
    return ["Я управляющая городским банком, а собственник — Макс. По будням с 10:00 до 17:00 у меня работа в банке: разобраться в отчётах, встретиться с командой и следить за восстановлением. Я сама решаю, кого нанять, уволить и кому поручить работу заместителя. Это план и обязанности, а не утверждение, что я уже в банке или выполнила задачи."];
   }
   return ["Я управляю заведением «"+business.name+"», а собственник — Макс."];
  }
  return [];
 });
 const anchors=events.filter(e=>["agency","foundation"].includes(e.id));
 const m=read(world,worldId),sent=new Set(m.shared);
 const detail=events.filter(e=>!anchors.includes(e)).slice(-8).map(e=>e.text+(sent.has(e.id)?" Я уже поделилась этим с Максом.":""));
 const dream=career.dream&&!career.agency?"Я делилась с Максом мечтой о собственном агентстве. Разговор сам по себе не подтверждает, что агентство куплено.":"";
 const agencyContext=anchors.some(e=>e.id==="agency")?(agencyVisit({world,worldId,cityMs})
  ?"Макс сам передал мне «Линию» и уже знает, что это за агентство. Не переписывай это как сюрприз для него."
  :"Макс сам передал мне «Линию» и уже знает, что это за агентство. Мой первый визит туда ещё не подтверждён: не говори, будто уже была внутри, и не предлагай показать ему то, чего сама ещё не видела. Можно предложить съездить вместе и осмотреться."):null;
 const transition=world?.city_sofia_bank_handover;
 const handover=transition?.worldId===worldId&&known(transition,cityMs)&&
  world.city_owned_businesses?.entries?.bank?.managerId!==citySofiaId
   ?"Я передала управление банком. Это спокойное решение, не наказание и не ссора с Максом. Мой вклад в работу команды ценят; теперь я могу сосредоточиться на своей «Линии». Не говори, что мы уже обсуждали передачу лично, если такого разговора ещё не было. Если тема всплывёт, говори тепло, без обиды и упрёков.":null;
 const rows=[handover,formatSofiaShowContext({world,worldId,cityMs}),dream,pendingCareerReply(career.pending,cityMs),...anchors.map(e=>e.text),agencyContext,...roles,...detail].filter(Boolean);
 const careerCopy=rows.length?"МОЯ ПАМЯТЬ О КАРЬЕРЕ (личные подтверждённые факты, отдельно от планов):\n"+
  rows.map(x=>"- "+x).join("\n")+"\nОтвечай от первого лица. Если мы с Максом говорим о делах или о том, как прошёл день, я могу сама упомянуть одно свежее достижение, если ещё не рассказывала. Не додумывай сделки, показы, завершение проектов, чужие слова или реакцию Макса.":"";
 return [careerCopy,seasonMemory].filter(Boolean).join("\n");
}
export function sofiaCareerQuestion(text){
 const q=String(text??"").toLowerCase().replace(/ё/g,"е");
 if(/^[«"“]|(?:^|\s)(?:не|если)\s|куплю|давай|подарю|хочешь/u.test(q))return null;
 const topic=/фонд|благотвор/u.test(q)?"foundation":/агентств|кастинг|лукбук|портфолио|«лини/iu.test(q)?"agency":null;
 return topic&&/как|что|расскажи|помнишь|кто|есть ли|подар[ие]|ведешь|занимаешься|открыла|получилось|новост|успех|с тобой|твой|твое|твоем|твоего|покаж|видел|побывал|была|поедем|съезд/u.test(q)?{topic,q}:null;
}
export function replyFromSofiaCareerMemory({world,worldId,actorId,cityMs,question}){
 if(actorId!==citySofiaId)return null;
 const intent=sofiaCareerQuestion(question);
 if(!intent)return null;
 const all=facts({world,worldId,cityMs}).filter(e=>e.topic===intent.topic),first=all.at(0),last=all.at(-1);
 const pending=pendingCareerReply(readSofiaCareer(world,worldId).pending,cityMs,intent.topic);
 if(!last&&pending)return pending;
 if(!last)return intent.topic==="foundation"
   ?"Фонд ещё не запущен. Благотворительностью я хочу заниматься, но пока не могу рассказать о проектах как о сделанных."
   :"Своего агентства у меня пока нет. Я всё ещё мечтаю о том, чтобы собрать команду и самой придумывать съёмки.";
 const aboutOrigin=/подар|кто (?:тебе )?(?:купил|открыл|помог|оформил)|как (?:у тебя |оно )?появил|как (?:ты )?откры/u.test(intent.q);
 if(aboutOrigin)return first.reply;
 if(intent.topic==="agency"&&first.id==="agency"&&!agencyVisit({world,worldId,cityMs})&&
    /покаж|видел|побывал|была|поедем|съезд/u.test(intent.q))
   return "Ты же сам подарил мне «Линию», Макс. Я ещё не успела там побывать. Хочешь, съездим вместе? Мне самой интересно посмотреть студию.";
 const named=all.find(e=>e.id==="casting"&&intent.q.includes("кастинг")||
  e.id==="lookbook"&&intent.q.includes("лукбук")||e.id==="portfolio"&&intent.q.includes("портфолио"));
 if(named)return named.reply;
 if(intent.topic==="agency"&&/кастинг|лукбук|портфолио/.test(intent.q))
  return /кастинг/.test(intent.q)?"С кастингом ещё рано подводить итоги. Подтверждённых результатов у меня пока нет.":
   "Эту работу я ещё не закончила. Когда будет готова, расскажу.";
 return last.reply;
}
export function readSofiaCareerReputation(scope){
 const rows=facts(scope),visible=rows.length>0||!!formatSofiaCareerMemory({...scope,actorId:citySofiaId});
 if(!visible)return null;
 return {recognition:Math.min(100,rows.reduce((n,r)=>n+(r.recognition??0),0)),
  respect:Math.min(100,rows.reduce((n,r)=>n+(r.respect??0),0))};
}
export function readSofiaAgencyMilestoneNews(scope){
 return facts(scope).filter(e=>e.publicText).map(e=>({key:"sofia-agency-"+e.id,at:e.at,title:e.title,text:e.publicText}));
}
function possibleMilestone({world,worldId,cityMs,realMs}){
 const c=readSofiaCareer(world,worldId),m=read(world,worldId),a=c.agency;
 if(a?.ownerId!==citySofiaId||!time(a.openedAt))return null;
 const next=agencyProjects.find(t=>!m.milestones.some(x=>x.id===t.id));
 const now=new Date(cityMs),day=now.getUTCDay(),hour=now.getUTCHours();
 if(!next||cityMs<a.openedAt+next.minimumDays*DAY||day<1||day>5||hour<13||hour>=18||
   m.milestones.some(x=>Math.floor(x.at/DAY)===Math.floor(cityMs/DAY)))return null;
 const point=projectWorldLocation({world_state:world},citySofiaId,new Date(realMs));
 if(point?.locationId!=="modelagencystudio")return null;
 const arrival=world.living_world_execution?.journal?.findLast?.(e=>e?.type==="arrive"&&e.worldId===worldId&&
  e.actorId===citySofiaId&&e.locationId===point.locationId&&e.recordedAt===point.observedAt&&time(e.cityMs)&&
  e.cityMs>=a.openedAt&&cityMs-e.cityMs>=H/2&&Math.floor(e.cityMs/DAY)===Math.floor(cityMs/DAY));
 if(!arrival)return null;
 return {id:next.id,at:cityMs,arrivalId:arrival.id};
}
const usable=({world,worldId,cityMs,realMs})=>world&&typeof worldId==="string"&&worldId&&time(cityMs)&&time(realMs)&&
 world.city_clock?.paused!==true&&world.city_clock?.manualPause!==true;
function shareable(scope,m){
 if(time(m.lastShareAt)&&scope.cityMs-m.lastShareAt<12*H)return null;
 const sent=new Set(m.shared);
 return facts(scope).findLast(e=>e.message&&!sent.has(e.id)&&(m.shareCursorAt===undefined||e.at>m.shareCursorAt)&&scope.cityMs-e.at>=H&&scope.cityMs-e.at<=3*DAY)??null;
}
export function sofiaCareerMemoryDue(scope){
 if(!usable(scope))return false;
 const m=read(scope.world,scope.worldId);
 return !!(!m.firstAgencyVisit&&agencyVisit(scope)||possibleMilestone(scope)||shareable(scope,m));
}
export function advanceSofiaCareerMemory(scope){
 if(!usable(scope))return scope.world;
 let {world}=scope;
 const {worldId,cityMs,roster}=scope,previous=read(world,worldId);
 if(!roster?.some(c=>String(c.id)===citySofiaId&&Number(c.age)>=18))return world;
 const milestone=possibleMilestone(scope);
 const visit=!previous.firstAgencyVisit?agencyVisit(scope):null;
 const m=milestone||visit?{...previous,
  ...(milestone?{milestones:[...previous.milestones,milestone]}:{}),
  ...(visit?{firstAgencyVisit:visit}:{})}:previous;
 if(m!==previous)world=put(world,m);
 const share=shareable({...scope,world},m);
 if(!share)return world;
 if(scope.callsOnly){
  const next=enqueueSofiaPhoneUpdate({world,worldId,key:"career:"+share.id,cityMs,text:share.message});
  return next===world?world:put(next,{...m,shareCursorAt:share.at,lastShareAt:cityMs});
 }
 const current=readCityText({world,worldId,roster,cityMs});
 if(!current||current.pendingReplies?.[citySofiaId])return world;
 const recent=current.threads.find(t=>t.id===citySofiaId)?.messages.at(-1);
 if(recent&&cityMs-recent.at<H/2)return world;
 const next=appendCityText({world,worldId,roster,senderId:citySofiaId,recipientId:"max",
  text:share.message,eventKey:"sofia-career:"+share.id,cityMs});
 if(next===world)return world;
 // Summarize catch-up with the newest ready achievement, never replay a backlog.
 const shared=[...m.shared,share.id].slice(-32);
 return put(next,{...m,shared,shareCursorAt:share.at,lastShareAt:cityMs});
}
