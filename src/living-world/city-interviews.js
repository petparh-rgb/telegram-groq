import {municipalBankField,readMunicipalBankBudget} from "./municipal-bank-sale.js";
// Interview actions are part of the simulator's commit, never inferred
// from acceptance, plans or a model writing that two people met.
import {bankStoryVisibility} from "./bank-story-rollout.js";
import {readCityClock,cityClockPending} from "../city-clock.js";
import {groupPlanId} from "../city-group-plans.js";
import {projectWorldLocation} from "../city-world-location.js";
import {readCityVenueIncidentNews} from "../city-venue-life.js";
import {readPublicProjectFundingNews} from "./project-funding.js";
import {advancePublicInvitations} from "./public-invitations-bridge.js";
import {readConfirmedPlanPresence} from "./live-activity.js";

const M=60_000,H=60*M,D=24*H,MAX=24;
const phases=new Set(["invited","asked","completed","missed","rescheduled"]);
const key=v=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,80}$/u.test(v)&&!["__proto__","constructor","prototype","max","__player__"].includes(v);
const eventKey=v=>typeof v==="string"&&/^[a-zA-Z0-9_:-]{1,100}$/u.test(v);
const planKey=v=>typeof v==="string"&&/^[a-f0-9]{32}$/u.test(v);
const stamp=n=>Number.isSafeInteger(n)&&n>=0&&n<=8_640_000_000_000_000;
const date=s=>typeof s==="string"?Date.parse(s):NaN;
const iso=n=>new Date(n).toISOString();
const profileOf=p=>p?.citySchedule?.profile_key;
const name=p=>typeof p?.name==="string"?p.name.replace(/\s+/gu," ").trim().slice(0,55):"";
const adults=p=>key(p?.id)&&/^\d{1,3}$/u.test(String(p.age??"").trim())&&Number(p.age)>=18&&Number(p.age)<=120&&name(p)&&name(p).toLocaleLowerCase("ru-RU")!=="макс";
function role(characters,profile){
 const candidates=characters.filter(p=>profileOf(p)===profile&&adults(p));
 return candidates.length===1?candidates[0]:null;
}

const vetrovId="e45b1892-d41c-4fdd-a206-220d289ea1ab";
const bankSaleTopic="vetrov_bank_sale";
const topics=Object.freeze({
 [bankSaleTopic]:{
  role:"vetrov",title:"Интервью с Андреем Ветровым: зачем город продаёт банк",topic:"interview-bank",illustration:"darya-interview",
  ask:"Город спас банк из бюджета и получил дефицит. Почему жители должны поверить, что продажа была лучшим решением для сорока тысяч клиентов?",
  answer:"Мы выделили 30 миллионов кредитов, чтобы банк не обанкротился. После этого городу не хватает 27 миллионов на запланированные расходы. Цена продажи идёт городу; для восстановления банку отдельно нужен капитал нового владельца. Смена владельца не меняет остатки на счетах.",
  followUp:"Вы давно дружите с Максимом. Гранов обвиняет вас в том, что вы намеренно довели банк до кризиса ради личного вознаграждения. Какие документы позволят жителям это проверить?",
  followAnswer:"Я отрицаю, что довёл банк до кризиса или получал за продажу вознаграждение. Смотрите отчётность банка до помощи, решение мэрии о выделении денег, независимую оценку и договор. Моя дружба с Максимом не заменяет этих документов.",
  report:"Дарья Лебедева расспросила Андрея Ветрова о дефиците, положении клиентов банка и том, как город может проверить условия сделки. Это ответы Ветрова, а не доказательство отсутствия или наличия привилегий.",
 },
 restaurant_funding:{
  role:"restaurant-owner", title:"Интервью: что изменится на террасе ресторана", topic:"interview-business", illustration:"darya-interview",
  ask:"Без рекламных обещаний: что уже оплачено и на что уйдут деньги?",
  answer:"Целевые деньги выделены на столы, навес и освещение. Это ещё не значит, что терраса готова.",
  followUp:"Когда жители смогут проверить результат, а не только увидеть красивый анонс?",
  followAnswer:"О готовности можно говорить после работ. Точную дату открытия я пока не назову.",
  report:"У владельца спросили, на что пойдёт подтверждённое финансирование и объявлена ли дата открытия.",
 },
 banking:{
  role:"city-banker", title:"Интервью с управляющим банком: где проверить перевод", topic:"interview-bank", illustration:"darya-interview",
  ask:"Житель говорит, что отправил перевод. Чем подтверждение банка отличается от его слова в переписке?",
  answer:"За подтверждением надо смотреть в сам банк: запись об операции важнее обещания в чате. Пока записи нет, считать перевод совершённым рано.",
  followUp:"А если человека торопят и просят поверить сообщениям без проверки?",
  followAnswer:"Я бы сначала проверил получателя, сумму и факт операции в банке. Спешка ничего не подтверждает.",
  report:"Дарья спросила управляющего городским банком, как жители могут проверить перевод.",
 },
 business_owner:{
  role:"listed-business-owner", title:"Интервью с владельцем компании: что важно городу", topic:"interview-business", illustration:"darya-interview",
  ask:"Что вы считаете реальным вкладом компании в город, а что пока только обещанием?",
  answer:"Вклад можно проверить: есть работающие услуги, выполненные работы или оплаченные заказы. О планах честнее говорить отдельно.",
  followUp:"Как жителю понять, что вы действительно выполнили обещанное?",
  followAnswer:"Смотреть на то, что изменилось и уже доступно людям. Не только на наши заявления.",
  report:"Дарья задала владельцу компании вопросы об ответственности за публичные обещания.",
 },
 mayor_program:{
  role:"city-mayor", title:"Интервью с мэром: как проверять городские обещания", topic:"interview-city", illustration:"darya-interview",
  ask:"Допустим, жители хотят обновить парк и двор, а денег на всё нет. По каким критериям вы выбираете, что делать раньше?",
  answer:"Я бы начал с безопасности и повседневной пользы. Сначала нужно опубликовать приоритеты, а не обещать всё одновременно.",
  followUp:"Как отличить в отчёте выделенные деньги от уже сделанных работ?",
  followAnswer:"Это разные этапы. Решение о деньгах не заменяет отчёт о том, что сделано и можно проверить на месте.",
  report:"Дарья расспросила мэра о том, как выбирать приоритеты и проверять исполнение, не объявляя новых проектов.",
 },
 mayor_review:{
  role:"city-mayor", title:"Интервью с мэром: контроль исполнения обещаний", topic:"interview-city", illustration:"darya-interview",
  ask:"Если объявленный срок работ сорван, что вы считаете правильным сообщить жителям?",
  answer:"Причину задержки, новый обоснованный срок и то, что уже сделано. Не стоит выдавать план за результат.",
  followUp:"Как жители могут участвовать в проверке результата?",
  followAnswer:"Полезно сравнить опубликованные обязательства с фактическим состоянием объекта и передать конкретные замечания.",
  report:"Дарья обсудила с мэром принципы контроля сроков и обратной связи, не утверждая, что конкретные работы завершены.",
 },
 business_review:{
  role:"listed-business-owner", title:"Интервью: ответственность перед клиентами", topic:"interview-business", illustration:"darya-interview",
  ask:"Что компания должна делать, если не смогла выполнить публичное обещание?",
  answer:"Объяснить причины, предложить реалистичный план исправления и не скрывать задержку.",
  followUp:"Что важнее для доверия клиентов: новое обещание или проверяемый результат?",
  followAnswer:"Проверяемый результат. Обещание имеет смысл, когда понятно, как оценить его выполнение.",
  report:"Дарья обсудила с руководителем ответственность перед клиентами и способы проверки обещаний.",
 },
 park_funding:{
  role:"city-mayor", title:"Интервью: что известно об освещении парка", topic:"interview-city", illustration:"darya-park",
  ask:"Что уже подтверждено по освещению аллей: выделение средств или сами работы?",
  answer:"Подтверждён только целевой игровой взнос на освещение аллей. Выполнение работ пока не подтверждено.",
  report:"Участники обсудили целевой игровой взнос на освещение аллей. Выделение средств подтверждено; подтверждения завершённых работ пока нет.",
 },
 cafe_wind:{
  role:"maria_barista", title:"Интервью: почему кафе закрывало террасу", topic:"interview-cafe", illustration:"darya-cafe",
  ask:"Почему обслуживание на террасе прерывалось? Что происходило в основном зале?",
  answer:"Террасу временно закрыли из-за сильных порывов ветра. Основной зал продолжал работать.",
  report:"Террасу временно закрыли из-за сильных порывов ветра. Основной зал тогда продолжал работать.",
 },
});

const artemRestaurantOwner="0129819b-5b1b-4509-bca6-8b4fc08f99ca";
const isBusinessOwner=p=>adults(p)&&/^(?:владелец|владелица|собственник|собственница|основатель|основательница|руководитель|генеральный директор)\s+(?:крупной\s+|городской\s+)?(?:компании|сети|холдинга|фирмы|предприятия|ресторана|магазина|агентства|завода)(?:$|[\s.,])/iu.test(String(p.profession??""))&& !/мафи|криминаль|фиктивн/iu.test(String(p.profession??""));
const guestFor=(topic,characters,expected)=>{
 const target=topics[topic].role;
 if(target==="vetrov")return characters.find(p=>p?.id===vetrovId&&adults(p))??null;
 if(target==="restaurant-owner")return characters.find(p=>p?.id===artemRestaurantOwner&&adults(p))??null;
 if(target==="listed-business-owner")return characters.find(p=>p?.id===expected&&isBusinessOwner(p))??null;
 return role(characters,target);
};
const topicLines=topic=>[topic.ask,topic.answer,...(topic.followUp?[topic.followUp,topic.followAnswer]:[])];
const originalBankLines=[
 "Почему вы решили продать городской банк? И что это означает для сорока тысяч клиентов?",
 "Причина в дефиците городского бюджета. Мы продаём банковский бизнес, а не деньги вкладчиков. Сам переход собственности не меняет остатки на счетах.",
 "Вы давно дружите с Максом. Как жителям убедиться, что он не получил условий, которых не было бы у другого покупателя?",
 "Смотреть надо на оценку банка, условия продажи и итоговую цену. Моя дружба с Максом не заменяет эти документы. Я готов отвечать за решение мэрии.",
];
const existingLines=r=>r.topic===bankSaleTopic&&r.turns?.[0]?.text===originalBankLines[0]?
 originalBankLines:topicLines(topics[r.topic]);
function sources(world,worldId,cityMs){
 const projects=readPublicProjectFundingNews({world,worldId,cityMs});
 const confirmed=projects.flatMap(e=>e.title==="Макс поддержал проект: Освещение аллей городского парка"?
    [{id:e.key,at:e.at,topic:"park_funding"}]:e.title==="Макс поддержал проект: Обновление террасы ресторана"?
    [{id:e.key,at:e.at,topic:"restaurant_funding"}]:[]);
 const cafe=readCityVenueIncidentNews({world,worldId,cityMs})
  .filter(e=>e.discussionTopic==="cafe"&&e.title==="Кафе закрыло террасу из-за ветра")
  .map(e=>({id:e.key,at:e.at,topic:"cafe_wind"}));
 const b=world?.[municipalBankField],budget=readMunicipalBankBudget({world,worldId,cityMs});
 const step=bankStoryVisibility({world,worldId,cityMs});
 const start=step.staged?step.claimAt:b?.announcedAt+6*H;
 const bank=budget&&b?.worldId===worldId&&b.incumbent?.id===vetrovId&&stamp(start)&&start<=cityMs
   ? [{id:(step.staged?"bank-sale-vetrov-sequenced-":"bank-sale-vetrov-")+(step.staged?start:b.announcedAt),at:start,topic:bankSaleTopic}] : [];
 return [...bank,...confirmed,...cafe].filter(e=>eventKey(e.id)&&stamp(e.at)&&e.at<=cityMs);
}
// A weekly editorial topic can be proposed even on a quiet news day. A
// proposal is not evidence that the official or proprietor said anything.
function editorialLeads(characters,cityMs){
 const week=Math.floor(cityMs/(7*D)),at=week*7*D;
 const topicsForWeek=week%2===0?["mayor_program","banking"]:["banking","mayor_review"];
 const leads=topicsForWeek.map(topic=>({id:"desk-"+topic+"-"+week,at,topic}));
 for(const actor of characters.filter(isBusinessOwner).slice(0,8))
  leads.unshift({id:"desk-owner-"+actor.id+"-"+week,at,topic:week%2===1?"business_owner":"business_review",guestId:actor.id});
 return leads;
}
function receipts(world,worldId,cityMs,characters){
 // Include the preceding weekly issue so a valid publication does not
 // disappear right as a new week begins.
 return [...sources(world,worldId,cityMs),...editorialLeads(characters,cityMs),...editorialLeads(characters,Math.max(0,cityMs-7*D))];
}

function readLedger(world,worldId){
 const raw=world?.living_world_city_interviews;
 if(raw==null)return [];
 if(raw.version!==1||raw.worldId!==worldId||!Array.isArray(raw.items)||raw.items.length>MAX)return null;
 const plans=new Set(),used=new Set();
 for(const r of raw.items){
  if(!r||!planKey(r.planId)||!eventKey(r.sourceId)||!Object.hasOwn(topics,r.topic)||!phases.has(r.status)||
     !key(r.hostId)||!key(r.guestId)||r.hostId===r.guestId||plans.has(r.planId)||used.has(r.sourceId)||
     !stamp(r.sourceAt)||!stamp(r.createdCityAt)||r.sourceAt>r.createdCityAt||!stamp(r.endCityAt)||r.createdCityAt>=r.endCityAt||
     !Array.isArray(r.turns)||r.turns.length>topicLines(topics[r.topic]).length)return null;
   const lines=existingLines(r);
  if(["invited","rescheduled"].includes(r.status)&&r.turns.length!==0||r.status==="asked"&&(r.turns.length<1||r.turns.length>=lines.length)||
     r.status==="completed"&&r.turns.length!==lines.length||r.status==="missed"&&r.turns.length>=lines.length)return null;
  for(let i=0;i<r.turns.length;i++){
   const t=r.turns[i],p=r.turns[i-1];
   if(t?.actorId!==(i%2===0?r.hostId:r.guestId)||t.text!==lines[i]||
      !stamp(t.realAt)||!stamp(t.cityAt)||t.cityAt<r.createdCityAt||t.cityAt>=r.endCityAt||
      (p&&(t.realAt<=p.realAt||t.cityAt<=p.cityAt)))return null;
  }
  plans.add(r.planId);used.add(r.sourceId);
 }
 return raw.items;
}
const invitationOf=(world,r)=>(Array.isArray(world.living_world_public_invitations?.items)?world.living_world_public_invitations.items:[]).find(x=>
 x.id===r.planId&&x.hostId===r.hostId&&x.guestId===r.guestId&&x.plan?.activity==="interview"&&x.plan.location_id==="cafe"&&
 Array.isArray(x.plan.participant_ids)&&x.plan.participant_ids.length===2&&x.plan.participant_ids.includes(r.hostId)&&
 x.plan.participant_ids.includes(r.guestId)&&groupPlanId(x.plan)===r.planId&&date(x.plan.ends_at)===r.endCityAt);

function hasInterviewPresence(world,worldId,row,plan,realMs,cityMs){
 if(cityMs<date(plan.starts_at)||cityMs>=date(plan.ends_at))return false;
 const now=new Date(realMs);
 if(![row.hostId,row.guestId].every(id=>{
  const p=projectWorldLocation({world_state:world},id,now);
  return p?.locationId===plan.location_id&&date(p.observedAt)>=realMs-15*M;
 }))return false;
 return readConfirmedPlanPresence({worldId,world,plans:[plan],realMs,cityMs}).length===1;
}
const isUnfinished=r=>r.status==="invited"||r.status==="asked";
function interviewCandidate({world,worldId,characters,cityMs,items}){
 if(items.some(isUnfinished))return null;
 const cooling=items.some(r=>cityMs-r.createdCityAt<2*D);
 const journalist=role(characters,"city-journalist");
 if(!journalist||world.per_character?.[journalist.id]?.living_world_vacation_id)return null;
 const candidates=sources(world,worldId,cityMs).sort((a,b)=>Number(b.topic===bankSaleTopic)-Number(a.topic===bankSaleTopic)||b.at-a.at||a.id.localeCompare(b.id));
 for(const source of [...candidates,...editorialLeads(characters,cityMs)]){
  const special=source.topic===bankSaleTopic;
  if(!special&&cooling||!special&&!source.id.startsWith("desk-")&&cityMs-source.at>5*D||items.some(r=>r.sourceId===source.id))continue;
  const guest=guestFor(source.topic,characters,source.guestId);
  if(special&&profileOf(guest)!=="city-mayor")continue;
  if(!guest||guest.id===journalist.id||world.per_character?.[guest.id]?.living_world_vacation_id)continue;
  return {source,journalist,guest};
 }
 return null;
}

export function advanceCityInterviews({world,worldId,characters,realMs,cityMs,allowProposals=true}={}){
 if(!world||!key(worldId)||!Array.isArray(characters)||characters.length>100||!stamp(realMs)||!stamp(cityMs)||
    world.pending_incoming_call||cityClockPending(world)||readCityClock(world.city_clock)?.paused)return world;
 const previous=readLedger(world,worldId);if(!previous)return world;
 let changed=false;
 const stage=bankStoryVisibility({world,worldId,cityMs});
 const items=previous.map(r=>{
  if(!isUnfinished(r))return r;
  if(stage.staged&&r.topic===bankSaleTopic&&r.status==="invited"&&r.sourceId.startsWith("bank-sale-vetrov-")&&!r.sourceId.startsWith("bank-sale-vetrov-sequenced-")){
   changed=true;return {...r,status:"rescheduled"};
  }
  const invitation=invitationOf(world,r);
  if(cityMs>=r.endCityAt||["declined","expired"].includes(invitation?.status)){
   changed=true;return {...r,status:"missed"};
  }
  const topic=topics[r.topic],resolvedAt=date(invitation?.resolvedAt);
  if(invitation?.status!=="accepted"||!Number.isFinite(resolvedAt)||resolvedAt<r.createdCityAt||resolvedAt>=date(invitation.plan.starts_at)||
     role(characters,"city-journalist")?.id!==r.hostId||guestFor(r.topic,characters,r.guestId)?.id!==r.guestId||
     !hasInterviewPresence(world,worldId,r,invitation.plan,realMs,cityMs))return r;
  if(r.status==="invited"){
   changed=true;
   return {...r,status:"asked",turns:[{actorId:r.hostId,text:topic.ask,realAt:realMs,cityAt:cityMs}]};
  }
  const prior=r.turns.at(-1),i=r.turns.length,lines=existingLines(r);
  if(realMs-prior.realAt<M||cityMs<=prior.cityAt)return r;
  changed=true;
  return {...r,status:i+1===lines.length?"completed":"asked",
    turns:[...r.turns,{actorId:i%2===0?r.hostId:r.guestId,text:lines[i],realAt:realMs,cityAt:cityMs}]};
 });

 const candidate=allowProposals&&interviewCandidate({world,worldId,characters,cityMs,items});
 const checkpoint={version:1,worldId,items};
 if(!candidate)return changed?{...world,living_world_city_interviews:checkpoint}:world;
 const {source,journalist,guest}=candidate;
 const soon=Math.ceil((cityMs+3*H)/(30*M))*30*M;
 for(let start=soon;start+H<=cityMs+D;start+=30*M){
  const hour=new Date(start).getUTCHours();
  if(hour<9||hour>=21)continue;
  const proposal={host_id:journalist.id,guest_id:guest.id,location_id:"cafe",activity:"interview",starts_at:iso(start),ends_at:iso(start+H)};
  const result=advancePublicInvitations({ledger:world.living_world_public_invitations,plans:world.public_group_plans,proposals:[proposal],responses:[],characters,now:new Date(cityMs)});
  const accepted=result.valid&&result.ledger.items.find(r=>r.status==="pending"&&r.hostId===journalist.id&&r.guestId===guest.id&&r.plan?.activity==="interview"&&r.plan.starts_at===proposal.starts_at);
  if(!accepted||items.some(r=>r.planId===accepted.id))continue;
  const next={planId:accepted.id,hostId:journalist.id,guestId:guest.id,sourceId:source.id,sourceAt:source.at,
   topic:source.topic,createdCityAt:cityMs,endCityAt:start+H,status:"invited",turns:[]};
  return {...world,living_world_public_invitations:result.ledger,public_group_plans:result.plans,
   living_world_city_interviews:{...checkpoint,items:[...items,next].slice(-MAX)}};
 }
 return changed?{...world,living_world_city_interviews:checkpoint}:world;
}

export function cityInterviewsWorkDue(world,worldId,cityMs){
 const items=readLedger(world,worldId);
 const stage=bankStoryVisibility({world,worldId,cityMs});
 return !!items?.some(r=>isUnfinished(r)&&(stage.staged&&r.topic===bankSaleTopic&&r.status==="invited"&&!r.sourceId.startsWith("bank-sale-vetrov-sequenced-")||cityMs>=r.endCityAt||
   (invitationOf(world,r)?.status==="accepted"&&cityMs>=date(invitationOf(world,r).plan.starts_at))));
}

export function readCityInterviewNews({world,worldId,roster,cityMs}={}){
 if(!stamp(cityMs)||!Array.isArray(roster))return [];
 const journalist=role(roster,"city-journalist");
 if(!journalist)return [];
 const support=new Map(receipts(world,worldId,cityMs,roster).map(x=>[x.id,x]));
 return (readLedger(world,worldId)||[]).filter(r=>{
  if(r.status!=="completed"||r.hostId!==journalist.id||guestFor(r.topic,roster,r.guestId)?.id!==r.guestId)return false;
  const source=support.get(r.sourceId),publicationAt=r.turns.at(-1).cityAt+20*M;
  const staged=bankStoryVisibility({world,worldId,cityMs});
  const oldBank=r.topic===bankSaleTopic&&staged.staged&&!r.sourceId.startsWith("bank-sale-vetrov-sequenced-")&&
   r.sourceId==="bank-sale-vetrov-"+world?.[municipalBankField]?.announcedAt&&r.sourceAt===world[municipalBankField].announcedAt+6*H;
  return (source?.topic===r.topic&&source.at===r.sourceAt||oldBank&&staged.revealed)&&publicationAt<=cityMs&&cityMs-publicationAt<=7*D;
 }).sort((a,b)=>b.turns.at(-1).cityAt-a.turns.at(-1).cityAt).slice(0,4).map(r=>{
  const topic=topics[r.topic];
  const guest=guestFor(r.topic,roster,r.guestId);
  const title=["business_owner","business_review"].includes(r.topic)?"Интервью: "+name(guest)+(r.topic==="business_review"?" об ответственности перед клиентами":" об ответственности бизнеса"):topic.title;
  const transcript=r.turns.map((t,i)=>(i%2===0?"Дарья":name(guest))+": "+t.text)
   .reduce((a,t,i)=>a+(i===0?"":i%2===0?"\n\n":"\n")+t,"");
  return {key:"interview:"+r.planId,at:r.turns.at(-1).cityAt+20*M,title,
   text:topic.report+"\n\n"+transcript,discussionTopic:topic.topic,byline:name(journalist),illustration:topic.illustration};
 });
}

export function formatOwnCityInterviewContext({world,worldId,actorId,cityMs}={}){
 if(!stamp(cityMs)||!key(actorId))return "";
 const entries=(readLedger(world,worldId)||[]).filter(r=>
  [r.hostId,r.guestId].includes(actorId)&&r.status==="completed"&&r.turns.at(-1).cityAt<=cityMs&&cityMs-r.turns.at(-1).cityAt<=7*D);
 return entries.slice(-2).map(r=>"Твоё состоявшееся игровое интервью: "+topics[r.topic].title+". Краткий факт: "+topics[r.topic].report).join("\n");
}
