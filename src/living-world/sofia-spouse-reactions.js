import {bankCaseSofiaSeparation} from "./bank-betrayal-case.js";
import {createHash} from "node:crypto";
import {cityClockPending,readCityClock} from "../city-clock.js";
import {citySofiaId} from "../city-sofia-wardrobe.js";
import {readCityInterviewNews} from "./city-interviews.js";
import {readBankPublicResponse} from "./bank-story-rollout.js";
import {municipalBankField,readMunicipalBankBudget,readMunicipalBankNews} from "./municipal-bank-sale.js";
import {readProjectFunding} from "./project-funding.js";
import {enqueueSofiaPhoneUpdate} from "./sofia-phone-updates.js";

const H=3600000,MAX=32,field="city_sofia_spouse_reactions";
export const sofiaBankFirstAsk=Object.freeze({
 warm:"Макс, я весь день думаю о том, что про тебя пишут. Ты ведь ничего такого не сделал, а они повторяют это так, будто всё уже доказано. Я знаю, ты не любишь интервью. Может, скажешь сам пару слов о банке? Мне тяжело смотреть, как они портят твоё имя.",
 reserved:"Меня правда тревожит, что штаб Гранова превращает твоё молчание в обвинение. Может, стоит ответить коротко и по фактам? Давать интервью для этого не нужно.",
});
const allowed=new Set(["proud","worried","thoughtful","disappointed"]);
const stamp=x=>Number.isSafeInteger(x)&&x>=0;
const compact=(s,n)=>String(s??"").replace(/[\x00-\x1f\x7f\s]+/gu," ").trim().slice(0,n);
const id=(...bits)=>createHash("sha256").update(JSON.stringify(bits)).digest("hex").slice(0,24);
const ownsScope=(x,worldId)=>x?.worldId===worldId;
function ledger(world,worldId){
 const raw=world?.[field];
 if(raw==null)return [];
 if(!ownsScope(raw,worldId)||!Array.isArray(raw.items)||raw.items.length>MAX||
   raw.items.some(r=>!/^[a-f0-9]{24}$/u.test(r?.id)||!stamp(r.eventAt)||!stamp(r.noticedAt)||!allowed.has(r.mood)||
    typeof r.fact!=="string"||r.fact!==compact(r.fact,170)||
    r.sharedAt!=null&&(!stamp(r.sharedAt)||!["call","home"].includes(r.channel))))return null;
 return raw.items;
}
const readiness=({world,worldId,cityMs})=>!bankCaseSofiaSeparation(world,worldId,cityMs)&&stamp(cityMs)&&Boolean(readCityClock(world?.city_clock))&&
 !readCityClock(world.city_clock).paused&&world.city_clock?.manualPause!==true&&!cityClockPending(world)&&!world.pending_incoming_call&&
 !world.per_character?.[citySofiaId]?.living_world_vacation_id;
export function isSofiaBankRefusal(value,{direct=false}={}){
 const q=String(value??"").trim();
 if(!q||q.length>500||q.includes("?")||/^[«"“„]/u.test(q))return false;
 if(direct&&/^(?:нет|не сейчас|не буду|не хочу|давай позже|без комментариев)[.!…\s]*$/iu.test(q))return true;
 return /(?:^|[\s,.!;])(?:не (?:буду|хочу|стану) (?:давать интервью|отвечать|делать заявление|выступать|говорить (?:публично|с прессой)|комментировать)|лучше (?:пока )?промолчу|пока (?:ничего )?не (?:публикуй|отвечаю)|оставлю это без комментариев)(?=$|[\s,.!;])/iu.test(q);
}
export function didSofiaBankAsk(value){return Object.values(sofiaBankFirstAsk).includes(String(value??"").trim());}
export function recordSofiaBankRefusal({world,worldId,cityMs,sourceId,channel}){
 const response=readBankPublicResponse({world,worldId,cityMs});
 const prior=ledger(world,worldId),s=world?.[municipalBankField];
 const asked=prior?.find(r=>r.id===id(worldId,"bank-silence:"+response?.silenceAt));
 if(!response?.silent||response.statement||!asked||asked.noticedAt>cityMs||Object.hasOwn(s,"wifeSilenceRefusal")||
    !["home","call"].includes(channel)||typeof sourceId!=="string"||!sourceId||sourceId.length>128)return world;
 return {...world,[municipalBankField]:{...s,wifeSilenceRefusal:{at:cityMs,source:id(worldId,channel,sourceId),channel}}};
}
function candidates({world,worldId,roster,cityMs}){
 const result=[],municipal=world[municipalBankField];
 const scope={world,worldId,cityMs};
 const add=(key,eventAt,priority,mood,fact,warm,reserved)=>{
  if(stamp(eventAt)&&eventAt<=cityMs&&cityMs-eventAt<=3*24*H)
   result.push({id:id(worldId,key),eventAt,priority,mood,fact:compact(fact,170),warm,reserved});
 };
 for(const p of readProjectFunding(scope)){
  if(p.category!=="civic"||p.status!=="funded"||!(p.maxContribution>0)||!["complete","delayed"].includes(p.outcome))continue;
  const title=compact(p.title,85);
  if(p.outcome==="complete")add("funding:"+p.id+":complete",p.outcomeAt,3,"proud","Завершён городской проект при поддержке Макса: "+title+".",
   "В новостях пишут, что проект «"+title+"» довели до конца. Ты ведь помог его запустить. Вот этому я правда рада.",
   "Я прочитала, что проект «"+title+"» закончили. Знаю, что ты в него вложился. Это хорошая новость.");
  else add("funding:"+p.id+":delayed",p.outcomeAt,2,"disappointed","Городской проект, которому Макс помог, отложен: "+title+".",
   "Проект «"+title+"» отложили, хотя ты уже помог с деньгами. Обидно, что так вышло. Тебе объяснили, чего не хватило?",
   "Вижу, что проект «"+title+"» отложили. Ты уже сделал свою часть. Известно, что их остановило?");
 }
 if(ownsScope(municipal,worldId)){
  const budget=readMunicipalBankBudget(scope),r=municipal.result;
  if(budget?.result&&typeof r?.winnerName==="string"){
   const name=compact(r.winnerName,60);
   if(r.incumbentRetained)add("election:"+r.at,r.at,5,"thoughtful",name+" сохранил пост мэра по итогам голосования.",
    "Ветров остался мэром. Я рада за него, но после всех этих разговоров про банк мне важнее другое: тебе теперь стало спокойнее?",
    "Ветров выиграл. Не знаю, снимет ли это вопросы о банке. Ты как воспринял результат?");
   else add("election:"+r.at,r.at,5,"worried",name+" стал мэром. Ветров проиграл выборы.",
    "Посмотрела итоги. Ветров проиграл. Мне жаль его, и я волнуюсь за тебя: уж слишком много в этой кампании говорили про тебя. Ты как?",
    "Ветров проиграл. Знаю, что он твой друг, и не хочу говорить за тебя. Как ты это воспринял?");
  }
  if(budget?.administration?.stage==="failed")add("administration:"+r.at,municipal.administration.reportAt,4,"disappointed","Часть программы новой мэрии не выполнена: проекты остались без бюджета.",
   "Видела отчёт по новой мэрии. Проекты так и стоят. Мне жалко людей, которые их ждали. Надеюсь, тебя не пытаются снова сделать крайним.",
   "В новом отчёте пишут, что проекты отложены. У жителей были основания на них рассчитывать. Что ты об этом думаешь?");
  const response=readBankPublicResponse(scope);
  if(response?.silent&&!response.statement)add("bank-silence:"+response.silenceAt,response.silenceAt,5,"worried",
   "Штаб Гранова использует отсутствие публичного ответа Макса, чтобы усилить слухи о банке.",
   sofiaBankFirstAsk.warm,sofiaBankFirstAsk.reserved);
  const refusal=municipal.wifeSilenceRefusal;
  if(response?.silent&&!response.statement&&stamp(refusal?.at)&&
    refusal.at>=response.silenceAt&&/^[a-f0-9]{24}$/u.test(refusal.source)&&
    cityMs>=refusal.at+24*H&&cityMs<=response.silenceAt+7*24*H)
   add("bank-silence-retry:"+response.silenceAt,refusal.at+24*H,6,"worried",
    "Макс отказался от публичного ответа; нападки Гранова продолжаются. София может один раз попросить его передумать.",
    "Макс, помню, ты отказался, и я не стала спорить. Но они продолжают очернять твоё имя. Мне очень больно на это смотреть. Пожалуйста, подумай ещё раз: не об интервью, а о коротком заявлении. Если скажешь нет, я больше не буду настаивать.",
    "Ты уже сказал, что не хочешь отвечать. Я это уважаю. Но нападки не стихли, и мне за тебя тревожно. Подумай ещё раз о коротком заявлении. Если не захочешь, больше не подниму это первой.");
  const banking=readMunicipalBankNews(scope);
  const smear=banking.find(x=>x.key==="granov-business-visit-rumor");
  // Sofia reads the column, not the player's conversation or the hidden canon.
  if(smear)add(smear.key,smear.at,4,"worried","В колонке выдвинули неподтверждённое обвинение после визита Ренцова.",
   "Макс, прочитала про человека, который приходил к тебе. В статье уже ведут себя так, будто всё подписано. Я переживаю. Если хочешь, расскажи, как было на самом деле.",
   "Видела колонку о визите Ренцова. Сам факт встречи не подтверждает сделку. Но меня тревожит, как об этом теперь говорят.");
  const titleBuy=banking.find(x=>x.key==="municipal-bank-sale"),
    invested=banking.find(x=>x.key==="municipal-bank-recapitalized"),
    recovered=banking.find(x=>x.key==="municipal-bank-restored");
  if(titleBuy)add(titleBuy.key,titleBuy.at,4,"thoughtful","Макс купил городской банк; восстановление ещё впереди.",
   "Увидела новость о покупке. Помню, мы говорили, что это ещё не конец истории. Как тебе сейчас, когда решение уже принято?",
   "В новостях подтвердили покупку банка. До восстановления ещё далеко. Ты доволен, что всё-таки пошёл на это?");
  if(invested)add(invested.key,invested.at,4,"thoughtful","Макс отдельно вложил капитал в восстановление банка.",
   "Прочитала, что ты уже вложил деньги в восстановление. Надеюсь, у людей станет меньше тревоги за сбережения. Тебе самому теперь спокойнее?",
   "Подтвердили, что деньги пошли в капитал. Здорово, что это не осталось обещанием. Ты уже знаешь, как будут проверять результат?");
  if(recovered)add(recovered.key,recovered.at,5,"proud","Городской банк вернулся к обычной работе после вложения Макса.",
   "Банк снова работает как обычно. Помню, сколько ты думал, прежде чем решиться. Я рада за тебя. И за людей, которые хранили там деньги.",
   "Увидела, что банк восстановился. Это хорошая новость. Надеюсь, ты тоже можешь наконец немного выдохнуть.");
  const interview=readCityInterviewNews({...scope,roster}).find(p=>p.title==="Интервью с Андреем Ветровым: зачем город продаёт банк");
  if(interview)add(interview.key,interview.at,4,"thoughtful","Вышло интервью Дарьи с Ветровым о продаже банка и его дружбе с Максом.",
   "Я прочитала интервью Ветрова. Дарья прямо спросила про вашу дружбу. Мне понравилось, что она не стала говорить за тебя. Тебя задело, что это снова вынесли на публику?",
   "Прочитала интервью Ветрова про банк. Дарья прямо спросила о вашей дружбе. Что ты сам думаешь о его ответе?");
 }
 return result;
}
function nextEvent(args){
 if(!readiness(args))return null;
 const {world,worldId,cityMs}=args;
 const previous=ledger(world,worldId);
 if(!previous||previous.some(r=>r.noticedAt<=cityMs&&cityMs-r.noticedAt<8*H))return null;
 return candidates(args).filter(e=>!previous.some(r=>r.id===e.id)).sort((a,b)=>b.priority-a.priority||b.eventAt-a.eventAt||a.id.localeCompare(b.id))[0]??null;
}
export const sofiaSpouseReactionDue=args=>Boolean(args?.world&&args.worldId&&nextEvent(args));
export function advanceSofiaSpouseReaction(args){
 const {world,worldId,cityMs,roster,relationship}=args;
 if(!roster?.some(c=>c.id===citySofiaId&&Number(c.age)>=18&&Number(c.age)<=120))return world;
 const e=nextEvent(args);
 if(!e)return world;
 const tense=Number(relationship?.tension)>=50||(relationship?.trust!=null&&Number(relationship.trust)<35);
 const next=enqueueSofiaPhoneUpdate({world,worldId,key:"spouse:"+e.id,cityMs,text:tense?e.reserved:e.warm,ttl:32*H});
 if(next===world)return world;
 const row={id:e.id,eventAt:e.eventAt,noticedAt:cityMs,mood:e.mood,fact:e.fact,sharedAt:null};
 return {...next,[field]:{worldId,items:[...ledger(world,worldId),row].slice(-MAX)}};
}
export function formatSofiaSpouseReactionMemory({world,worldId,actorId,cityMs}){
 if(actorId!==citySofiaId||!stamp(cityMs))return "";
 const rows=(ledger(world,worldId)||[]).filter(r=>r.noticedAt<=cityMs).slice(-4);
 if(!rows.length)return "";
 const voice={proud:"я радовалась за Макса",worried:"я переживала за Макса",thoughtful:"мне хотелось услышать, что думает Макс",disappointed:"мне было жаль, что всё так вышло"};
 return "Личная память Софии, только для её реплик. Я могу начать разговор сама, если это естественно; не угадываю чувства Макса и не повторяю то, что уже обсудили.\n"+
  rows.map(r=>"- "+r.fact+" Моя реакция: "+voice[r.mood]+". "+(r.sharedAt!=null&&r.sharedAt<=cityMs?
    (r.channel==="home"?"Я уже подняла это дома.":"Я уже подняла это в звонке."):"Я ещё не поднимала эту тему с Максом.")).join("\n");
}
