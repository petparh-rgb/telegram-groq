import {createHash} from "node:crypto";
import {citySofiaId} from "../city-sofia-wardrobe.js";
import {debitPlayerProjectGrant} from "./city-economy.js";

export const businessStoriesField="city_business_stories";
export const businessStoryActions=["factory_brief","factory_call","factory_restructure","sofia_proposal","sofia_reassure","sofia_listen","debt_essential","debt_housing","debt_all"];
const H=3600000,DAY=24*H,VERA="3932830f-c7be-43fa-abf3-a96a37ec1ad4";
const cohorts=[
 {id:"essential",n:18,amount:900000,label:"Кредиты на необходимые расходы"},
 {id:"housing",n:12,amount:1800000,label:"Жилищные кредиты"},
];
const byBank=(w,id)=>w.city_owned_businesses?.worldId===id&&w.city_owned_businesses.entries?.bank?.managerId===VERA&&
 w.city_business_staff?.worldId===id&&w.city_business_staff.entries?.bank?.managerId===VERA;
const bySofia=(w,id)=>w.city_owned_businesses?.worldId===id&&w.city_owned_businesses.entries?.florist?.recipientId===citySofiaId&&
 w.city_sofia_career?.worldId===id&&w.city_sofia_career.agency?.ownerId===citySofiaId&&(!w.living_world_group_vacation||w.living_world_group_vacation.status==="returned");
const valid=(at,now)=>Number.isSafeInteger(at)&&at>=0&&at<=now;
const choice=(kind,title,note,amount)=>({kind,title,note,...(amount?{amount}:{})});
function state(world,worldId){
 const raw=world?.[businessStoriesField];
 return raw?.worldId===worldId&&raw.version===1?raw:{version:1,worldId,settled:{}};
}
const pending=(s,now)=>cohorts.filter(c=>!valid(s.settled?.[c.id]?.at,now));
export function readBusinessStories({world,worldId,cityMs}){
 if(!world||!valid(cityMs,cityMs))return [];
 const s=state(world,worldId), cards=[];
 const f=s.factory, sf=s.sofia;
 if(byBank(world,worldId)){
  const choices=!f?[choice("factory_brief","Выслушать Веру","Открыть конфиденциальный доклад. Денег это не спишет.")]:
   !f.decision?[choice("factory_call","Потребовать погашения","Без нового кредита. У завода может не хватить средств на следующую зарплату."),
    choice("factory_restructure","Дать срок под условия","Согласовать 30 дней при открытой отчётности и смене руководства. Новых денег не выделять.")]:[];
  cards.push({title:"Кредит завода «Север»",text:!f?"Вера Лаврова просит Макса выслушать её доклад после проверки старого кредитного портфеля.":!f.decision?
   "Мельников продлевал кредит, чтобы убыток не появлялся в отчётах. Завод даёт работу целому району. Вера предлагает либо потребовать погашения, либо дать 30 дней, если завод сменит руководство и откроет отчётность.":
   f.decision==="call"?"Банк направил требование о погашении. Завод предупредил о риске задержки зарплаты. Закрытие завода не подтверждено.":
   "Банк предложил 30 дней при смене руководства и доступе к отчётности. Новых денег не выдано. Если условия не выполнены, отсрочки не будет.",choices});
  const due=pending(s,cityMs), done=cohorts.filter(c=>!due.includes(c)), sum=due.reduce((a,c)=>a+c.amount,0);
  cards.push({title:"Погасить кредиты семей",text:"В отдельном городском реестре помощи остаётся "+due.reduce((a,c)=>a+c.n,0)+" семей. Уже погашено: "+done.reduce((a,c)=>a+c.n,0)+". Оплата только с личного игрового счёта Макса; имена семей не публикуются.",
   choices:[...due.map(c=>choice("debt_"+c.id,c.label,"Безвозвратно погасить подтверждённые остатки по кредитам этой группы.",c.amount)),
    ...(due.length>1?[choice("debt_all","Погасить все оставшиеся кредиты","Однократно закрыть остатки обеих групп.",sum)]:[])]});
 }
 if(bySofia(world,worldId)){
  const due=sf?.decision&&cityMs>=sf.at+DAY;
  cards.push({title:"Показ в оранжерее",text:!sf?"София хочет обсудить заказ на показ в оранжерее: модели и съёмка от «Линии», оформление от её флористов.":!sf.decision?
   "Клиент хочет поставить Софию в рекламу, а управление показом отдать своему продюсеру. София предлагает условия: руководит она, обе команды указаны по имени. Если клиент откажется, она устроит камерный показ сама.":
   due?(sf.decision==="sofia_listen"?"Показ состоялся без первого заказчика. София сама организовала камерный вечер. «Линия» и флористы подписали проект своими именами.":"София провела показ как руководитель проекта. «Линия» отвечала за моделей и съёмку, флористы — за оформление. Обе команды указаны в программе."):
   sf.decision==="sofia_listen"?"Клиент не уступил. София отказалась быть только лицом кампании и назначила собственный камерный показ на завтра.":"Клиент согласился на условия Софии. Показ назначен на завтра; обе команды готовятся.",
   choices:!sf?[choice("sofia_proposal","Поговорить с Софией","Выслушать предложение Софии о показе.")]:!sf.decision?
    [choice("sofia_reassure","Поддержать её условия","Поддержать Софию без обещаний оплатить показ."),choice("sofia_listen","Оставить решение ей","Не вмешиваться в переговоры.")]:[]});
 }
 return cards;
}
export function applyBusinessStory(scope,{kind,amount}){
 const {world,worldId,cityMs,playerId,wallet}=scope, s=state(world,worldId);
 const selected=readBusinessStories(scope).flatMap(c=>c.choices).find(c=>c.kind===kind);
 if(!selected||selected.amount!==amount)return {ok:false,reason:"story_choice_unavailable"};
 let next={...s},previous=world.living_world_city_economy;
 if(kind==="factory_brief")next.factory={openedAt:cityMs};
 else if(kind.startsWith("factory_"))next.factory={...s.factory,decision:kind==="factory_call"?"call":"restructure",at:cityMs};
 else if(kind==="sofia_proposal")next.sofia={openedAt:cityMs};
 else if(kind.startsWith("sofia_"))next.sofia={...s.sofia,decision:kind,at:cityMs};
 else {
  const groups=pending(s,cityMs).filter(c=>kind==="debt_all"||kind==="debt_"+c.id);
  if(!wallet||world.city_owned_businesses?.ownerId!==playerId||!groups.length)return {ok:false,reason:"story_choice_unavailable"};
  const id=createHash("sha256").update(worldId+":family-debt:"+groups.map(c=>c.id).join(",")).digest("hex").slice(0,32);
  const payment=debitPlayerProjectGrant({...scope,previous,grantId:id,sequence:wallet.nextSequence,amount});
  if(!payment.ok)return payment;
  previous=payment.state;
  next.settled={...s.settled,...Object.fromEntries(groups.map(c=>[c.id,{at:cityMs,receiptId:payment.receipt.id}]))};
 }
 return {ok:true,world:{...world,[businessStoriesField]:next,...(previous!==world.living_world_city_economy?{living_world_city_economy:previous}:{})}};
}
export function readBusinessStoryNews({world,worldId,cityMs}){
 const s=state(world,worldId), p=[],f=s.factory, sf=s.sofia;
 const push=(key,at,title,text,publication="Городская хроника",topic="city",byline)=>p.push({key,at,title,text,publication,topic,byline});
 if(f?.decision&&valid(f.at,cityMs)){
  push("factory-decision",f.at,"Банк пересмотрел кредит завода «Север»",f.decision==="call"?"Банк требует выплаты по старому кредиту. На заводе предупреждают о риске задержки зарплаты, но предприятие продолжает работу.":"Банк предложил 30 дней на урегулирование при смене руководства завода и открытии отчётности. Новый кредит не выдавался.","Городская хроника","municipal-bank-debate");
  if(valid(f.at+H,cityMs))push("factory-granov",f.at+H,"Гранов критикует решение по заводу",f.decision==="call"?"Гранов обвиняет владельца банка в давлении на работодателя. Это заявление политика, а не вывод проверки.":"Гранов называет отсрочку привилегией. Это его позиция; документов о льготной сделке он не представил.","Городской взгляд","municipal-bank-debate");
  if(valid(f.at+3*H,cityMs))push("factory-daria",f.at+3*H,"Кто продлевал проблемный кредит «Севера»","Дарья Лебедева сверила даты продлений: они начались при прежнем руководстве банка, до его продажи. Она запросила основания решений; выводов о сговоре пока нет.","Городской вестник","municipal-bank-debate","Дарья Лебедева");
 }
 if(sf?.decision&&valid(sf.at+DAY,cityMs))push("greenhouse-show",sf.at+DAY,"«Линия» и флористы Софии провели показ в оранжерее",(sf.decision==="sofia_listen"?"Вечер прошёл в камерном формате без первоначального заказчика. ":"")+"София руководила подготовкой. «Линия» собрала моделей и организовала съёмку, флористы оформили площадку. В программе указаны обе команды.");
 const receipts=new Map();
 for(const c of cohorts){
  const t=s.settled?.[c.id];if(!t?.receiptId||!valid(t.at,cityMs))continue;
  const r=receipts.get(t.receiptId)??{n:0,amount:0,at:t.at};r.n+=c.n;r.amount+=c.amount;receipts.set(t.receiptId,r);
 }
 for(const [id,r] of receipts)push("family-debt-"+id,r.at,"Максим погасил кредиты малоимущих семей","Из личных средств погашено "+r.amount.toLocaleString("ru-RU")+" ₵. Семей в этой выплате: "+r.n+". Имена и адреса не разглашаются.");
 return p;
}
export function formatSofiaShowContext({world,worldId,cityMs}){
 const s=state(world,worldId).sofia;
 if(!s||!valid(s.openedAt,cityMs)||!bySofia(world,worldId))return "";
 if(!s.decision)return "Я обсуждаю показ в оранжерее для «Линии» и моих флористов. Я сама веду переговоры; согласия клиента ещё нет.";
 return cityMs<s.at+DAY?"Мы готовим показ, я руковожу им сама. Не говори, будто он уже прошёл.":"Показ в оранжерее прошёл. Я руководила проектом; агентство отвечало за съёмку и моделей, флористы — за оформление. Это работа обеих команд.";
}
