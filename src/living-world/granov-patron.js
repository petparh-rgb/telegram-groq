// Director-only canon. Never spread this object into API payloads, character
// prompts, news, role names or visible character knowledge.
const directorOnly=Object.freeze({
 candidateId:"0ca79fba-9f4f-4b1f-b8c3-7ac530d9771d",
 patron:"fictional-mafia",
 motive:"get leverage over municipal decisions after the election",
});
const field="city_granov_business_offer",H=3_600_000,D=24*H;
const agent="Вадим Ренцов",firm="Третий причал";
const time=x=>Number.isSafeInteger(x)&&x>=0;
const decisions=new Set(["decline","documents"]);
const state=(world,worldId)=>{
 const bank=world?.city_municipal_bank;
 return bank?.version===1&&bank.worldId===worldId&&bank.challenger?.id===directorOnly.candidateId&&
  time(bank.rolloutAt)&&time(bank.electionAt)?bank:null;
};
function ledger(world,worldId,cityMs,opens){
 const r=world?.[field];
 if(r==null)return null;
 if(r.worldId!==worldId||r.version!==1||!time(r.metAt)||r.metAt<opens||r.metAt>cityMs||
    r.roomId!=="businesscenteroffice"||
    (r.decision!=null&&(!decisions.has(r.decision)||!time(r.decidedAt)||r.decidedAt<r.metAt||r.decidedAt>cityMs)))return false;
 return r;
}
export function readGranovBusinessOffer({world,worldId,cityMs}){
 const bank=state(world,worldId);
 if(!bank||!time(cityMs))return null;
 const opens=bank.rolloutAt+D+4*H,deadline=Math.min(bank.electionAt,bank.rolloutAt+8*D);
 if(cityMs<opens)return null;
 const r=ledger(world,worldId,cityMs,opens);
 if(r===false)return null;
 if(!r&&(cityMs>=deadline||bank.sale))return null;
 return {stage:r?.decision??(r?"met":"invited"),agent,firm,office:"businesscenteroffice",deadline,
  ...(r?{metAt:r.metAt,line:"Господин Максим, «Третий причал» готов вложиться в восстановление банка. У нас одно условие: место в совете для нашего представителя. Я могу оставить предложение, но решать вам."}:
   {note:"Ренцов просит короткую встречу в кабинете Максима, чтобы обсудить деньги на восстановление банка. Приглашение не считается состоявшейся встречей."}),
  ...(r?.decision==="documents"?{note:"Максим запросил документы. Договор не подписан, деньги не поступали."}:
    r?.decision==="decline"?{note:"Максим отказался. Договор не подписан, деньги не поступали."}:{})};
}
export function applyGranovBusinessOffer({world,worldId,cityMs,locationId,kind}){
 const q=readGranovBusinessOffer({world,worldId,cityMs});
 if(!q||locationId!==q.office)return null;
 if(q.stage==="invited"&&kind==="meet")
  return {...world,[field]:{version:1,worldId,metAt:cityMs,roomId:q.office,decision:null}};
 if(q.stage==="met"&&decisions.has(kind))
  return {...world,[field]:{...world[field],decision:kind,decidedAt:cityMs}};
 return null;
}
export function readGranovBusinessNews({world,worldId,cityMs}){
 const q=readGranovBusinessOffer({world,worldId,cityMs}),bank=state(world,worldId);
 if(!q||!bank||!time(q.metAt))return [];
 const smearAt=Math.max(q.metAt+18*H,bank.rolloutAt+3*D);
 if(smearAt>cityMs)return [];
 const afterSale=bank.sale?.at<=smearAt;
 const news=[{key:"granov-business-visit-rumor",at:smearAt,topic:"municipal-bank-debate",
  publication:"Городской взгляд",byline:"Лев Берестов",format:"Колонка",
  campaignPiece:true,sponsored:cityMs>=bank.rolloutAt+6*D,
  title:afterSale?"Кто на самом деле профинансировал покупку банка?":"За чьи деньги Максим собирается купить банк?",
  text:"Автор колонки ссылается на визит Вадима Ренцова в бизнес-центр и предполагает, что Максим принял деньги от его компании. Факт визита не подтверждает ни договора, ни перевода."}];
 // A confirmed request for papers creates a trail. Without it, the newsroom
 // never claims to have seen the offer or to know who stands behind the firm.
 const reviewAt=Math.max(smearAt+2*D,(world[field]?.decidedAt??q.metAt)+D,bank.rolloutAt+6*D);
 if(q.stage==="documents"&&cityMs>=reviewAt)news.push({
  key:"granov-business-parallel-disclosure",at:reviewAt,topic:"municipal-bank-debate",
  publication:"Городской вестник",byline:"Дарья Лебедева",format:"Расследование",
  title:"Дарья нашла общую компанию в материалах по банку и выборам",
  text:"В письменном предложении о вложениях в банк и в опубликованном отчёте о поддержке кампании Гранова указана одна компания — «Третий причал». Дарья не нашла подтверждения, что Максим принял предложение или получил деньги. Совпадение не доказывает, кто контролирует компанию и кандидата.",
 });
 return news;
}
