import {citySofiaId} from "../city-sofia-wardrobe.js";
import {isStripClubArea} from "../city-navigation.js";
import {readInterviewCall,readInterviewCallDraft} from "./max-interview-phone.js";
import {createHash} from "node:crypto";
import {cityClockPending,readCityClock} from "../city-clock.js";
import {appendCityText,isLatestCityTextRef,matchesCityTextReplyTarget} from "../city-text-inbox.js";
import {readPublicProjectFundingNews} from "./project-funding.js";

const H=3600000,D=24*H;
const states=new Set(["offered","declined","question","review","published","quiet"]);
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const token=/^[a-z0-9:_-]{1,140}$/iu;
const time=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const idFor=(...parts)=>createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0,32);
const clean=s=>String(s??"").replace(/[\x00-\x1f\x7f]+/gu," ").replace(/\s+/gu," ").trim().slice(0,460);
const affirmative=/^(?:да|согласен|согласна|давай|с удовольствием|конечно|публикуй|можно публиковать|да[, ]+публикуй)[.!\s]*$/iu;
const negative=/^(?:нет|не согласен|не хочу|не буду|не сейчас|в другой раз|отказываюсь|нет[, ]+спасибо|давай (?:позже|в другой раз))[.!\s]*$/iu;
const stop=/^(?:не пиши мне об интервью|больше не (?:спрашивай|предлагай интервью)|интервью не нужно|не (?:публикуй|публиковать)|без публикации|отменяю интервью)[.!\s]*$/iu;
const reopen=/^(?:готов дать интервью|давай интервью|я согласен на интервью|согласен на интервью|можно вернуться к интервью)[.!\s]*$/iu;
const skip=/^(?:без комментариев|не хочу отвечать|пропущу вопрос|пропустить вопрос)[.!\s]*$/iu;
const roles=roster=>Array.isArray(roster)?roster.filter(p=>p?.citySchedule?.profile_key==="city-journalist"&&uuid.test(p.id)&&+p.age>=18&&+p.age<=120):[];
const owner=(roster)=>roles(roster).length===1?roles(roster)[0]:null;
const refFor=row=>"interview:"+idFor(row.id,row.attempts,row.status,row.pairs.length);
const field="living_world_max_interview";
function read(world,worldId){
 const raw=world?.[field];
 if(raw==null)return null;
 if(raw.worldId!==worldId||raw.version!==1||!uuid.test(raw.actorId)||!token.test(raw.sourceId)||!states.has(raw.status)||
    raw.id!==idFor(worldId,raw.actorId,raw.sourceId,raw.createdAt)||!time(raw.createdAt)||!time(raw.updatedAt)||raw.updatedAt<raw.createdAt||
    !Number.isInteger(raw.attempts)||raw.attempts<1||raw.attempts>3||!Array.isArray(raw.refusals)||raw.refusals.length>raw.attempts||
    raw.refusals.some(a=>!time(a)||a<raw.createdAt||a>raw.updatedAt)||!Array.isArray(raw.questions)||raw.questions.length>3||
    raw.questions.some(q=>!q||q!==clean(q)||!q.endsWith("?"))||!Array.isArray(raw.pairs)||raw.pairs.length>raw.questions.length||
    raw.pairs.some((p,i)=>p?.question!==raw.questions[i]||!p.answer||p.answer!==clean(p.answer))||
    (["review","published"].includes(raw.status)&&(!raw.pairs.length||raw.questions.length!==raw.pairs.length)))return false;
 return raw;
}
function venueTopic(world,worldId,cityMs){
 const lead=readPublicProjectFundingNews({world,worldId,cityMs})[0];
 return lead?{sourceId:lead.key,subject:lead.title.replace(/^Макс поддержал проект:\s*/u,""),leadAt:lead.at}:
  {sourceId:"city-investment-profile",subject:null,leadAt:null};
}
function write(world,row){return {...world,[field]:row}}
function archivePublished(prior,row){
 const archive=Array.isArray(prior.archive)?prior.archive:[];
 const {archive:ignored,...published}=prior;
 return {...row,archive:[...archive.filter(item=>item&&item.id!==published.id),published].slice(-50)};
}
const workHours=ms=>{const d=new Date(ms);return d.getUTCDay()>0&&d.getUTCDay()<6&&d.getUTCHours()>=10&&d.getUTCHours()<18};
function nextPublishedLead(world,worldId,row,cityMs){
 if(row?.status!=="published"||cityMs-row.updatedAt<7*D)return null;
 const lead=venueTopic(world,worldId,cityMs);
 return lead.sourceId!==row.sourceId&&lead.leadAt>row.updatedAt?lead:null;
}
function due(row,cityMs){
 return row===null||row&&((row.status==="declined"&&row.attempts<3&&cityMs-row.updatedAt>=D)||
   (row.status==="offered"&&row.attempts<3&&cityMs-row.updatedAt>=3*D));
}
export function maxInterviewDeskDue(world,worldId,cityMs){
 return workHours(cityMs)&&Boolean(due(read(world,worldId),cityMs)||nextPublishedLead(world,worldId,read(world,worldId),cityMs));
}
export function advanceMaxInterviewDesk({world,worldId,roster,cityMs,phone=false}={}){
 if(!worldId||!world||!time(cityMs)||!workHours(cityMs)||cityClockPending(world)||readCityClock(world.city_clock)?.paused||world.pending_incoming_call)return world;
 const actor=owner(roster),prior=read(world,worldId);
 const fresh=nextPublishedLead(world,worldId,prior,cityMs);
 if(!actor||prior===false||prior&&prior.actorId!==actor.id||(!due(prior,cityMs)&&!fresh)||
    world.per_character?.[actor.id]?.living_world_vacation_id)return world;
 let row=prior&&!fresh?{...prior,attempts:prior.attempts+1,status:"offered",updatedAt:cityMs}:
  {version:1,worldId,actorId:actor.id,...(fresh??venueTopic(world,worldId,cityMs)),createdAt:cityMs,updatedAt:cityMs,status:"offered",attempts:1,refusals:[],questions:[],pairs:[]};
 if(!prior||fresh)row.id=idFor(worldId,row.actorId,row.sourceId,row.createdAt);
 if(fresh)row=archivePublished(prior,row);
 if(phone)return write(world,{...row,channel:"phone"});
 const winter=new Date(cityMs).getUTCMonth()===11&&new Date(cityMs).getUTCDate()>=25;
 const topic=winter?"Хочу подвести итоги года: обсудить твою поддержку городских проектов, реальные результаты, планы на следующий год и публичную жизнь вашей семьи с Софией.":row.subject?"Хочу поговорить о проекте «"+row.subject+"» и о том, как жители смогут проверить результат.":"Хочу поговорить о том, как ты выбираешь городские проекты, которым готов помочь.";
 const text=prior&&!fresh?(prior.refusals.length?"Макс, вернусь к предложению об интервью. Если сейчас удобнее, можем письменно, прямо здесь.":"Макс, напомню про короткое интервью. Если сейчас не до него, ничего страшного."):
  "Макс, это Дарья Лебедева, городские новости. "+topic+" Согласен на короткое письменное интервью? Ответы опубликую только после твоего подтверждения.";
 const sent=appendCityText({world,worldId,roster,senderId:actor.id,recipientId:"max",eventKey:"desk-interview:"+row.id+":"+row.attempts,cityMs,text,actionRef:refFor(row)});
 return sent===world?world:write(sent,row);
}
function readerQuestion(world,worldId,row,cityMs,roster){
 const prior=Array.isArray(row.archive)?row.archive.at(-1):null;
 if(!prior||prior.status!=="published"||!read({[field]:prior},worldId))return null;
 const ledger=world.city_social_resident_comments;
 if(ledger?.version!==1||ledger.worldId!==worldId||!Array.isArray(ledger.items))return null;
 const postId=idFor(worldId,"news","interview:"+prior.id);
 const actors=new Set((roster??[]).map(p=>p.id));
 const comments=ledger.items.filter(c=>c?.mode==="news"&&c.postId===postId&&!c.replyTo&&actors.has(c.actorId)&&c.actorId!==row.actorId&&time(c.at)&&c.at>=prior.updatedAt&&c.at<=cityMs&&typeof c.text==="string"&&c.text.length<=160);
 if(comments.some(c=>/двор|район/iu.test(c.text)))return "После прошлого интервью жители интересовались небольшими городскими проектами. Как им предложить свой проект?";
 if(comments.some(c=>/срок|отч[её]т|документ|провер/iu.test(c.text)))return "После прошлого интервью читатели спрашивали о проверке обещаний. Где они смогут увидеть сроки и отчёт по новому проекту?";
 if(comments.some(c=>/работ|результат|продолжен/iu.test(c.text)))return "Читатели интересовались результатами после прошлого интервью. Когда стоит вернуться к новому проекту и проверить его на месте?";
 return null;
}
function questions(row,cityMs,followup){
 let opening=null;
 if(row.refusals.length>1)opening="Ты несколько раз отказывался от интервью. Почему так долго не соглашался и что изменилось сейчас?";
 else if(row.refusals.length===1)opening=cityMs-row.refusals[0]>=D?
    "Ты не сразу согласился на интервью. Почему тогда отказался и что изменилось сейчас?":
    "В прошлый раз ты отказался от интервью. Что тебя остановило и почему теперь готов поговорить?";
 const familyTopics=["Как публичная карьера Софии влияет на вашу семейную жизнь и твою деятельность в городе?","Как вы с Софией справляетесь с вниманием прессы к вашему браку?","Обсуждаете ли вы с Софией твою поддержку городских проектов и её собственные профессиональные планы?","Как ты относишься к обсуждениям личной жизни Софии и где проводишь границу между публичностью и частной жизнью?","Если в городе появятся слухи о романтических отношениях Софии с другими мужчинами, как ты будешь отличать факты от домыслов?","Если София работает танцовщицей в стриптиз-клубе, как ты отвечаешь тем, кто считает это противоречием твоему публичному образу?","Как ты относишься к публичным фотографиям, встречам и поездкам Софии с другими мужчинами?"];
 const familyQuestion=familyTopics[parseInt(idFor(row.id).slice(0,8),16)%familyTopics.length];
 const winter=new Date(cityMs).getUTCMonth()===11&&new Date(cityMs).getUTCDate()>=25;
 if(winter&&!opening)return ["Какие из профинансированных тобой проектов ты считаешь главными итогами года и почему?",familyQuestion,"Какие обязательства перед городом ты готов взять на следующий год?"];
 return [opening,row.subject?"По проекту «"+row.subject+"»: за какой результат ты готов отвечать публично?":
    "Когда к тебе приходят за деньгами на городской проект, что для тебя важнее: польза для жителей или уверенность, что работу доведут до конца?",
   followup??"По какому конкретному признаку жители смогут проверить, что помощь дала результат?",...(opening?[]:[familyQuestion])].filter(Boolean).slice(0,3);
}
const preview=pairs=>pairs.map(p=>"Дарья: "+p.question+"\nМакс: "+p.answer).join("\n\n");
const canonicalAnswer=(answer)=>/^ответ:\s*/iu.test(answer)?clean(answer.replace(/^ответ:\s*/iu,"")):clean(answer);
export function resolveMaxInterviewText({world,worldId,roster,cityMs,payload,requireReplyTarget=true}={}){
 const row=read(world,worldId);
 if(!row||!payload||!time(cityMs)||cityMs<row.updatedAt||payload.recipient!==row.actorId||owner(roster)?.id!==row.actorId||
  ["published","quiet"].includes(row.status))return null;
 const msg=String(payload.message??"").trim();
 const isLatest=isLatestCityTextRef({world,worldId,senderId:row.actorId,recipientId:"max",ref:refFor(row)})&&
   (!requireReplyTarget||matchesCityTextReplyTarget({world,worldId,actor:row.actorId,replyTo:payload.replyTo}));
 const outcome=(patch,text)=>{const next={...row,...patch,updatedAt:cityMs};return {world:write(world,next),text,replyRef:refFor(next)}};
 if(stop.test(msg))return outcome({status:"quiet"},"Поняла. Не публикую и больше не поднимаю это интервью.");
 if(["offered","declined"].includes(row.status)){
  if(row.channel==="phone"&&!reopen.test(msg))return null;
  if(isLatest&&row.status==="offered"&&negative.test(msg))return outcome({status:"declined",refusals:[...row.refusals,cityMs]},"Хорошо, не настаиваю сейчас. Вернусь к этой теме позже.");
  if(!(reopen.test(msg)||isLatest&&row.status==="offered"&&affirmative.test(msg)))return null;
  const prompts=questions(row,cityMs,readerQuestion(world,worldId,row,cityMs,roster));
  return outcome({status:"question",questions:prompts,pairs:[]},"Спасибо. Давай начнём. "+prompts[0]);
 }
 // A mirror or old prompt cannot confirm publication. Plain answers must
 // belong to the actual question; after an aside, «Ответ: …» resumes it.
 if(row.status==="review"){
  if(/^(?:покажи|пришли) черновик интервью[.!\s]*$/iu.test(msg))
   return {world,text:"Вот текст интервью. Публикуем? Ответь «да» или «нет».\n\n"+preview(row.pairs),replyRef:refFor(row)};
  if(!(isLatest&&(affirmative.test(msg)||negative.test(msg))))return null;
  return affirmative.test(msg)?outcome({status:"published"},"Спасибо. Публикую интервью в городских новостях.") :
    outcome({status:"quiet"},"Поняла, материал останется в переписке.");
 }
 if(row.status!=="question"||!isLatest&&!/^ответ:\s*\S/iu.test(msg)||
    !msg||/^(?:да|нет|привет|ок|хорошо)[.!\s]*$/iu.test(msg))return null;
 const answer=skip.test(msg)?"Без комментариев.":canonicalAnswer(msg);
 if(!answer)return null;
 if(answer.length>190||clean(msg.replace(/^ответ:\s*/iu,"")).length>190)
  return {world,text:"Можно до 190 знаков? Хочу опубликовать точную цитату, не обрезая ответ.",replyRef:refFor(row)};
 const pairs=[...row.pairs,{question:row.questions[row.pairs.length],answer}];
 if(pairs.length<row.questions.length){
  const prompts=[...row.questions];
  if(/софия|супруг|жен[аы]|стриптиз/iu.test(pairs.at(-1).question)){
   prompts[pairs.length]=/довер|поддерж|горж|свобод/iu.test(answer)
    ?"Ты говоришь о поддержке. Есть ли обстоятельства, при которых твоя позиция изменится?"
    :/Без комментариев|не знаю|не хочу/iu.test(answer)
    ?"Почему ты предпочитаешь не обсуждать эту тему публично?"
    :"Как сама София относится к твоей позиции и обсуждали ли вы это между собой?";
  }
  return outcome({pairs,questions:prompts},prompts[pairs.length]);
 }
 return outcome({pairs,status:"review"},"Вот текст интервью. Публикуем? Ответь «да» или «нет».\n\n"+preview(pairs));
}
export function selectMaxInterviewCall({world,worldId,roster,cityMs}={}){
 const row=read(world,worldId),actor=owner(roster),clock=readCityClock(world?.city_clock);
 if(!row||row.status!=="offered"||row.actorId!==actor?.id||!clock||clock.paused||cityClockPending(world)||
   world.pending_incoming_call||cityMs<row.updatedAt||!workHours(cityMs)||world.per_character?.[actor.id]?.living_world_vacation_id)return null;
 const hex=idFor(worldId,row.id,row.attempts,"editorial-call");
 const id=hex.slice(0,8)+"-"+hex.slice(8,12)+"-5"+hex.slice(13,16)+"-a"+hex.slice(17,20)+"-"+hex.slice(20);
 const winter=new Date(cityMs).getUTCMonth()===11&&new Date(cityMs).getUTCDate()>=25;
 const sofia=roster.find(person=>person.id===citySofiaId);
 const verifiedJob=Boolean(sofia&&isStripClubArea(sofia.citySchedule?.schedule_location)&&/танцовщиц/iu.test(sofia.profession??""));
 return {id,actor,context:"[city_desk:"+row.id+":"+(winter?1:0)+":"+(row.refusals.length?1:0)+":"+(verifiedJob?1:0)+"] Предложить интервью для городских новостей."};
}
export function finishMaxInterviewCall({world,worldId,roster,cityMs,actorId,context,transcript,status="completed"}={}){
 const row=read(world,worldId),marked=readInterviewCall(context);
 if(!row||!marked||row.id!==marked.interviewId||row.status!=="offered"||row.actorId!==actorId||
   owner(roster)?.id!==actorId||!time(cityMs)||cityMs<row.updatedAt)return world;
 if(status==="declined"&&!row.refusals.includes(cityMs)&&row.refusals.length<row.attempts)
  return write(world,{...row,channel:"phone",status:"declined",refusals:[...row.refusals,cityMs],updatedAt:cityMs});
 if(status!=="completed")return world;
 const draft=readInterviewCallDraft(context,transcript);
 if(!draft)return world;
 const next={...row,channel:"phone",status:"review",updatedAt:cityMs,questions:draft.pairs.map(p=>p.question),pairs:draft.pairs};
 const sent=appendCityText({world,worldId,roster,senderId:actorId,recipientId:"max",
   eventKey:"phone-interview-review:"+row.id,cityMs,actionRef:refFor(next),
   text:"Вот текст нашего телефонного интервью. Публикуем? Ответь «да» или «нет».\n\n"+preview(next.pairs)});
 return sent===world?world:write(sent,next);
}
export function readMaxInterviewNews({world,worldId,roster,cityMs}={}){
 const row=read(world,worldId),actor=owner(roster);
 if(!row||actor?.id!==row.actorId||!time(cityMs))return [];
 const archive=Array.isArray(row.archive)?row.archive.slice(-50):[];
 return [...archive,row].filter(item=>item&&item.status==="published"&&item.actorId===actor.id&&read({[field]:item},worldId)&&item.updatedAt<=cityMs)
  .sort((a,b)=>b.updatedAt-a.updatedAt).map(item=>({key:"interview:"+item.id,at:item.updatedAt,title:item.subject?"Интервью с Максом: "+item.subject:"Интервью с Максом: как он выбирает городские проекты",
  text:preview(item.pairs),discussionTopic:"interview-max",byline:actor.name,illustration:"darya-interview"}));
}
