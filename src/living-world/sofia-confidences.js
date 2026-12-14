import {createHash} from "node:crypto";
import {cityClockPending,readCityClock} from "../city-clock.js";
import {citySofiaId} from "../city-sofia-wardrobe.js";
import {playerSpeechOnly} from "../story-context.js";
import {enqueueSofiaPhoneUpdate,sofiaPhoneUpdateField} from "./sofia-phone-updates.js";

const H=3600000,MAX=24,field="city_sofia_confidences";
const opening={
 hurt:"Помню, ты сказал, что тебя это задело. Как ты сегодня?",
 worried:"Ты говорил, что переживаешь. Хочешь рассказать, как сейчас?",
 tired:"Ты говорил, что вымотался. Сегодня удалось немного выдохнуть?",
 glad:"Ты говорил, что тебе это в радость. Как у тебя сегодня?",
 relieved:"Ты сказал, что тебе стало легче. Как ты сегодня?",
};
const labels={
 hurt:"доверил мне, что его задело",worried:"сказал мне, что переживает",
 tired:"сказал мне, что устал",glad:"поделился, что рад",relieved:"сказал мне, что ему стало легче",
};
const rules=[
 ["hurt",/^(?:мне (?:очень )?обидно|меня (?:это |правда |сильно )?задело|это меня задело)(?=$|[\s,.!;])/iu],
 ["worried",/^(?:я (?:очень |правда |сильно )?(?:переживаю|волнуюсь|боюсь)|мне (?:очень )?тревожно)(?=$|[\s,.!;])/iu],
 ["tired",/^(?:я (?:очень |совсем |сильно )?(?:устал|вымотался)|я без сил)(?=$|[\s,.!;])/iu],
 ["glad",/^(?:я (?:очень |правда )?рад|мне (?:очень )?приятно)(?=$|[\s,.!;])/iu],
 ["relieved",/^(?:мне (?:уже |намного )?стало легче|я (?:немного |наконец )?выдохнул)(?=$|[\s,.!;])/iu],
];
const stamp=n=>Number.isSafeInteger(n)&&n>=0;
const key=(...bits)=>createHash("sha256").update(JSON.stringify(bits)).digest("hex").slice(0,24);
const type=r=>Object.hasOwn(opening,r?.kind);
const valid=r=>/^[a-f0-9]{24}$/u.test(r?.id)&&stamp(r.at)&&type(r)&&
 [null,"declined","superseded","queued"].includes(r.state)&&(r.state!=="queued"||stamp(r.queuedAt));
function rows(world,worldId){
 const raw=world?.[field];
 if(raw==null)return [];
 if(raw.worldId!==worldId||!Array.isArray(raw.items)||raw.items.length>MAX||
   raw.items.some(r=>!valid(r))||!Array.isArray(raw.inputs)||raw.inputs.length>2*MAX||
   raw.inputs.some(x=>!/^[a-f0-9]{24}$/u.test(x)))return null;
 return raw.items;
}
const put=(world,worldId,items,inputs)=>({...world,[field]:{worldId,items,inputs}});
const cancel=(world,worldId,items)=>{
 const old=world?.[sofiaPhoneUpdateField];
 if(old?.worldId!==worldId||!Array.isArray(old.items))return world;
 const blocked=new Set(items.map(x=>"confidence:"+x.id));
 const next=old.items.filter(x=>x.heardAt!==null||!blocked.has(x.key));
 return next.length===old.items.length?world:{...world,[sofiaPhoneUpdateField]:{...old,items:next}};
};
export function classifySofiaConfidence(input){
 const text=playerSpeechOnly(String(input??"")).trim();
 if(!text||text.length>700||/^\s*[«"“„]|^(?:скажи|представь|допустим|если|например)\b/iu.test(text))return null;
 if(/(?:^|[\s,.!;])(?:не (?:хочу|буду) (?:об этом говорить|это обсуждать|говорить об этом|говорить на эту тему|обсуждать это)|не (?:спрашивай|поднимай) (?:об этом|про это|эту тему)|давай (?:не будем (?:об этом|это обсуждать|говорить об этом)|сменим тему)|оставь (?:это|эту тему))(?=$|[\s,.!;])/iu.test(text))return "declined";
 const first=text.replace(/^(?:софия|соня|софа|соф),\s*/iu,"").split(/[.!?;](?:\s|$)/u)[0].trim();
 if(first.includes("?")||text.endsWith("?")||/[«»"“”]/u.test(first))return null;
 return rules.find(([,pattern])=>pattern.test(first))?.[0]??null;
}
export function readSofiaCallConfidence(transcript){
 if(!Array.isArray(transcript))return null;
 let result=null,spokenBySofia=false;
 for(const turn of transcript){
  if(turn?.speaker_type==="character"&&String(turn.character_id)===citySofiaId&&String(turn.content??"").trim()){
   spokenBySofia=true;
   if(result&&!result.responded)result={...result,responded:true};
  }else if(turn?.speaker_type==="user"){
   const kind=classifySofiaConfidence(turn.content);
   if(kind)result={kind,responded:kind==="declined"&&spokenBySofia};
  }
 }
 return result?.responded?result.kind:null;
}
export function rememberSofiaConfidence({world,worldId,cityMs,actorId,sourceId,channel,kind}){
 if(!worldId||!stamp(cityMs)||actorId!==citySofiaId||!["home","call"].includes(channel)||
  typeof sourceId!=="string"||!sourceId||sourceId.length>128||
  !(kind==="declined"||Object.hasOwn(opening,kind)))return world;
 const previous=rows(world,worldId);
 const source=key(worldId,channel,sourceId);
 if(!previous)return world;
 const inputs=world?.[field]?.inputs??[];
 if(inputs.includes(source)||previous.some(r=>r.id===source||r.at>cityMs))return world;
 const open=previous.filter(r=>r.state===null||r.state==="queued");
 if(kind==="declined"&&!open.length)return put(world,worldId,previous,[...inputs,source].slice(-2*MAX));
 const replaced=previous.map(r=>open.includes(r)?{...r,state:kind==="declined"?"declined":"superseded"}:r);
 if(kind!=="declined")replaced.push({id:source,kind,at:cityMs,channel,state:null});
 return put(cancel(world,worldId,open),worldId,replaced.slice(-MAX),[...inputs,source].slice(-2*MAX));
}
function pick({world,worldId,cityMs}){
 const clock=readCityClock(world?.city_clock);
 if(!clock||clock.paused||world.city_clock?.manualPause===true||cityClockPending(world)||
   world.pending_incoming_call||world?.per_character?.[citySofiaId]?.living_world_vacation_id||!stamp(cityMs))return null;
 const items=rows(world,worldId);
 if(!items||items.some(x=>stamp(x.queuedAt)&&x.queuedAt<=cityMs&&cityMs-x.queuedAt<48*H))return null;
 const r=items.at(-1);
 return r?.state===null&&cityMs-r.at>=18*H&&cityMs-r.at<=72*H?r:null;
}
export const sofiaConfidenceDue=args=>Boolean(pick(args));
export function advanceSofiaConfidence(args){
 const {world,worldId,cityMs}=args,r=pick(args);
 if(!r)return world;
 const next=enqueueSofiaPhoneUpdate({world,worldId,cityMs,key:"confidence:"+r.id,text:opening[r.kind],ttl:26*H});
 if(next===world)return world;
 return put(next,worldId,rows(world,worldId).map(x=>x.id===r.id?{...x,state:"queued",queuedAt:cityMs}:x),world[field].inputs);
}
export function formatSofiaConfidenceMemory({world,worldId,actorId,cityMs}){
 if(actorId!==citySofiaId||!stamp(cityMs))return "";
 const r=(rows(world,worldId)??[]).filter(x=>x.at<=cityMs).at(-1);
 if(!r)return "";
 if(r.state==="declined")return "Личное, только для Софии: Макс попросил не продолжать эту тему. Не поднимай её снова и не передавай другим. Отвечай только если он сам к ней вернулся.";
 return "Личное, только для Софии: Макс "+labels[r.kind]+(r.channel==="call"?" в вашем звонке.":" в разговоре наедине дома.")+
  " Это его слова о том моменте, не вывод о том, что он чувствует сейчас. Не передавай другим, не выдумывай подробности и не повторяй вопрос первой в каждой сцене.";
}
