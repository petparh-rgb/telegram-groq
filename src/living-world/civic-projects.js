export const CIVIC_DAY=86_400_000;
export const civicProjects=Object.freeze({
 school:["Школа",2400000,"Ремонт учебных кабинетов","два кабинета снова доступны для занятий",7,3,4800000,40],
 university:["Университет",4500000,"Оборудование учебной лаборатории","лаборатория открыта для практических занятий",12,5,9500000,45],
 kindergarten:["Детский сад",1200000,"Обновление игровой площадки","игровая площадка открыта для групп",6,4,2700000,35],
 hospital:["Городская больница",6800000,"Закупка медицинского оборудования","оборудование принято, больница начала его использовать",10,2,14000000,60],
 clinic:["Поликлиника",3100000,"Обновление диагностического кабинета","диагностический кабинет открыл запись",8,3,5900000,50],
 utilities:["Коммунальные службы",5200000,"Ремонт городской инфраструктуры","отремонтированный участок сети снова в работе",9,2,11200000,55],
 sports:["Спортивная школа",850000,"Оборудование для детских секций","школа открыла дополнительные места в секциях",5,4,2300000,30],
 charity:["Благотворительный фонд",650000,"Пополнение запаса вещей для семей","пункт помощи выдал первые наборы семьям",4,2,1300000,45],
 culture:["Культурный центр",1730000,"Оснащение зала для городских мероприятий","зал вновь принимает посетителей",8,5,3400000,40],
 social:["Центр социальных услуг",930000,"Оборудование выездных бригад","выездные бригады начали принимать дополнительные заявки",6,3,2800000,50],
});
const KIRA="18061db0-feb5-47f2-8b84-e87becd1593b";
export const civicDefinitions=Object.fromEntries(Object.entries(civicProjects).map(([institutionId,[name,amount,need,result,days,urgent,budget,matchPercent]])=>[
 "civic_"+institutionId,{id:KIRA,profile:"max-executive-assistant",category:"civic",institution:true,institutionId,name,amount,
  title:name+": "+need,purpose:need+". Целевая заявка учреждения через секретаря.",need,result,days,urgent,budget,matchPercent},
]));
const stamp=n=>Number.isSafeInteger(n)&&n>=0&&n<=8_640_000_000_000_000;
const estimate=(d,amount)=>Math.min(d.amount-amount,Math.floor(d.amount*d.matchPercent/100));
export function beginCivicWork(def,amount,cityMs){
 const gap=def.amount-amount;
 return {stage:gap?"seeking":"working",startedAt:cityMs,changedAt:cityMs,nextAt:cityMs+(gap?def.urgent:def.days)*CIVIC_DAY,
  maxAmount:amount,otherAmount:0};
}
export function readCivicWork(def,row){
 const x=row.civic;
 if(!def.institution||row.status==="pending")return null;
 if(!x)return null;
 const max=x.maxAmount,other=x.otherAmount;
 if(!Number.isSafeInteger(max)||max<0||max>row.amount||!Number.isSafeInteger(other)||other<0||
  (row.status==="funded")!==(max>0)||!stamp(x.startedAt)||x.startedAt<row.decidedAt||!stamp(x.changedAt)||x.changedAt<x.startedAt||
  !["working","seeking","complete","delayed"].includes(x.stage))return null;
 const remainder=row.amount-max;
 const isTerminal=x.stage==="complete"||x.stage==="delayed";
 if(isTerminal?x.nextAt!==null:(!stamp(x.nextAt)||x.nextAt<=x.changedAt))return null;
 if(x.stage==="seeking"?(remainder<=0||other!==0||x.changedAt!==x.startedAt||x.nextAt!==x.startedAt+def.urgent*CIVIC_DAY):
    x.stage==="delayed"?(remainder<=0||other!==estimate(def,max)||max+other>=row.amount||x.changedAt!==x.startedAt+def.urgent*CIVIC_DAY):
    other!==estimate(def,max)||max+other!==row.amount||
      (x.stage==="complete"?x.changedAt!==x.startedAt+(def.days+(remainder?def.urgent:0))*CIVIC_DAY:
        x.changedAt!==x.startedAt+(remainder?def.urgent:0)*CIVIC_DAY||x.nextAt!==x.changedAt+def.days*CIVIC_DAY))return null;
 return x;
}
export function moveCivicWork(def,x,cityMs){
 if(x.nextAt===null||x.nextAt>cityMs)return x;
 if(x.stage==="working")return {...x,stage:"complete",changedAt:x.nextAt,nextAt:null};
 const other=estimate(def,x.maxAmount),at=x.nextAt;
 const next=x.maxAmount+other>=def.amount?
  {...x,otherAmount:other,stage:"working",changedAt:at,nextAt:at+def.days*CIVIC_DAY}:
  {...x,otherAmount:other,stage:"delayed",changedAt:at,nextAt:null};
 return moveCivicWork(def,next,cityMs);
}
export const civicStageLabel=stage=>({seeking:"Ищут софинансирование",working:"Работы начались",complete:"Проект завершён",delayed:"Проект отложен"}[stage]??"");
export function civicProjectView(def,row,cityMs){
 const x=row.decidedAt!==null&&row.decidedAt<=cityMs?readCivicWork(def,row):null;
 const visible=x&&x.changedAt<=cityMs?x:null;
 const max=visible?.maxAmount??(row.status==="funded"&&row.decidedAt<=cityMs&&!row.civic?row.amount:0),other=visible?.otherAmount??0;
 return {institutionId:def.institutionId,institution:def.name,urgency:def.urgent<=2?"срочная":def.urgent<=3?"высокая":"обычная",
  impactIfDelayed:"Срок сдвинется; "+def.need.toLocaleLowerCase("ru-RU")+" откладывается.",
  institutionBudget:def.budget+(visible?.stage==="complete"?0:max+other),projectBudget:max+other,securedAmount:max+other,maxContribution:max,
  matchingAmount:other,remainingAmount:def.amount-max-other,spentAmount:visible?.stage==="complete"?def.amount:0,
  outcome:visible?.stage??null,outcomeLabel:civicStageLabel(visible?.stage),outcomeText:visible?.stage==="complete"?def.result:null,
  serviceAvailability:visible?.stage==="complete"?"expanded":visible?.stage==="delayed"?"constrained":"baseline",
  nextAt:visible?.nextAt??null,outcomeAt:visible?.changedAt??null};
}
