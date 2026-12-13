import {askedCityMoneyChoice,replyToCityMoneyQuestion,readCityMoneyRequests} from "./living-world/city-chat-money.js";
import {isKira,kiraId,kiraTextReply} from "./city-executive-assistant.js";
import {citySofiaId} from "./city-sofia-wardrobe.js";
import {advanceSecurityAssignment,isSecurityMessage,resolveSecurityChat} from "./living-world/security-assignment.js";
import {appendProjectFundingMessages,projectCreditText,readProjectFunding} from "./living-world/project-funding.js";
import {applyCommercePhoneAction} from "./living-world/commerce-phone.js";
import {cityClockPending,readCityClock} from "./city-clock.js";
import {appendCityText,isLatestCityText,isLatestCityTextRef,matchesCityTextReplyTarget,readRecentCityTextQuote} from "./city-text-inbox.js";
import {getCityLocation} from "./city-navigation.js";
import {changeCityPlayerInvitation,projectCityPlayerInvitations} from "./city-player-invitations.js";
import {changeCityFavor,parseCityFavorAction,readCityFavors} from "./living-world/resident-favors.js";

const normalize=s=>String(s||"").toLocaleLowerCase("ru-RU").replace(/ё/g,"е");
const timestamp=at=>new Date(at).toISOString().slice(5,16).replace("T"," в ");
const destination=t=>{
 const matches=[
  ["cafe",/(?:^|\s)кафе(?=\P{L}|$)/u],["restaurant",/ресторан/u],
  ["park",/(?:^|\s)парк(?:е|а|у|ом)?(?=\P{L}|$)/u],["waterfront",/набережн/u],
  ["mall",/торгов[а-я]+ центр|(?:^|\s)тц(?:\P{L}|$)/u],
  ["gym",/спортзал|(?:^|\s)в зал(?:е)?(?=\P{L}|$)/u],["nightclub",/ночн[а-я]+ клуб/u],
 ];
 const found=matches.filter(([,p])=>p.test(t)).map(([id])=>id);
 // "после тренировки в зале" is a timing constraint, not a second venue.
 const withoutTraining=found.length>1&&/после.*(?:трениров|зал)/u.test(t)?found.filter(x=>x!=="gym"):found;
 return withoutTraining.length===1?withoutTraining[0]:null;
};
function mention(text,roster,actor){
 const words=new Set(normalize(text).match(/[\p{L}]+/gu)||[]);
 const known=roster.filter(p=>p.id!==actor&&/^\d{1,3}$/u.test(String(p.age))&&p.age>=18&&p.name).filter(p=>{
  const n=normalize(p.name).split(/\s/u)[0];
  const stem=n.replace(/[аяйь]$/u,"");
  return [n,stem+"а",stem+"у",stem+"е",stem+"ы",stem+"и",stem+"ю",stem+"я",stem+"ем",stem+"ом",stem+"ой",stem+"ей",stem+"ою",stem+"ье"].some(v=>words.has(v))||
   ({роман:["роме","рому"],павел:["павлу","павла"],илья:["илью","илье"],петр:["петру","петра"]}[n]||[]).some(v=>words.has(v));
 });
 return known.length===1?known[0]:null;
}

export function projectInvitationMessages({world,worldId,roster,cityMs,realMs,financeEnabled=false}){
 let next=advanceSecurityAssignment({world,worldId,roster,cityMs,realMs});
 if(isKira(roster))next=appendCityText({world:next,worldId,roster,senderId:kiraId,recipientId:"max",
   eventKey:"kira-introduction:v1",introduction:true,cityMs,text:"Макс, это Кира. Напиши, если нужно сверить наши рабочие встречи или просьбы по проектам."});
 for(const offer of projectCityPlayerInvitations(world,roster,cityMs).filter(r=>r.direction==="to_max"&&r.status==="pending")){
  const record=world.city_player_invitations.items.find(r=>r.id===offer.id);
  if(!record)continue;
  next=appendCityText({world:next,worldId,roster,senderId:offer.characterId,recipientId:"max",
   eventKey:"appointment:"+offer.id,cityMs:record.createdAt,projection:true,
   text:"Макс, увидимся? Место: "+offer.locationName+". "+timestamp(offer.startsAt)+" по времени города. Получится?"});
 }
 return financeEnabled?appendProjectFundingMessages({world:next,worldId,roster,cityMs}):next;
}

const yes=/^(?:да|помогу|поддержу|согласен|согласна|с удовольствием|давай|буду|смогу|подходит|я приду|конечно)(?:[\s!.,]+(?:давай|согласен|согласна|я приду|подходит|буду))?[\s!.]*$/u;
const no=/^(?:нет|не смогу|не получится|не буду|не приду|отказываюсь|нет[, ]+спасибо|давай в другой раз)[\s!.]*$/u;
const cancel=/^(?:отмени|отменяю|давай отменим) (?:просьбу|поручение|встречу|приглашение)[\s!.]*$/u;
const approvePair=/^(?:(?:да|согласен|согласна)[\s,.:!-]+)?(?:(?:одобряю|одобрить|одобри|подтверждаю|подтвердить|финансирую|оплачу|оплати|согласен на|согласна на)\s+(?:обе|две)(?:\s+заявки)?|обе(?:\s+заявки)?\s+(?:одобряю|одобрить|подтверждаю|финансирую|оплачу|оплати)|да[ ,]+обе(?:\s+заявки)?)[\s!.]*$/u;
const civicDetails=/^(?:нужны (?:детали|подробности)|(?:дай|пришли) (?:детали|подробности|смету)|расскажи подробнее|почему срочно)[\s!?.]*$/u;
const partialAmount=/^(?:выдели|выделю|частично)\s+([1-9]\d{0,8}|[1-9]\d{0,2}(?:[ \u00a0\u202f]\d{3}){1,2})(?:\s+(?:игровых\s+)?кредитов)?[.!\s]*$/u;
// Use the same intent for routing and execution, including the example we
// give when the date was supplied without a time.
const meetingRequest=/(?:^|\P{L})(?:давай\s+(?:встретимся|увидимся|сходим|поужинаем)|пойдем|(?:пригласи|позови)\s+меня)(?=\P{L}|$)/u;
const shortMeetingRequest=/^давай\s+(?:в|на)\s+(?:кафе|ресторан|парк|набережную|тц|торговый центр|ночной клуб)(?:\s+(?:завтра|сегодня))?(?:\s+в\s+\d[\d:.]*)?[\s!?.]*$/u;
const asksToMeet=t=>meetingRequest.test(t)||shortMeetingRequest.test(t);
const negation=/(?:^|\P{L})(?:не|нет|отмена|передумал[аи]?)(?=\P{L}|$)/u;

export function isCityActionMessage(message){
 const t=normalize(message);
 return approvePair.test(t)||partialAmount.test(t)||isSecurityMessage(t)||yes.test(t)||no.test(t)||cancel.test(t)||asksToMeet(t)||/пригласи|позови|передай|как обстановка|как там в|как продвигается/u.test(t);
}

export function resolveCityTextAction({world,worldId,roster,cityMs,realMs,payload,relations=[],canAct=true,financeEnabled=false,requireReplyTarget=false}){
 const actor=payload.recipient,t=normalize(payload.message),partial=partialAmount.exec(t);
 if(financeEnabled&&isKira(roster,actor)){
  const pending=readProjectFunding({world,worldId,cityMs}).filter(r=>r.institutionId&&r.requesterId===actor&&r.status==="pending");
  if(approvePair.test(t)){
   const fail=text=>({world,text:text+" Ничего не списано."});
   const quote=readRecentCityTextQuote({world,worldId,actor,cityMs});
   const [,first,second]=(quote??"").split(":");
   const grants=[first,second].map(id=>pending.find(r=>r.id===id));
   if(!first||first===second||grants.some(r=>!r)||requireReplyTarget&&!matchesCityTextReplyTarget({world,worldId,actor,replyTo:payload.replyTo}))
    return fail("Нужен актуальный список именно из двух заявок. Напиши «какие заявки».");
   if(!canAct||cityClockPending(world)||readCityClock(world.city_clock)?.paused)
    return fail("Сейчас не могу провести обе операции.");
   let next=world;
   // Both actions use the existing banking validators. The caller persists only
   // the returned snapshot, so a failed second debit discards the first as well.
   for(const [index,grant] of grants.entries()){
    const result=applyCommercePhoneAction({world:next,worldId,characters:roster,cityMs,realMs:realMs-1+index,request:{action:"fund_project",
      revision:next.living_world_phone_revision??0,payload:{requestId:grant.id,decision:"fund"}}});
    if(!result.ok)return fail("Не удалось оплатить обе заявки.");
    next=result.world;
   }
   return {world:next,text:"Оплатила обе заявки: "+grants.map(r=>r.institution+" — "+projectCreditText(r.amount)).join("; ")+
     ". Всего списано "+projectCreditText(grants.reduce((sum,r)=>sum+r.amount,0))+" игровых кредитов."};
  }
  const exactName=t.trim().replace(/[.!?]+$/u,"");
  const named=pending.filter(r=>normalize(r.institution)===exactName||normalize(r.title)===exactName);
  if(named.length===1){
   const r=named[0];
   return {world,replyRef:"project:"+r.id,text:r.purpose+" Нужно "+projectCreditText(r.amount)+
     " игровых кредитов. Срочность: "+r.urgency+". Ответь «да», «нет» или «выдели [сумма]»."};
  }
 }
 if(financeEnabled&&isKira(roster,actor)&&(partial||civicDetails.test(t)||yes.test(t)||no.test(t))){
  const pending=readProjectFunding({world,worldId,cityMs}).filter(r=>r.institutionId&&r.requesterId===actor&&r.status==="pending");
  const current=pending.find(r=>isLatestCityTextRef({world,worldId,senderId:actor,recipientId:"max",ref:"project:"+r.id})||
    isLatestCityText({world,worldId,senderId:actor,recipientId:"max",eventKey:"project:"+r.id}));
  const linked=!requireReplyTarget||matchesCityTextReplyTarget({world,worldId,actor,replyTo:payload.replyTo});
  if(civicDetails.test(t)){
   const r=(linked?current:null)??pending.at(-1);
   if(!r)return {world,text:"Не вижу, какую именно заявку ты имеешь в виду. Ответь на сообщение нужного учреждения."};
   return {world,replyRef:"project:"+r.id,text:r.institution+": "+r.purpose+" Нужно "+projectCreditText(r.amount)+" игровых кредитов. " +
    "Текущий бюджет учреждения: "+projectCreditText(r.institutionBudget)+". Срочность: "+r.urgency+". "+r.impactIfDelayed+
    " При частичной оплате или отказе учреждение будет искать другие источники. Ответь «да», «нет» или «выдели [сумма]»."};
  }
  if(pending.length&&(!current||!linked))return {world,text:"Нужна актуальная заявка. Напиши «нужны детали» или спроси «какие заявки». Ничего не списано."};
  if(current){
   if(!canAct||cityClockPending(world)||readCityClock(world.city_clock)?.paused)
    return {world,text:"Сейчас не могу провести операцию. Деньги не списаны.",replyRef:"project:"+current.id};
   const amount=partial?Number(partial[1].replace(/\s/gu,"")):undefined;
   if(partial&&amount>=current.amount)return {world,replyRef:"project:"+current.id,text:"Для полной суммы напиши «да». Частичный взнос должен быть меньше запрошенной суммы."};
   const decision=partial?"partial":yes.test(t)?"fund":"decline";
   const result=applyCommercePhoneAction({world,worldId,characters:roster,cityMs,realMs,request:{action:"fund_project",
     revision:world.living_world_phone_revision??0,payload:{requestId:current.id,decision,...(partial?{amount}:{})}}});
   if(!result.ok)return {world,replyRef:"project:"+current.id,text:"Заявку пока нельзя провести. Ничего не списано."};
   const hint=decision==="decline"?"Отказ записала. "+current.institution+" будет искать другое финансирование. Ничего не списано.":
    "Подтверждён взнос "+projectCreditText(amount??current.amount)+" игровых кредитов. "+(partial?"На остаток учреждение ищет софинансирование.":"Бюджет работ собран. Открытие отмечу отдельно, когда проект завершится.");
   return {world:result.world,text:hint};
  }
 }
 const ownAssistant=kiraTextReply({world,worldId,roster,cityMs,payload,financeEnabled});
 if(ownAssistant)return ownAssistant;
 // A short confirmation is valid only for the prompt the player actually saw.
 if(requireReplyTarget&&(yes.test(t)||no.test(t))&&
    !matchesCityTextReplyTarget({world,worldId,actor,replyTo:payload.replyTo}))return null;
 const choice=financeEnabled&&askedCityMoneyChoice(t);
 if(choice&&!cityClockPending(world)){
  const reply=replyToCityMoneyQuestion({world,worldId,roster,cityMs,actorId:actor,kind:choice,nonce:payload.nonce});
  if(reply)return reply;
 }
 const currentMoney=financeEnabled&&readCityMoneyRequests({world,worldId,roster,cityMs}).find(r=>r.status==="pending"&&r.recipientId===actor&&
   isLatestCityTextRef({world,worldId,senderId:actor,recipientId:"max",ref:"money:"+r.id}));
 if(currentMoney&&(yes.test(t)||no.test(t)))return {world,text:yes.test(t)?
  "Сумма и кнопка подтверждения уже в этой переписке. Пока деньги не списаны.":"Хорошо. Можешь закрыть просьбу кнопкой «Отказать».",replyRef:"money:"+currentMoney.id};
 canAct=canAct&&!cityClockPending(world)&&!readCityClock(world.city_clock)?.paused;
 const security=resolveSecurityChat({world,worldId,roster,cityMs,realMs,payload,canAct,financeEnabled});
 if(security)return security;
 const all=projectCityPlayerInvitations(world,roster,cityMs).filter(r=>r.characterId===actor);
 const pending=all.find(r=>r.direction==="to_max"&&r.status==="pending");
 const appointmentRef=pending&&"appointment:"+pending.id.replaceAll("-","").toLowerCase();
 const latestOffer=pending&&(isLatestCityText({world,worldId,senderId:actor,recipientId:"max",eventKey:"appointment:"+pending.id})||
   isLatestCityTextRef({world,worldId,senderId:actor,recipientId:"max",ref:appointmentRef}));
 const reminder=()=>({world,replyRef:appointmentRef,text:"Зову тебя встретиться. Место: "+
   getCityLocation(pending.locationId).name+". "+timestamp(pending.startsAt)+" по игровым часам. Получится?"});
 if(latestOffer&&/^(?:а )?(?:во сколько|куда(?: ты)? зовешь|(?:где|когда|во сколько) встретимся)[\s?!.,]*$/u.test(t))return reminder();
 if(/^(?:(?:привет|слушай)[, ]+)?(?:что ты хочешь|что (?:ты )?хотел(?:а)?|чего ты хочешь|зачем ты написал(?:а)?)[\s?!.,]*$/u.test(t)){
  if(latestOffer)return reminder();
  const request=financeEnabled&&readProjectFunding({world,worldId,cityMs}).find(r=>r.requesterId===actor&&r.status==="pending");
  if(request)return {world,replyRef:"project:"+request.id,
   text:"Хочу попросить тебя о "+projectCreditText(request.amount)+" игровых кредитах на проект «"+request.title+"». "+request.purpose};
  if(pending)return reminder();
  return null;
 }

 const project=financeEnabled&&readProjectFunding({world,worldId,cityMs}).find(r=>r.requesterId===actor&&r.status==="pending"&&(
  isLatestCityText({world,worldId,senderId:actor,recipientId:"max",eventKey:"project:"+r.id})||
  isLatestCityTextRef({world,worldId,senderId:actor,recipientId:"max",ref:"project:"+r.id})));
 if(project&&(yes.test(t)||no.test(t))){
  if(!canAct)return {world,text:"Сейчас не могу провести операцию. Деньги не списаны."};
  const approve=yes.test(t);
  const r=applyCommercePhoneAction({world,worldId,characters:roster,cityMs,realMs,request:{action:"fund_project",
    revision:world.living_world_phone_revision??0,payload:{requestId:project.id,decision:approve?"fund":"decline"}}});
  if(!r.ok)return {world,text:r.reason==="insufficient_funds"?"На счёте не хватает игровых кредитов. Ничего не списано.":"Заявку сейчас нельзя подтвердить. Деньги не списаны."};
  return {world:r.world,text:approve?"Спасибо, Макс. На проект выделено "+projectCreditText(project.amount)+" игровых кредитов. Об итогах напишу отдельно.":"Хорошо, заявку закрываю. Деньги не списаны."};
 }

 const apply=(action,preferredStartsAt=null)=>{
  if(!canAct)return {world,text:"Сейчас не могу подтвердить встречу. Попробуем чуть позже?"};
  const r=changeCityPlayerInvitation({action,world,roster,cityMs,relations,preferredStartsAt});
  if(!r.ok)return {world,text:actor===citySofiaId&&r.message==="Обстоятельства изменились, это время уже недоступно."
    ?"В это время уже не получится, Макс. Давай выберем другое?":r.message};
  let text=r.message;
  if(r.item.status==="accepted")text="Договорились. Место: "+getCityLocation(r.item.locationId).name+". "+timestamp(r.item.startsAt)+" по времени города.";
  if(r.item.status==="declined")text=action.action==="decline"?"Хорошо, тогда в другой раз.":r.message;
  if(r.item.status==="cancelled")text="Хорошо, встречу отменяем.";
  return {world:{...world,city_player_invitations:r.ledger},text};
 };
 if((yes.test(t)||no.test(t))&&latestOffer)
  return apply({action:yes.test(t)?"accept":"decline",id:pending.id});
 if(cancel.test(t)){
  if(/просьбу|поручение/u.test(t)){
   const current=readCityFavors({world,worldId,roster,cityMs}).items.find(r=>r.actorId===actor&&r.canCancel);
   if(!current)return {world,text:"У меня нет открытой просьбы, которую можно отменить."};
   const r=changeCityFavor({world,worldId,roster,cityMs,input:{action:"cancel",id:current.id}});
   return {world:r.world,text:r.ok?"Хорошо, не буду этим заниматься.":r.message};
  }
  const accepted=all.filter(r=>r.status==="accepted");
  if(accepted.length===1)return apply({action:"cancel",id:accepted[0].id});
  return {world,text:"Уточни, какую встречу ты хочешь отменить."};
 }
 const place=destination(t);
 if(negation.test(t)&&(asksToMeet(t)||/пригласи|позови/u.test(t)))return {world,text:"Хорошо, новую встречу не назначаю."};
 const submit=(kind,extra={})=>{
  if(!canAct)return {world,text:"Сейчас не могу взять просьбу. Напиши чуть позже."};
  const input=parseCityFavorAction({action:"submit",nonce:payload.nonce,actorId:actor,kind,...extra});
  if(!input)return {world,text:"Уточни просьбу, пожалуйста."};
  const r=changeCityFavor({world,worldId,roster,cityMs,input});
  return {world:r.world,text:r.ok?"Вижу просьбу. Напишу здесь, когда решу.":r.message};
 };
 if(/(?:пригласи|позови)(?:\P{L}|$)/u.test(t)&&!/(?:пригласи|позови)\s+меня/u.test(t)){
  const guest=mention(t,roster,actor);
  if(!guest||!place||!["cafe","restaurant","park","waterfront","gym"].includes(place))return {world,text:"Кого и куда позвать?"};
  return submit(/свидани/u.test(t)?"date":"invite",{guestId:guest.id,place,afterTraining:/после.*(?:трениров|зал)/u.test(t)});
 }
 if(/(?:^|\s)передай(?:\s|$)/u.test(t)){
  const split=payload.message.indexOf(":");
  const guest=split>=0?mention(payload.message.slice(0,split),roster,actor):null;
  if(!guest||!payload.message.slice(split+1).trim())return {world,text:"Кому и что передать? Напиши как «Передай Алине: …»."};
  return submit("relay",{guestId:guest.id,note:payload.message.slice(split+1).trim()});
 }
 if(/как (?:там в|обстановка)|узнай.*обстановк/u.test(t)&&["cafe","restaurant"].includes(place))return submit("venue",{place});
 if(/как продвигается|расскажи о своем плане/u.test(t))return submit("progress");
 if(asksToMeet(t)){
  if(!place||place==="gym")return {world,text:"Где хочешь встретиться? Например, в кафе, ресторане или парке."};
  // Never turn a malformed, partial or ambiguous time into an automatic slot.
  const when=/(?:^|\s)в\s+(\d{1,2})(?::([0-5]\d))?(?=\s|[.,!?](?:\s|$)|$)/u.exec(t);
  const rest=when?t.replace(when[0],""):t;
  if(/\d|послезавтра/u.test(rest)||when&&+when[1]>23||/сегодня/u.test(t)&&/завтра/u.test(t))
   return {world,text:"Уточни одно время на сегодня или завтра, например «в 18:30»."};
  if(!when&&/завтра|сегодня вечером/u.test(t))return {world,text:"Во сколько? Напиши, например, «Давай в кафе завтра в 10:30»."};
  let start=null;
  if(when){
   const day=Math.floor(cityMs/86400000)+(t.includes("завтра")?1:0);
   start=day*86400000+(+when[1]*60+(when[2]?+when[2]:0))*60000;
  }
  return apply({action:"invite",characterId:actor,locationId:place},start);
 }
 return null;
}
