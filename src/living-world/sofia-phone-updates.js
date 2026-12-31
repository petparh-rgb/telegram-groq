import {bankCaseSofiaSeparation} from "./bank-betrayal-case.js";
import {createHash} from "node:crypto";
import {citySofiaId} from "../city-sofia-wardrobe.js";

export const cityPhoneCallsOnly=true;
export const sofiaPhoneUpdateField="city_sofia_phone_updates";
const H=3600000,MAX=24;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
const source=/^(?:career:[a-z0-9_-]{1,60}|municipal:bank-concern|spouse:[a-f0-9]{24}|confidence:[a-f0-9]{24}|sofia-calls:[a-f0-9]{24}|interview:[a-f0-9]{32})$/u;
const time=n=>Number.isSafeInteger(n)&&n>=0;
// Queued updates are spoken as the caller, not as a script about another caller.
export const hasNarratedPhoneHeading=text=>/(?:^|\n)\s*(?:[>*_#-]\s*)*[\p{L}\p{M}][\p{L}\p{M}-]{1,39}(?:\s+[\p{L}\p{M}][\p{L}\p{M}-]{1,39})?\s+(?:звонит|позвонил(?:а)?|говорит|сказал(?:а)?)\s+(?:максу|тебе|по телефону)\s*(?:[:：«"“—–-]|$)/iu.test(String(text??""));
const message=s=>typeof s==="string"&&s.length>0&&s.length<=360&&!/[\x00-\x1f\x7f]/u.test(s)&&!hasNarratedPhoneHeading(s);
function list(world,worldId){
 const l=world?.[sofiaPhoneUpdateField];
 return l?.worldId===worldId&&Array.isArray(l.items)?l.items:[];
}
const put=(world,worldId,items)=>({...world,[sofiaPhoneUpdateField]:{worldId,items}});
function callId(worldId,key){
 const d=createHash("sha256").update(worldId+":"+key+":sofia-phone-update").digest("hex");
 return [d.slice(0,8),d.slice(8,12),d.slice(12,16),d.slice(16,20),d.slice(20,32)].join("-");
}
export function enqueueSofiaPhoneUpdate({world,worldId,key,cityMs,text,ttl=24*H}){
 const items=list(world,worldId);
 if(!worldId||!source.test(key)||!time(cityMs)||!message(text)||!time(ttl)||ttl>72*H||ttl<H||items.some(x=>x.key===key))return world;
 const next={key,id:callId(worldId,key),at:cityMs,expires:cityMs+ttl,text,heardAt:null};
 return put(world,worldId,[...items,next].slice(-MAX));
}
export function selectSofiaPhoneUpdates({world,worldId,cityMs,actorId=citySofiaId}){
 if(actorId!==citySofiaId||!time(cityMs)||world?.city_clock?.paused===true||world?.city_clock?.manualPause===true||
   world?.per_character?.[citySofiaId]?.living_world_vacation_id)return [];
 const separated=bankCaseSofiaSeparation(world,worldId,cityMs);
 return list(world,worldId).filter(x=>(!separated||!x.key?.startsWith("spouse:")&&x.key!=="municipal:bank-concern")&&source.test(x.key)&&x.id===callId(worldId,x.key)&&x.heardAt===null&&
  time(x.at)&&time(x.expires)&&x.at<=cityMs&&cityMs<=x.expires&&message(x.text))
  .sort((a,b)=>Number(b.key.startsWith("municipal:"))-Number(a.key.startsWith("municipal:"))||b.at-a.at||a.id.localeCompare(b.id))
  .slice(0,4).map(x=>({id:x.id,context:"[sofia_city_update:"+x.id+"]\n"+x.text}));
}
export function readSofiaPhoneUpdate(context,actorId){
 if(actorId!==citySofiaId)return null;
 const x=String(context??"").match(/^(?:\[phone_callback\]\s*)?\[sofia_city_update:([a-f0-9-]{36})\]\n([^\r\n]+)$/u);
 return x&&uuid.test(x[1])&&message(x[2])?{id:x[1],opening:x[2]}:null;
}
// Handle persisted legacy payloads without forwarding the invalid opening
// into an LLM prompt or rewriting earlier call history.
export function isInvalidSofiaPhoneUpdateContext(context,actorId){
 return /^(?:\[phone_callback\]\s*)?\[sofia_city_update:/u.test(String(context??""))&&!readSofiaPhoneUpdate(context,actorId);
}
export function sofiaHomeUpdateEventKey(worldId,id){
 return uuid.test(String(id??""))?createHash("sha256").update(worldId+":home-update:"+id).digest("hex"):null;
}
export function pickSofiaHomeUpdate({world,worldId,cityMs,locationId,visitor,isHome}){
 if(!isHome||visitor?.characterId!==citySofiaId||visitor.locationId!==locationId||
   visitor.presenceSource!=="local_confirmed"||visitor.present===false)return null;
 // Home contact can happen with manually paused game time; do not advance it.
 const unpaused=world?.city_clock?.paused||world?.city_clock?.manualPause?
  {...world,city_clock:{...world.city_clock,paused:false,manualPause:false}}:world;
 const candidate=selectSofiaPhoneUpdates({world:unpaused,worldId,cityMs})[0];
 if(!candidate)return null;
 const parsed=readSofiaPhoneUpdate(candidate.context,citySofiaId);
 return parsed?{...candidate,opening:parsed.opening,eventKey:sofiaHomeUpdateEventKey(worldId,candidate.id)}:null;
}
export function markSofiaPhoneUpdateHeard({world,worldId,cityMs,actorId,context,transcript,channel="call"}){
 const marker=readSofiaPhoneUpdate(context,actorId);
 if(!marker||!time(cityMs)||!["call","home"].includes(channel)||!Array.isArray(transcript)||
   !transcript.some(x=>x.speaker_type==="character"&&String(x.content??"").includes(marker.opening)))return world;
 const items=list(world,worldId),found=items.find(x=>x.id===marker.id&&x.id===callId(worldId,x.key));
 if(!found||found.heardAt!==null||found.text!==marker.opening)return world;
 let next=put(world,worldId,items.map(x=>x.id===found.id?{...x,heardAt:cityMs,heardChannel:channel}:x));
 const career=next.city_sofia_career_memory,bank=next.city_municipal_bank;
 if(found.key.startsWith("career:")&&career?.worldId===worldId&&Array.isArray(career.shared))next={...next,
  city_sofia_career_memory:{...career,shared:[...new Set([...career.shared,found.key.slice(7)])].slice(-32)}};
 if(found.key==="municipal:bank-concern"&&bank?.worldId===worldId&&bank.wifeConcern)next={...next,
  city_municipal_bank:{...bank,wifeConcern:{...bank.wifeConcern,heardAt:cityMs,heardChannel:channel}}};
 const spouse=next.city_sofia_spouse_reactions,interviews=next.city_sofia_interview_reactions;
 if(found.key.startsWith("spouse:")&&spouse?.worldId===worldId&&Array.isArray(spouse.items))next={...next,
  city_sofia_spouse_reactions:{...spouse,items:spouse.items.map(r=>r.id===found.key.slice(7)?{...r,sharedAt:cityMs,channel}:r)}};
 if(found.key.startsWith("interview:")&&interviews?.worldId===worldId&&Array.isArray(interviews.items))next={...next,
  city_sofia_interview_reactions:{...interviews,items:interviews.items.map(r=>r.source===found.key.slice(10)?{...r,sharedAt:cityMs,channel}:r)}};
 return next;
}
