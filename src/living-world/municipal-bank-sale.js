import {appendCityText,readCityText} from "../city-text-inbox.js";
import {citySofiaId} from "../city-sofia-wardrobe.js";
import {createHash} from "node:crypto";
import {cityBusinessListing} from "./business-market-catalog.js";

export const municipalBankField="city_municipal_bank";
const DAY=86400000,H=3600000;
const reserveAtStart=18_000_000,plannedExpenses=45_000_000;
const official={id:"e45b1892-d41c-4fdd-a206-220d289ea1ab",name:"Андрей Ветров"};
const deputy={id:"71541ab9-e149-4337-bed8-5064c44d6fec",name:"Вера Ланская"};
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
 const incumbent=candidate(roster,"city-mayor",official),challenger=candidate(roster,"city-deputy-mayor",deputy);
 if(incumbent.id===challenger.id)return world;
 return put(world,{version:1,worldId,incumbent,challenger,announcedAt:cityMs,electionAt:electionDay(cityMs),sale:null,result:null});
}
function confirmedSale(world,worldId,s,cityMs){
 const t=bankTitle(world,worldId),r=s?.sale;
 return r&&t?.receiptId===r.receiptId&&r.amount===cityBusinessListing("bank").price&&
  time(r.at)&&r.at<=cityMs&&r.at>=s.announcedAt&&receiptId(r.receiptId)?r:null;
}
export function creditMunicipalBankSale({world,before,worldId,roster,playerId,cityMs,receipt}){
 if(!isMunicipalBank(before,worldId)||!time(cityMs)||!safeId(playerId)||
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
 return [
  {at:s.announcedAt,pressure:11,days:42},
  {at:s.announcedAt+DAY,pressure:7,days:23},
  ...(sale?[{at:sale.at,pressure:5,days:28},{at:sale.at+DAY,pressure:9,days:23}]:[]),
  {at:hearingAt,pressure:sale?.at<=hearingAt?14:9,days:14},
 ].filter(w=>w.at<=at);
}
function moodAt(world,s,worldId,at){
 const pressure=Math.round(publicWaves(world,s,worldId,at).reduce((n,w)=>
   n+w.pressure*Math.max(0,1-(at-w.at)/(w.days*DAY)),0));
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
export function readMunicipalBankBudget({world,worldId,cityMs}){
 if(!world||!time(cityMs))return null;
 const s=read(world,worldId);
 if(s&&s.announcedAt>cityMs)return null;
 const sale=confirmedSale(world,worldId,s,cityMs),result=s?.result?.at<=cityMs?s.result:null;
 const prior=s?forecast(world,s,worldId,Math.min(cityMs,s.electionAt)):null;
 const preOwned=isMunicipalBank(world,worldId);
 if(!preOwned&&!s)return null;
 return {available:reserveAtStart+(sale?.amount??0),saleIncome:sale?.amount??0,
  plannedExpenses,shortfall:Math.max(0,plannedExpenses-reserveAtStart-(sale?.amount??0)),
  seller:preOwned?"Город":null,mayor:result?.winnerName??s?.incumbent.name??official.name,electionAt:s?.electionAt??null,
  forecast:result?null:prior,result:result?{winnerName:result.winnerName,incumbentRetained:result.incumbentRetained,incumbentPercent:result.incumbentPercent}:null,
  mood:s?moodAt(world,s,worldId,cityMs):null};
}
function sofiaConcernDue(world,s,worldId,cityMs){
 const sale=confirmedSale(world,worldId,s,cityMs);
 return sale&&cityMs-sale.at>=H&&cityMs-sale.at<=3*DAY&&
   moodAt(world,s,worldId,cityMs).pressure>=10&&!time(s.wifeConcern?.sharedAt);
}
function advanceSofiaBankConcern({world,worldId,roster,cityMs,s}){
 if(!sofiaConcernDue(world,s,worldId,cityMs)||!roster?.some(c=>c.id===citySofiaId&&adult(c)))return world;
 const concern=s.wifeConcern??{noticedAt:cityMs,sharedAt:null};
 const base=concern===s.wifeConcern?world:put(world,{...s,wifeConcern:concern});
 const thread=readCityText({world:base,worldId,roster,cityMs});
 const last=thread?.threads.find(t=>t.id===citySofiaId)?.messages.at(-1);
 if(!thread||thread.pendingReplies?.[citySofiaId]||last&&cityMs-last.at<H/2)return base;
 const post=appendCityText({world:base,worldId,roster,senderId:citySofiaId,recipientId:"max",
  eventKey:"sofia-municipal-bank-concern",cityMs,
  text:"Макс, я прочитала, что пишут. Меня тревожит, что всё это теперь про тебя, а не про решение мэра. Ты как? Если захочешь поговорить, я рядом."});
 return post===base?base:put(post,{...s,wifeConcern:{...concern,sharedAt:cityMs}});
}
export function municipalBankDue({world,worldId,cityMs}){
 if(!world||!time(cityMs)||world.city_clock?.paused===true||world.city_clock?.manualPause===true)return false;
 const s=read(world,worldId);
 return s?(!s.result&&cityMs>=s.electionAt)||Boolean(sofiaConcernDue(world,s,worldId,cityMs)):isMunicipalBank(world,worldId)&&!Object.hasOwn(world,municipalBankField);
}
export function advanceMunicipalBank({world,worldId,roster,cityMs}){
 if(!municipalBankDue({world,worldId,cityMs}))return world;
 if(!read(world,worldId)&&!["city-mayor","city-deputy-mayor"].every(key=>roster?.some(p=>role(p)===key&&adult(p))))return world;
 const boot=initializeMunicipalBank({world,worldId,roster,cityMs}),opened=read(boot,worldId);
 if(!opened)return boot;
 const reacted=advanceSofiaBankConcern({world:boot,worldId,roster,cityMs,s:opened}),s=read(reacted,worldId);
 if(s.result||cityMs<s.electionAt||![s.incumbent,s.challenger].every(c=>roster?.some(p=>String(p.id)===c.id&&adult(p))))return reacted;
 const basis=forecast(reacted,s,worldId,s.electionAt);
 // Stable turnout uncertainty; replay of the same closing poll is idempotent.
 const raw=parseInt(createHash("sha256").update(worldId+":"+s.electionAt+":turnout").digest("hex").slice(0,8),16);
 const margin=basis.support+(raw%15)-7;
 const incumbentRetained=margin>=50;
 const winner=incumbentRetained?s.incumbent:s.challenger;
 const incumbentPercent=margin===50?50.1:margin;
 return put(reacted,{...s,result:{at:s.electionAt,winnerId:winner.id,winnerName:winner.name,incumbentRetained,incumbentPercent}});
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
 const sale=confirmedSale(world,worldId,s,cityMs),news=[{
  key:"municipal-bank-announcement",at:s.announcedAt,topic:"municipal-bank-plan",title:"Мэрия выставила городской банк на продажу",
  text:"Мэр "+s.incumbent.name+" предложил продать муниципальный банк: на запланированные расходы городу не хватает "+
   sumFmt(plannedExpenses-reserveAtStart)+" кредитов. Цена банка — "+sumFmt(cityBusinessListing("bank").price)+
   ". Пока сделка не завершена, собственником остаётся город. Жители требуют публичного обсуждения.",
 }];
 if(cityMs>=s.announcedAt+DAY)news.push({key:"municipal-bank-opposition",at:s.announcedAt+DAY,
  topic:"municipal-bank-plan",title:s.challenger.name+" потребовала обсудить продажу публично",
  text:"Соперница мэра потребовала показать независимую оценку и объяснить, какие способы закрыть дефицит рассматривала мэрия.",
 });
 if(cityMs>=s.electionAt-7*DAY)news.push({key:"municipal-bank-debate-election",at:s.electionAt-7*DAY,
  topic:"municipal-bank-plan",title:"Перед выборами пресса вновь подняла вопрос о банке",
  text:"На предвыборной неделе редакция вернулась к решению мэрии выставить банк на продажу. У кандидатов запросили документы и объяснения.",
 });
 if(sale)news.push({
  key:"municipal-bank-sale",at:sale.at,topic:"municipal-bank-sale",title:"Макс купил городской банк",
  text:sumFmt(sale.amount)+" игровых кредитов зачислено в городской бюджет. Продан банковский бизнес, а не деньги клиентов или полномочия мэрии.",
 },{
  key:"municipal-bank-debate",at:sale.at,topic:"municipal-bank-debate",title:"«Мэр продаёт город миллиардеру. Что дальше?»",
  text:"Это вопрос из городской дискуссии, а не установленный факт. Критики обвиняют мэра в чрезмерном влиянии крупного капитала. "+
    "Официальных полномочий в мэрии Макс не получил: сделка касается только банка.",
 });
 if(sale&&cityMs>=sale.at+DAY)news.push({key:"municipal-bank-debate-after-sale",at:sale.at+DAY,
  topic:"municipal-bank-debate",title:s.challenger.name+" запросила отчёт о продаже банка",
  text:"Соперница мэра призвала опубликовать договор и план расходов. Она раскритиковала процедуру продажи; её слова не доказывают, что Макс влияет на решения мэрии.",
 });
 if(s.result?.at<=cityMs)news.push({
  key:"municipal-bank-election",at:s.result.at,topic:"municipal-bank-election",
  title:s.result.incumbentRetained?"Мэр сохранил пост на выборах":"На выборах мэра победила "+s.result.winnerName,
  text:s.incumbent.name+" получил "+String(s.result.incumbentPercent).replace(".",",")+"% голосов. "+
    (s.result.incumbentRetained?"Городской банк оставался темой кампании, но избиратели сохранили за мэром его пост.":
      "Новый мэр вступил в должность. Итоги выборов не отменяют уже оформленные сделки."),
 });
 return news;
}
export function formatMunicipalBankContext(scope){
 const rows=readMunicipalBankNews(scope);
 if(!rows.length)return "";
 return "ПУБЛИЧНАЯ ЖИЗНЬ ГОРОДА: "+rows.map(x=>x.text).join(" ")+" "+
  "Обвинения и предположения об особых связях не считай доказанными фактами.";
}

export function formatSofiaMunicipalConcern({world,worldId,actorId,cityMs}){
 const s=read(world,worldId),c=s?.wifeConcern;
 if(actorId!==citySofiaId||!time(c?.noticedAt)||c.noticedAt>cityMs)return "";
 return "МОЯ ЛИЧНАЯ РЕАКЦИЯ: меня задело, что после покупки банка слухи вокруг решения мэра стали касаться моего мужа. "+
  (time(c.sharedAt)&&c.sharedAt<=cityMs?"Я уже спросила Макса в личном сообщении, как он держится. ":"")+
  "Переживаю за него, а не принимаю обвинения за факты. Как он себя чувствует, могу знать только из его ответа.";
}
export function isMunicipalMemoryQuestion(question){
 const q=String(question??"").toLowerCase().replace(/ё/g,"е");
 return /сер.{0,9}кардинал|(?:выбор|спор|слух|помнишь|что.{0,12}думаешь|расскажи|почему).{0,55}(?:банк|мэр|прода[жт]|миллиардер)|(?:банк|мэр).{0,40}(?:спор|выбор|прода[жт]|слух|кардинал)/iu.test(q)&&
   !/^[«"“]|(?:^|\s)(?:если|куплю|продам|давай)\s/iu.test(q);
}
export function replyFromMunicipalMemory({world,worldId,actorId,cityMs,question}){
 if(actorId!==citySofiaId||!isMunicipalMemoryQuestion(question))return null;
 const s=read(world,worldId);
 if(!s||s.announcedAt>cityMs)return null;
 const sale=confirmedSale(world,worldId,s,cityMs),m=moodAt(world,s,worldId,cityMs);
 if(/выбор/iu.test(question)&&s.result?.at<=cityMs)return s.result.incumbentRetained?
  "Да, помню. Ветров сохранил пост. История с банком была одной из тем на выборах, но не решила их сама.":
  "Да, помню. Ветров проиграл, и мэром стала "+s.result.winnerName+". Это не отменило уже оформленные сделки.";
 if(!sale)return "Да, помню. Мэрия выставила банк на продажу из-за нехватки денег. Пресса и соперники требуют объяснений, но банк пока не куплен.";
 const noise=m.pressure>0?"В городе это обсуждали: кто-то увидел в покупке политическое влияние.":
  "Тогда шумели о твоём влиянии. Сейчас обсуждение стихло, но я помню, как всё было.";
 return "Ты купил банк, и в бюджет города поступило "+sumFmt(sale.amount)+" кредитов. "+noise+
   "Догадки о контроле над мэрией так и остались догадками."+
   (time(s.wifeConcern?.noticedAt)&&s.wifeConcern.noticedAt<=cityMs?
    (m.pressure>0?" Мне за тебя тревожно. Тебе сейчас как со всем этим?":" Я тогда за тебя переживала."): "");
}
