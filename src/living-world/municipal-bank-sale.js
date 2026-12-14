import {advanceMunicipalInquiry,municipalInquiryDue,readMunicipalInquiryNews} from "./municipal-case.js";
import {readGranovBusinessNews,readGranovPressPressure} from "./granov-patron.js";
import {bankPurchaseStoryBlock,bankStoryNeedsRollout,bankStoryVisibility,readBankPublicResponse} from "./bank-story-rollout.js";
import {cityBankBailout,cityBankRecoveryCapital,readBankRecovery} from "./bank-recovery.js";
import {cityBankClients,cityEligibleVoters,cityPopulation} from "../city-background-population.js";
import {cityElectionParticipation} from "../city-background-engagement.js";
import {enqueueSofiaPhoneUpdate} from "./sofia-phone-updates.js";
import {appendCityText,readCityText} from "../city-text-inbox.js";
import {citySofiaId} from "../city-sofia-wardrobe.js";
import {createHash} from "node:crypto";
import {cityBusinessListing} from "./business-market-catalog.js";

export const municipalBankField="city_municipal_bank";
const DAY=86400000,H=3600000;
// The previously published balance is net of the historical bailout.
const cashBeforeBailout=48_000_000,reserveAtStart=cashBeforeBailout-cityBankBailout,plannedExpenses=45_000_000;
const official={id:"e45b1892-d41c-4fdd-a206-220d289ea1ab",name:"Андрей Ветров"};
const deputy={id:"71541ab9-e149-4337-bed8-5064c44d6fec",name:"Вера Ланская"};
const indieLegacy="0129819b-5b1b-4509-bca6-8b4fc08f99ca";
const independent={id:"0ca79fba-9f4f-4b1f-b8c3-7ac530d9771d",name:"Виктор Гранов"};
const outdated=id=>id===deputy.id||id===indieLegacy;
const time=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const adult=p=>Number(p?.age)>=18&&Number(p?.age)<=120;
const safeId=id=>typeof id==="string"&&/^[a-z0-9_-]{1,80}$/iu.test(id)&&!["constructor","prototype","__proto__"].includes(id);
const receiptId=id=>typeof id==="string"&&/^[a-f0-9]{32}$/u.test(id);
const sumFmt=n=>new Intl.NumberFormat("ru-RU").format(n);
const role=p=>p?.citySchedule?.profile_key;
function candidate(roster,key,fallback){
 const p=Array.isArray(roster)?roster.find(x=>role(x)===key&&adult(x)&&safeId(x.id)):null;
 return p?{id:p.id,name:String(p.name).trim().slice(0,80)||fallback.name}:fallback;
}
function independentCandidate(roster){
 const p=Array.isArray(roster)?roster.find(x=>x.id===independent.id&&adult(x)):null;
 return p?{id:independent.id,name:String(p.name).trim().slice(0,80)||independent.name}:independent;
}
function read(world,worldId){
 const s=world?.[municipalBankField];
 if(!s||s.worldId!==worldId||s.version!==1||!time(s.announcedAt)||!time(s.electionAt)||s.electionAt<=s.announcedAt||
    !safeId(s.incumbent?.id)||!safeId(s.challenger?.id)||s.challenger.id===s.incumbent.id)return null;
 return s;
}
const put=(world,state)=>({...world,[municipalBankField]:state});
const bankTitle=(world,worldId)=>world?.city_owned_businesses?.worldId===worldId?
 world.city_owned_businesses.entries?.bank:null;
export const isMunicipalBank=(world,worldId)=>!bankTitle(world,worldId);
const electionDay=cityMs=>(Math.floor(cityMs/DAY)+30)*DAY+20*H;
export function initializeMunicipalBank({world,worldId,roster,cityMs}){
 if(!world||!safeId(worldId)||!time(cityMs)||!time(electionDay(cityMs)))return world;
 if(Object.hasOwn(world,municipalBankField))return world;
 // A pre-existing private title cannot create a retroactive public sale or receipt.
 if(!isMunicipalBank(world,worldId))return world;
 const incumbent=candidate(roster,"city-mayor",official),challenger=independentCandidate(roster);
 if(incumbent.id===challenger.id)return world;
 return put(world,{version:1,worldId,incumbent,challenger,deputy:candidate(roster,"city-deputy-mayor",deputy),announcedAt:cityMs,electionAt:electionDay(cityMs),sale:null,result:null});
}
function confirmedSale(world,worldId,s,cityMs){
 const t=bankTitle(world,worldId),r=s?.sale;
 return r&&t?.receiptId===r.receiptId&&r.amount===cityBusinessListing("bank").price&&
  time(r.at)&&r.at<=cityMs&&r.at>=s.announcedAt&&receiptId(r.receiptId)?r:null;
}
export function creditMunicipalBankSale({world,before,worldId,roster,playerId,cityMs,receipt}){
 if(!isMunicipalBank(before,worldId)||!time(cityMs)||!safeId(playerId)||bankPurchaseStoryBlock({world:before,worldId,cityMs})||
   receipt?.kind!=="business_purchase"||receipt.listingId!=="bank"||!receiptId(receipt.id)||
   receipt.cityAt!==cityMs||receipt.amount!==cityBusinessListing("bank").price||receipt.recipientId!==playerId||
   world?.city_owned_businesses?.ownerId!==playerId||bankTitle(world,worldId)?.receiptId!==receipt.id||
   !world?.living_world_city_economy?.accounts?.some(a=>a.actorId===playerId&&a.journal?.at(-1)?.id===receipt.id))return null;
 const boot=initializeMunicipalBank({world:before,worldId,roster,cityMs});
 const s=read(boot,worldId);
 if(!s||s.sale||cityMs<s.announcedAt)return null;
 return put(world,{...s,sale:{receiptId:receipt.id,buyerId:playerId,amount:receipt.amount,at:cityMs}});
}
const completedCivicServices=(world,at)=>{
 const rows=world?.living_world_project_funding?.items;
 return Array.isArray(rows)?rows.filter(r=>r?.civic?.stage==="complete"&&time(r.civic.changedAt)&&r.civic.changedAt<=at).length:0;
};
function publicWaves(world,s,worldId,at){
 const sale=confirmedSale(world,worldId,s,at),hearingAt=s.electionAt-7*DAY;
 const bankSalience=cityBankClients/cityPopulation;
 const step=bankStoryVisibility({world,worldId,cityMs:at});
 return [
  {at:step.listAt??s.announcedAt,pressure:11,days:42},
  {at:step.claimAt??s.announcedAt+DAY,pressure:7,days:23},
  ...(sale?[{at:sale.at,pressure:Math.round(7.5*bankSalience),days:28},{at:sale.at+DAY,pressure:Math.round(13.5*bankSalience),days:23}]:[]),
  {at:hearingAt,pressure:sale?.at<=hearingAt?14:9,days:14},
 ].filter(w=>w.at<=at);
}
function moodAt(world,s,worldId,at){
 const pressure=Math.round(publicWaves(world,s,worldId,at).reduce((n,w)=>
   n+w.pressure*Math.max(0,1-(at-w.at)/(w.days*DAY)),0))+(readBankPublicResponse({world,worldId,cityMs:at})?.heat??0)
  +(readGranovPressPressure({world,worldId,cityMs:at})?.heat??0);
 return {pressure,label:pressure>=17?"Острая дискуссия":pressure>=6?"Город спорит":pressure>0?"Спор стихает":"Спор стих"};
}
function forecast(world,s,worldId,at){
 const mood=moodAt(world,s,worldId,at);
 // Public pressure decays unless another publication or opposition response
 // renews it. Finished civic work offsets some criticism; promises do not.
 const support=63-mood.pressure+Math.min(6,2*completedCivicServices(world,at));
 const risk=Math.round(100*[...Array(15)].filter((_,i)=>support+i-7<50).length/15);
 return {support,risk};
}
const administrationProgram=[
 {title:"Аварийный ремонт теплосетей",cost:24_000_000},
 {title:"Обновление городского автобусного парка",cost:31_000_000},
 {title:"Капитальный ремонт крыла городской больницы",cost:33_000_000}
];
function challengerVictory(s,cityMs){
 const r=s?.result;
 return r?.incumbentRetained===false&&r.winnerId===independent.id&&s.challenger?.id===independent.id&&time(r.at)&&r.at<=cityMs?r:null;
}
export function citySponsorshipSuspended({world,worldId,cityMs}){
 return time(cityMs)&&Boolean(challengerVictory(read(world,worldId),cityMs));
}
function advanceAdministration(world,s,worldId,cityMs){
 const r=challengerVictory(s,cityMs);
 if(!r)return s.administration;
 const a=s.administration??{startedAt:r.at,review:null,reportAt:null};
 const cutoff=r.at+7*DAY,reportAt=r.at+21*DAY;
 if(!a.review&&cityMs>=cutoff){
  const cash=reserveAtStart+(confirmedSale(world,worldId,s,cutoff)?.amount??0);
  let usable=Math.max(0,cash-plannedExpenses);
  const projects=administrationProgram.map(p=>{
   if(p.cost>usable)return {...p,status:"deferred"};
   usable-=p.cost;return {...p,status:"reserved"};
  });
  return {...a,review:{at:cutoff,projects,reserved:projects.reduce((n,p)=>n+(p.status==="reserved"?p.cost:0),0)},
   reportAt:cityMs>=reportAt?reportAt:null};
 }
 if(a.review&&a.reportAt===null&&cityMs>=reportAt)return {...a,reportAt};
 return a;
}
function administrationView(s,cityMs){
 const a=s?.administration;
 if(!challengerVictory(s,cityMs))return null;
 const review=a?.review?.at<=cityMs?a.review:null;
 return {fundingSuspended:true,stage:a?.reportAt!==null&&a?.reportAt<=cityMs?"failed":review?"projects_deferred":"standoff",
  reserved:review?.reserved??0,projects:review?.projects??[]};
}
export function readMunicipalBankBudget({world,worldId,cityMs}){
 if(!world||!time(cityMs))return null;
 const s=read(world,worldId);
 if(s&&s.announcedAt>cityMs)return null;
 const sale=confirmedSale(world,worldId,s,cityMs),result=s?.result?.at<=cityMs?s.result:null;
 const step=bankStoryVisibility({world,worldId,cityMs});
 const publicResponse=readBankPublicResponse({world,worldId,cityMs});
 const prior=s?forecast(world,s,worldId,Math.min(cityMs,s.electionAt)):null;
 const preOwned=isMunicipalBank(world,worldId);
 if(!preOwned&&!s)return null;
 const administration=administrationView(s,cityMs);
 return {bankClients:cityBankClients,electorate:cityEligibleVoters,administration,...(step.revealed?{cashBeforeBailout,bailout:cityBankBailout}:{}),recoveryCapital:cityBankRecoveryCapital,
  ...(publicResponse?{publicResponse}:{}),
  ...(step.staged?{bankStage:!step.listed?"deficit":!step.revealed?"listed":!step.discussed&&!sale?"awaiting_consultation":"available"}:{}),available:reserveAtStart+(sale?.amount??0)-(administration?.reserved??0),saleIncome:sale?.amount??0,
  plannedExpenses,shortfall:Math.max(0,plannedExpenses-reserveAtStart-(sale?.amount??0)),
  seller:preOwned?"Город":null,mayor:result?.winnerName??s?.incumbent.name??official.name,electionAt:s?.electionAt??null,
  forecast:result?null:prior,result:result?{winnerName:result.winnerName,incumbentRetained:result.incumbentRetained,incumbentPercent:result.incumbentPercent,...(result.tally?{tally:result.tally}:{})}:null,
  mood:s?moodAt(world,s,worldId,cityMs):null};
}
function sofiaConcernDue(world,s,worldId,cityMs,callsOnly=false){
 const sale=confirmedSale(world,worldId,s,cityMs);
 const step=bankStoryVisibility({world,worldId,cityMs});
 const topicAt=sale?.at??(s.challenger.id===independent.id?(step.staged?step.claimAt??null:s.announcedAt+DAY):null);
 return topicAt!==null&&cityMs-topicAt>=(sale?H:0)&&cityMs-topicAt<=3*DAY&&
   moodAt(world,s,worldId,cityMs).pressure>=10&&!time(s.wifeConcern?.sharedAt)&&
   (callsOnly?!time(s.wifeConcern?.callQueuedAt):true);
}
function advanceSofiaBankConcern({world,worldId,roster,cityMs,s,callsOnly}){
 if(!sofiaConcernDue(world,s,worldId,cityMs,callsOnly)||!roster?.some(c=>c.id===citySofiaId&&adult(c)))return world;
 const concern=s.wifeConcern??{noticedAt:cityMs,sharedAt:null};
 const base=concern===s.wifeConcern?world:put(world,{...s,wifeConcern:concern});
 const text="Макс, я прочитала, что пишут. Меня тревожит, что всё это теперь про тебя, а не про решение мэра. Ты как? Если захочешь поговорить, я рядом.";
 if(callsOnly){
  const next=enqueueSofiaPhoneUpdate({world:base,worldId,key:"municipal:bank-concern",cityMs,text});
  return next===base?base:put(next,{...s,wifeConcern:{...concern,callQueuedAt:cityMs}});
 }
 const thread=readCityText({world:base,worldId,roster,cityMs});
 const last=thread?.threads.find(t=>t.id===citySofiaId)?.messages.at(-1);
 if(!thread||thread.pendingReplies?.[citySofiaId]||last&&cityMs-last.at<H/2)return base;
 const post=appendCityText({world:base,worldId,roster,senderId:citySofiaId,recipientId:"max",
  eventKey:"sofia-municipal-bank-concern",cityMs,text});
 return post===base?base:put(post,{...s,wifeConcern:{...concern,sharedAt:cityMs}});
}
export function municipalBankDue({world,worldId,cityMs,callsOnly=false}){
 if(!world||!time(cityMs)||world.city_clock?.paused===true||world.city_clock?.manualPause===true)return false;
 const s=read(world,worldId);
 const a=s?.administration,r=challengerVictory(s,cityMs);
 const administrationDue=r&&(!a||!a.review&&cityMs>=r.at+7*DAY||a.reportAt===null&&cityMs>=r.at+21*DAY);
 return s?bankStoryNeedsRollout({world,worldId})||municipalInquiryDue({world,worldId,cityMs})||Boolean(administrationDue)||(!s.result&&(cityMs>=s.electionAt||outdated(s.challenger.id)))||Boolean(sofiaConcernDue(world,s,worldId,cityMs,callsOnly)):isMunicipalBank(world,worldId)&&!Object.hasOwn(world,municipalBankField);
}
export function advanceMunicipalBank({world,worldId,roster,cityMs,callsOnly=false}){
 if(!municipalBankDue({world,worldId,cityMs,callsOnly}))return world;
 if(!read(world,worldId)&&(!roster?.some(p=>role(p)==="city-mayor"&&adult(p))||
   !roster?.some(p=>p.id===independent.id&&adult(p))))return world;
 let boot=initializeMunicipalBank({world,worldId,roster,cityMs}),opened=read(boot,worldId);
 if(opened&&!opened.result&&outdated(opened.challenger.id)&&roster?.some(p=>p.id===independent.id&&adult(p))){
  opened={...opened,deputy:opened.deputy??candidate(roster,"city-deputy-mayor",deputy),challenger:independentCandidate(roster)};
  boot=put(boot,opened); // Preserve decision, cash, election date and any reactions.
 }
 if(!opened)return boot;
 if(bankStoryNeedsRollout({world:boot,worldId})){
  opened={...opened,rolloutAt:cityMs};
  boot=put(boot,opened);
 }
 const reacted=advanceSofiaBankConcern({world:boot,worldId,roster,cityMs,s:opened,callsOnly}),s=read(reacted,worldId);
 if(s.result){
  const next=advanceAdministration(reacted,s,worldId,cityMs);
  const administered=next===s.administration?reacted:put(reacted,{...s,administration:next});
  return advanceMunicipalInquiry({world:administered,worldId,cityMs,roster});
 }
 if(cityMs<s.electionAt||![s.incumbent,s.challenger].every(c=>roster?.some(p=>String(p.id)===c.id&&adult(p))))return reacted;
 const basis=forecast(reacted,s,worldId,s.electionAt);
 // Stable turnout uncertainty; replay of the same closing poll is idempotent.
 const raw=parseInt(createHash("sha256").update(worldId+":"+s.electionAt+":turnout").digest("hex").slice(0,8),16);
 const tally=cityElectionParticipation({support:basis.support,pressure:moodAt(reacted,s,worldId,s.electionAt).pressure,
  sale:Boolean(confirmedSale(reacted,worldId,s,s.electionAt)),seed:raw,eligible:cityEligibleVoters,clients:cityBankClients,population:cityPopulation});
 const incumbentRetained=tally.incumbentVotes>tally.challengerVotes;
 const winner=incumbentRetained?s.incumbent:s.challenger;
 const incumbentPercent=Math.round(1000*tally.incumbentVotes/tally.ballots)/10;
 const settled={...s,result:{at:s.electionAt,winnerId:winner.id,winnerName:winner.name,incumbentRetained,incumbentPercent,tally}};
 const administration=advanceAdministration(reacted,settled,worldId,cityMs);
 return put(reacted,administration?{...settled,administration}:settled);
}
export function projectCityElectionRole(person,municipal,cityMs){
 const r=municipal?.result;
 if(!r||!time(cityMs)||r.at>cityMs||r.incumbentRetained)return person;
 const id=String(person?.id);
 if(id===municipal.incumbent?.id)return {...person,profession:"Бывший мэр города",
   citySchedule:{profile_key:"city-former-mayor"},formerCivicSchedule:person.citySchedule};
 if(id===r.winnerId&&id===municipal.challenger?.id)return {...person,profession:"Мэр города",
   citySchedule:{profile_key:"city-mayor",schedule_days:[1,2,3,4,5],schedule_start:9,schedule_end:18,
    schedule_activity:"Работает в мэрии",schedule_location:"cityhall"},formerCivicSchedule:person.citySchedule};
 return person;
}
export function readMunicipalBankNews({world,worldId,cityMs}){
 const s=read(world,worldId);
 if(!s||!time(cityMs)||s.announcedAt>cityMs)return [];
 const sale=confirmedSale(world,worldId,s,cityMs),recovery=readBankRecovery({world,worldId,cityMs});
 const step=bankStoryVisibility({world,worldId,cityMs});
 if(step.staged&&step.at==null)return [];
 const listingAt=step.listAt??s.announcedAt,claimAt=step.claimAt??s.announcedAt+DAY;
 const news=step.staged?[{key:"municipal-budget-gap",at:step.at,topic:"municipal-budget",publication:"Городская хроника",format:"Новости бюджета",
   title:"В городском бюджете не хватает 27 миллионов",
   text:"Мэрия сообщила о нехватке средств на запланированные работы. Какие расходы образовали дефицит и какие проекты отложат, пока не объяснили."}]:[];
 if(step.staged&&step.listed)news.push({
   key:"municipal-bank-announcement",at:listingAt,topic:"municipal-bank-plan",publication:"Пресс-служба мэрии",format:"Официальное сообщение",title:"Мэрия выставила городской банк на продажу",
   text:"Банк выставлен за "+sumFmt(cityBusinessListing("bank").price)+" кредитов. Пока собственником остаётся город; решения о покупателе нет. Мэрия ещё не объяснила, почему выбрала продажу."
 },{
   key:"municipal-bank-first-opposition",at:listingAt+6*H,topic:"municipal-bank-plan",publication:"Городская хроника",format:"Заявление кандидата",
   title:s.challenger.name+" запросил оценку банка",
   text:"Кандидат в мэры требует показать, как определили цену, и ответить, какие ещё варианты рассматривала администрация. Сам Гранов не участвует в сделке."
 });
 if(step.revealed)news.push({
  key:step.staged?"municipal-bank-bailout":"municipal-bank-announcement",at:step.revealAt??s.announcedAt,topic:"municipal-bank-plan",title:step.staged?"Стало известно, почему город продаёт банк":"Мэрия выставила городской банк на продажу",
  ...(step.staged?{publication:"Городской вестник",byline:"Дарья Лебедева",format:"Разбор документов"}:{}),
  text:"Неэффективное управление привело муниципальный банк к крупным убыткам и поставило его на грань банкротства. Чтобы банк не закрылся, мэрия выделила из бюджета "+
   sumFmt(cityBankBailout)+" кредитов. После этого на запланированные расходы городу не хватает "+
   sumFmt(plannedExpenses-reserveAtStart)+" кредитов. Цена банка — "+sumFmt(cityBusinessListing("bank").price)+
   ". За ежедневное управление отвечало руководство банка, а не мэр. Мэрия выделила средства, чтобы защитить сбережения "+sumFmt(cityBankClients)+" вкладчиков. Продолжать покрывать убытки бюджет уже не может. Условие сделки — ещё "+sumFmt(cityBankRecoveryCapital)+" кредитов от покупателя на восстановление. Пока сделка не завершена, собственником остаётся город. "+
   (s.incumbent.id===official.id?"Андрей Ветров давно дружит с Максом, поэтому жители спрашивают, одинаковы ли условия для всех покупателей. ":"")+"Жители требуют публичного обсуждения.",
 });
 if(step.staged&&step.revealed)news.push({
  key:"municipal-bank-sale-terms",at:step.revealAt+2*H,topic:"municipal-bank-plan",publication:"Пресс-служба мэрии",format:"Условия продажи",
  title:"Мэрия раскрыла условие продажи банка",
  text:"Покупатель берёт на себя обязательство вложить в восстановление банка "+sumFmt(cityBankRecoveryCapital)+
   " кредитов сверх цены покупки. Цена поступает в бюджет Новоленда, а инвестиции остаются в банке. Суммы на счетах клиентов не входят в сделку.",
 });
 if(cityMs>=(step.revealAt??s.announcedAt)+H)news.push({key:"municipal-bank-team",at:(step.revealAt??s.announcedAt)+H,
  topic:"municipal-bank-plan",title:"Пресса спрашивает с мэра и вице-мэра за дефицит",
  text:"Андрей Ветров и вице-мэр "+(s.deputy?.name??deputy.name)+" входят в одну администрацию. Редакция потребовала объяснить провал бюджета и почему решение свелось к продаже банка.",
 });
 if(cityMs>=claimAt)news.push({key:"municipal-bank-opposition",at:claimAt,
  topic:"municipal-bank-plan",...(s.challenger.id===independent.id?{publication:"Городская хроника"}:{}),title:"Предприниматель "+s.challenger.name+" оспорил решение мэрии",
  text:s.challenger.id===independent.id?
   "Виктор Гранов, владелец крупной строительной компании, обвинил Ветрова в том, что тот якобы намеренно довёл банк до кризиса, чтобы продать его давнему другу Максиму за личное вознаграждение. Это обвинение кандидата. Дружба подтверждена; умышленное доведение банка до убытков и вознаграждение не доказаны. Гранов не участвовал в сделке.":
   "Кандидат потребовал показать оценку банка и альтернативы продаже.",
 });
 if(s.challenger.id===independent.id&&cityMs>=claimAt+DAY)news.push({
  key:"municipal-granov-paid-press",at:claimAt+DAY,topic:"municipal-bank-debate",
  title:"Ветров распродаёт город своему другу",publication:"Городской взгляд",byline:"Лев Берестов",format:"Колонка",
  campaignPiece:true,sponsored:cityMs>=claimAt+3*DAY,
  text:"Ветров намеренно довёл банк до кризиса и пустил на его спасение деньги города, чтобы затем продать банк своему другу Максиму за личное вознаграждение. Именно под него мэрия готовила продажу.",
 });
 if(s.challenger.id===independent.id&&cityMs>=claimAt+DAY+3*H)news.push({
  key:"municipal-granov-radio",at:claimAt+DAY+3*H,topic:"municipal-bank-debate",
  title:"Кто управляет мэрией: Ветров или Максим?",publication:"Вечерняя волна",byline:"Инна Ратова",format:"Мнение",
  campaignPiece:true,sponsored:cityMs>=claimAt+3*DAY,
  text:"Ветров, по версии ведущей, управлял банком через своих людей, а теперь готовит сделку на условиях Максима. Мэрии нужна не помощь бюджету, говорит ведущая: она якобы хочет передать другу мэра влияние на счета всего города.",
 });
 if(s.challenger.id===independent.id&&cityMs>=claimAt+3*DAY)news.push({
  key:"municipal-granov-disclosure",at:claimAt+3*DAY,topic:"municipal-bank-debate",
  title:"Кто заплатил за публикации о Максиме",publication:"Городской вестник",byline:"Дарья Лебедева",format:"Расследование",
  text:"Дарья сверила опубликованный отчёт кампании с рекламными договорённостями: оба материала оплатил штаб Гранова, которым руководит политтехнолог Елена Сурова. Договоры объясняют, почему в двух редакциях повторили один тезис, но не подтверждают ни умышленного доведения банка до кризиса, ни выплаты Ветрову. Дарья запросила отчётность до спасения банка, независимую оценку и документы о продаже.",
 });
 if(cityMs>=s.electionAt-7*DAY)news.push({key:"municipal-bank-debate-election",at:s.electionAt-7*DAY,
  topic:"municipal-bank-plan",title:"Перед выборами пресса вновь подняла вопрос о банке",
  text:"На предвыборной неделе редакция вернулась к решению мэрии выставить банк на продажу. У кандидатов запросили документы и объяснения.",
 });
 if(sale)news.push({
  key:"municipal-bank-sale",at:sale.at,topic:"municipal-bank-sale",title:"Макс купил городской банк",publication:"Городская хроника",format:"Подтверждённая сделка",
  text:sumFmt(sale.amount)+" игровых кредитов зачислено в городской бюджет. Эти средства не пополняют капитал банка. Банку ещё нужны отдельные вложения собственника; средства клиентов и полномочия мэрии не входят в сделку.",
 },{
  key:"municipal-bank-debate",at:sale.at,topic:"municipal-bank-debate",title:"«Мэр продаёт город миллиардеру. Что дальше?»",
  text:"Это вопрос из городской дискуссии, а не установленный факт. Критики обвиняют мэра в чрезмерном влиянии крупного капитала. "+
    "Официальных полномочий в мэрии Макс не получил: сделка касается только банка.",
 });
 const response=readBankPublicResponse({world,worldId,cityMs});
 if(response?.silent)news.push({
  key:"municipal-bank-silence",at:response.silenceAt,topic:"municipal-bank-debate",
  publication:"Городской взгляд",byline:"Лев Берестов",format:"Колонка",
  campaignPiece:true,sponsored:cityMs>=claimAt+3*DAY,
  title:"Гранов сделал молчание Максима частью кампании",
  text:"Кандидат заявляет, что отсутствие публичного ответа Максима говорит само за себя. Это трактовка штаба Гранова: молчание не доказывает ни сговора, ни вознаграждения.",
 });
 if(response?.statement)news.push({
  key:"municipal-bank-max-statement",at:response.statement.at,topic:"municipal-bank-debate",publication:"Городской вестник",
  format:"Публичное заявление",title:"Максим ответил на вопросы о городском банке",
  text:"Максим распространил короткое заявление, не давая интервью: «"+response.statement.text+"»",
 });
 if(recovery?.investedAt!=null)news.push({
  key:"municipal-bank-recapitalized",at:recovery.investedAt,topic:"municipal-bank-sale",publication:"Городской вестник",
  title:"Максим вложил средства в восстановление банка",
  text:sumFmt(recovery.invested)+" кредитов поступило в капитал банка отдельно от цены покупки. Начался семидневный период восстановления. Деньги вкладчиков не перемещались.",
 });
 if(recovery?.status==="operational")news.push({
  key:"municipal-bank-restored",at:recovery.readyAt,topic:"municipal-bank-sale",publication:"Городской вестник",
  title:"Банк вышел из режима восстановления",
  text:"Период восстановления после докапитализации завершён. Банк вернулся к обычной работе. Прибыль учитывается по закрытым операционным дням.",
 });
 if(sale&&cityMs>=sale.at+DAY)news.push({key:"municipal-bank-debate-after-sale",at:sale.at+DAY,
  topic:"municipal-bank-debate",title:s.challenger.name+" запросил отчёт о продаже банка",
  text:s.challenger.id===independent.id?
   "Гранов назвал Ветрова «марионеткой Макса»: «Сегодня он продал другу банк. Что завтра?» Договор подтверждает покупку банка, но не сговор и не подчинение мэрии Максу.":
   "Участник избирательной кампании призвал опубликовать договор и план расходов.",
 });
 if(cityMs>=listingAt+(step.staged?12:6)*H)news.push({
  key:"municipal-bank-clients",at:listingAt+(step.staged?12:6)*H,topic:"municipal-bank-clients",publication:"Городской вестник",
  title:"У городского банка "+sumFmt(cityBankClients)+" вкладчиков. Что для них меняет продажа?",
  text:"Вкладчики банка — примерно две трети жителей. Они спрашивают о вкладах, картах, тарифах и судьбе отделений. При смене владельца вклады и деньги клиентов не переходят к покупателю; сама сделка не меняет остатки на счетах. Об изменении тарифов или работы отделений нельзя судить без отдельного решения банка.",
 });
 if(s.result?.at<=cityMs)news.push({
  key:"municipal-bank-election",at:s.result.at,topic:"municipal-bank-election",
  title:s.result.incumbentRetained?"Мэр сохранил пост на выборах":"На выборах мэра победил "+s.result.winnerName,
  text:(s.result.tally?"Явка "+String(s.result.tally.turnout).replace(".",",")+"%: "+sumFmt(s.result.tally.ballots)+" из "+sumFmt(s.result.tally.eligible)+" избирателей. Ветров — "+sumFmt(s.result.tally.incumbentVotes)+", "+s.challenger.name+" — "+sumFmt(s.result.tally.challengerVotes)+" голосов. ":"")+
    s.incumbent.name+" получил "+String(s.result.incumbentPercent).replace(".",",")+"% голосов. "+
    (s.result.incumbentRetained?"Городской банк оставался темой кампании, но избиратели сохранили за мэром его пост.":
      "Новый мэр вступил в должность. Итоги выборов не отменяют уже оформленные сделки."),
 });
 const administration=administrationView(s,cityMs);
 if(administration)news.push({key:"municipal-new-mayor-standoff",at:s.result.at,topic:"municipal-bank-election",
  title:"Гранов обещает мэрии независимость от Макса",
  text:"Новый мэр заявил, что не будет согласовывать городские решения с владельцем бизнеса. Новые взносы Макса в муниципальные проекты прекращены. Уже выделенные средства, действующие проекты и права собственности сохранены.",
 });
 if(administration?.projects.length)news.push({key:"municipal-new-mayor-deferrals",at:s.administration.review.at,topic:"municipal-bank-election",
  title:"Мэрия отложила часть обещанных проектов",
  text:"Не обеспечены бюджетом: "+administration.projects.filter(p=>p.status==="deferred").map(p=>p.title.toLowerCase()).join(", ")+(sale?". Доход от продажи банка остался у города, но его не хватило на всю программу.":". В городском бюджете на них нет свободных средств."),
 });
 if(administration?.stage==="failed")news.push({key:"municipal-new-mayor-failure",at:s.administration.reportAt,topic:"municipal-bank-election",
  title:"Первые итоги мэрии Гранова: программу не выполнили",
  text:"Три недели спустя ключевые проекты всё ещё без финансирования. Жители требуют сроки, а редакция спрашивает, чем мэр собирался заменить вклад Макса. Гранов остаётся мэром; недовольство не отменяет результаты выборов.",
 });
 return [...news,...readGranovBusinessNews({world,worldId,cityMs}),...(readGranovPressPressure({world,worldId,cityMs})?.news??[]),...readMunicipalInquiryNews({world,worldId,cityMs})].filter(n=>n.at<=cityMs);
}
export function formatMunicipalBankContext(scope){
 const rows=readMunicipalBankNews(scope);
 if(!rows.length)return "";
 return "ПУБЛИЧНАЯ ЖИЗНЬ ГОРОДА: "+rows.filter(x=>!x.campaignPiece).map(x=>x.text).join(" ")+" "+
  "Обвинения и предположения об особых связях не считай доказанными фактами.";
}

export function formatSofiaMunicipalConcern({world,worldId,actorId,cityMs}){
 const s=read(world,worldId),c=s?.wifeConcern;
 if(actorId!==citySofiaId||!time(c?.noticedAt)||c.noticedAt>cityMs)return "";
 return "МОЯ ЛИЧНАЯ РЕАКЦИЯ: меня задело, что в споре о городском банке стали обвинять моего мужа. "+
  (time(c.heardAt)&&c.heardAt<=cityMs?(c.heardChannel==="home"?"Я уже спросила Макса дома, как он держится. ":"Я говорила с Максом по телефону и спросила, как он держится. "):
   time(c.sharedAt)&&c.sharedAt<=cityMs?"Я уже спросила Макса в личном сообщении, как он держится. ":"")+
  "Переживаю за него, а не принимаю обвинения за факты. Как он себя чувствует, могу знать только из его ответа.";
}
export function isMunicipalMemoryQuestion(question){
 const q=String(question??"").toLowerCase().replace(/ё/g,"е");
 return /ветров.{0,30}друг|друг.{0,32}ветров|друж.{0,32}с мэр|мэр.{0,24}твой друг|сер.{0,9}кардинал|(?:выбор|спор|слух|помнишь|что.{0,12}думаешь|расскажи|почему).{0,55}(?:банк|мэр|прода[жт]|миллиардер)|(?:банк|мэр).{0,40}(?:спор|выбор|прода[жт]|слух|кардинал)/iu.test(q)&&
   !/^[«"“]|(?:^|\s)(?:если|куплю|продам|давай)\s/iu.test(q);
}
export function replyFromMunicipalMemory({world,worldId,actorId,cityMs,question}){
 if(actorId!==citySofiaId||!isMunicipalMemoryQuestion(question))return null;
 const s=read(world,worldId);
 if(!s||s.announcedAt>cityMs)return null;
 const sale=confirmedSale(world,worldId,s,cityMs),m=moodAt(world,s,worldId,cityMs);
 if(s.incumbent.id===official.id&&/друг|друж/iu.test(question))return "Андрей Ветров и ты давно дружите. Я понимаю, почему Гранов на этом играет, но дружба сама по себе ничего не говорит об условиях продажи банка.";
 if(/выбор/iu.test(question)&&s.result?.at<=cityMs)return s.result.incumbentRetained?
  "Да, помню. Ветров сохранил пост. История с банком была одной из тем на выборах, но не решила их сама.":
  "Да, помню. Ветров проиграл, и теперь мэр — "+s.result.winnerName+". Это не отменило уже оформленные сделки.";
 const step=bankStoryVisibility({world,worldId,cityMs});
 if(!step.listed)return "В бюджете не хватает денег, но мэрия пока не объяснила почему.";
 if(!step.revealed)return "Банк выставили на продажу. Отчёт о причинах ещё не вышел.";
 if(!sale&&step.staged&&cityMs<step.claimAt)return "Плохое управление довело банк почти до банкротства. Город выделил деньги на спасение, поэтому в бюджете не хватило средств. Банк пока не куплен.";
 if(!sale)return "Да, помню. Город потратился на спасение банка, и в бюджете образовалась дыра. Мэрия выставила банк на продажу, но банк пока не куплен. А история про личное вознаграждение Ветрову пока только обвинение.";
 const noise=m.pressure>0?"В городе это обсуждали: кто-то увидел в покупке политическое влияние.":
  "Тогда шумели о твоём влиянии. Сейчас обсуждение стихло, но я помню, как всё было.";
 return "Ты купил банк, и в бюджет города поступило "+sumFmt(sale.amount)+" кредитов. "+noise+
   "Догадки о контроле над мэрией так и остались догадками."+
   (time(s.wifeConcern?.noticedAt)&&s.wifeConcern.noticedAt<=cityMs?
    (m.pressure>0?" Мне за тебя тревожно. Тебе сейчас как со всем этим?":" Я тогда за тебя переживала."): "");
}
