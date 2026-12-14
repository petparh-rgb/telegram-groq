import {createHash} from "node:crypto";
export const bankStoryDay=86_400_000;
const H=3_600_000,D=bankStoryDay;
const time=n=>Number.isSafeInteger(n)&&n>=0;
const storedId=s=>typeof s==="string"&&(/^[1-9][0-9]{0,19}$/u.test(s)||uuid(s));
const uuid=s=>typeof s==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(s);
const field="city_municipal_bank";
const state=(world,worldId)=>world?.[field]?.worldId===worldId&&world[field].version===1?world[field]:null;
export function bankStoryNeedsRollout({world,worldId}){
 const s=state(world,worldId);
 return !!s&&!s.sale&&!s.result&&!Object.hasOwn(s,"rolloutAt")&&time(world?.city_clock?.cityAnchorMs);
}
export function bankStoryVisibility({world,worldId,cityMs}){
 const s=state(world,worldId),newArc=bankStoryNeedsRollout({world,worldId})||!s&&time(world?.city_clock?.cityAnchorMs)&&!world?.city_owned_businesses?.entries?.bank;
 const configured=!!s&&Object.hasOwn(s,"rolloutAt");
 if(!configured&&!newArc)return {staged:false,listed:true,revealed:true,discussed:true};
 const at=configured&&time(s.rolloutAt)?s.rolloutAt:null;
 const prefix=at==null?{}:{at,listAt:at+D,revealAt:at+2*D,claimAt:at+3*D};
 const listed=at!=null&&cityMs>=prefix.listAt,revealed=at!=null&&cityMs>=prefix.revealAt;
 const proof=s?.consultation;
 return {staged:true,...prefix,listed,revealed,discussed:revealed&&uuid(proof?.storyId)&&
  typeof proof?.turnId==="string"&&proof.turnId.length>0&&storedId(proof?.replyId)&&
  time(proof.at)&&proof.at>=prefix.revealAt&&proof.at<=cityMs};
}
export function bankPurchaseStoryBlock(scope){
 const step=bankStoryVisibility(scope);
 return !step.listed||!step.revealed?"bank_sale_not_yet_open":!step.discussed?"bank_talk_to_sofia":null;
}
export function isBankConsultationQuestion(text){
 const q=String(text??"").trim();
 return !/^[«"“„]|^(?:если|представь|допустим)\s/iu.test(q)&&
  /(?:банк|банка|банке)/iu.test(q)&&/(?:купить|покупа|покупк|приобрест|куплю|купим|брать)/iu.test(q);
}
export function bankConsultationLine({world,worldId,cityMs}){
 const step=bankStoryVisibility({world,worldId,cityMs});
 if(!step.staged||state(world,worldId)?.sale)return null;
 if(!step.listed)return "Мы ещё даже не знаем, выставят ли банк на продажу. Я бы подождала, пока город скажет, что решил.";
 if(!step.revealed)return "Банк выставили, но почему городу понадобилось его продать, пока не объяснили. Я бы не решала до отчёта. Ты и сам не любишь покупать вслепую.";
 return "Макс, я понимаю, почему тебе хочется помочь. Но покупка и восстановление банка — два разных решения. Я бы сначала посмотрела отчётность и условия, а помощь городу не смешивала с вашей дружбой. И если потом начнут шептаться, давай не будем делать вид, что нас это не касается. Решение всё равно твоё.";
}
export function recordBankConsultation({world,worldId,cityMs,storyId,turnId,replyId}){
 const s=state(world,worldId),step=bankStoryVisibility({world,worldId,cityMs});
 if(!s||s.sale||!step.staged||!step.revealed||step.discussed||
   !uuid(storyId)||!storedId(replyId)||typeof turnId!=="string"||!turnId||turnId.length>80)return world;
 return {...world,[field]:{...s,consultation:{at:cityMs,storyId,turnId,replyId}}};
}

const statements=Object.freeze({
 pending:"Банк я пока не купил. Прежде чем решать, я хочу увидеть условия сделки и план восстановления. Деньги вкладчиков не входят в продажу.",
 purchased:"Я купил банковский бизнес, а не сбережения клиентов. Цена покупки поступила в бюджет города; вложения в восстановление банка — отдельное обязательство.",
});
export function readBankPublicResponse(scope){
 const {world,worldId,cityMs}=scope,s=state(world,worldId),stage=bankStoryVisibility(scope);
 if(!s||!stage.claimAt||stage.claimAt>cityMs)return null;
 const source=s.publicStatement,kind=source?.kind;
 const statement=source&&time(source.at)&&source.at>=stage.claimAt&&source.at<=cityMs&&
   Object.hasOwn(statements,kind)&&source.text===statements[kind]?source:null;
 const silenceAt=stage.claimAt+2*D;
 const silent=cityMs>=silenceAt&&(!statement||statement.at>silenceAt);
 const heat=silent?Math.round(Math.min(9,4+(cityMs-silenceAt)/D*2)*(!statement?1:Math.max(0,1-(cityMs-statement.at)/(3*D)))):0;
 const quoteKind=s.sale?.at<=cityMs?"purchased":"pending";
 return {statement,silenceAt,silent,heat,quote:!Object.hasOwn(s,"publicStatement")?{kind:quoteKind,text:statements[quoteKind]}:null};
}
export function publishBankPublicResponse(scope){
 const {world,worldId,cityMs,kind}=scope;
 const response=readBankPublicResponse(scope);
 if(!response?.quote||response.quote.kind!==kind)return null;
 const next={...world,[field]:{...state(world,worldId),publicStatement:{at:cityMs,kind,text:response.quote.text}}};
 const queue=world.city_sofia_phone_updates;
 if(queue?.worldId===worldId&&Array.isArray(queue.items)){
  const keys=new Set(["bank-silence:","bank-silence-retry:"].map(prefix=>
   "spouse:"+createHash("sha256").update(JSON.stringify([worldId,prefix+response.silenceAt])).digest("hex").slice(0,24)));
  next.city_sofia_phone_updates={...queue,items:queue.items.filter(item=>!keys.has(item.key)||item.heardAt!==null)};
 }
 return next;
}
