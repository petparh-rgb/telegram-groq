import {CITY_NEW_YEAR_FRIENDS} from "../night-club.js";
import {citySofiaId} from "../city-sofia-wardrobe.js";

const ids=[...CITY_NEW_YEAR_FRIENDS].sort();
const key=v=>typeof v==="string"&&/^[a-z0-9-]{1,80}$/iu.test(v);
const subject=/(?:повторн[а-яё]*|второй|дополнительн[а-яё]*)\s+(?:праздничн[а-яё]*\s+)?(?:вечер|встреч)|(?:вечер|встреч)[^.!?]{0,20}повтор/iu;
const follows=/^(?:(?:а|ну)\s+)?(?:о ч[её]м (?:вы )?говорили|что (?:было дальше|сказал[аи]?|ответил[аи]?|тебе запомнилось)|расскажи (?:подробнее|ещ[её])|и что дальше)[^.*]{0,60}[?.!]?$/iu;
const safeText=x=>typeof x==="string"&&x.trim().length>=20&&x.trim().length<=1000&&!/[\p{L}]+:\s*$/u.test(x)&&!/[\x00-\x09\x0b-\x1f]/u.test(x)?x.trim():"";
const exact=got=>Array.isArray(got)&&got.length===ids.length&&[...got].sort().every((id,i)=>id===ids[i]);
export async function makeEncoreRetelling({db,world,worldId,actorId,question,previous=[],complete}={}){
 const q=String(question||"").trim();
 const anchored=subject.test(q);
 const turns=Array.isArray(previous)?previous.filter(row=>row?.speaker_type==="user").map(row=>String(row.content||"")):[];
 const inThread=[...turns].reverse().find(line=>!follows.test(line.trim()));
 if(!q||q.includes("*")||!ids.includes(actorId)||(!anchored&&!(follows.test(q)&&subject.test(inThread||""))))return null;
 const plan=world?.city_holiday_encore;
 if(!key(worldId)||plan?.worldId!==worldId||!exact(plan.participantIds)||!(/^[a-f0-9]{32}$/u.test(plan.planId??"")))return null;
 const marker="[city_canon:"+plan.planId+"]";
 const base=await db("character_long_term_memories",{character_id:"in.("+ids.join(",")+")",
   memory:"like."+marker+"*",select:"character_id,memory",limit:"8"});
 if(!exact([...new Set((Array.isArray(base)?base:[]).filter(row=>row?.memory?.startsWith(marker+" ")).map(row=>row.character_id))]))return null;
 const eventPrefix="city-encore-retelling:"+worldId+":"+plan.planId+":";
 const existing=await db("bot_world_events",{world_id:"eq."+worldId,event_key:"like."+eventPrefix+"*",
   known_by:"cs."+JSON.stringify([actorId]),select:"event_key,description,known_by",order:"occurred_at.desc,id.desc",limit:"16"});
 const saved=(Array.isArray(existing)?existing:[]).filter(row=>row?.event_key?.startsWith(eventPrefix)&&exact(row.known_by)).reverse();
 const prior=saved.map(row=>String(row.description||"").slice(0,1150));
 const date=new Date(plan.startsAt);
 if(!Number.isFinite(date.getTime()))return null;
 const day=new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"long",timeZone:"UTC"}).format(date);
 const fact="На повторном вечере "+day+" в лаунже ночного клуба были София, Алина, Артём и Роман.";
 if(actorId!==citySofiaId)return {text:prior.length?prior.at(-1):fact};
 if(!/расскаж|как\s+прош|что\s+(?:там\s+)?бы|о\s+ч[её]м|что\s+сказал|что\s+ответил|дальше|запомнилось/iu.test(q))return {text:fact};
 if(typeof complete!=="function")return {text:fact};
 const text=safeText(await complete({q,fact,prior}));
 if(!text)return {text:"Встреча была, но я сейчас не могу рассказать о ней подробнее."};
 return {
   text,worldId,
   async remember({savedMessage,callId}={}){
     if(!key(callId)||!key(String(savedMessage?.id??""))||savedMessage.call_id!==callId||
       savedMessage.character_id!==actorId||savedMessage.speaker_type!=="character"||savedMessage.content!==text||
       !Number.isFinite(Date.parse(savedMessage.created_at)))return false;
     const eventKey=eventPrefix+savedMessage.id;
     const row={world_id:worldId,event_key:eventKey,event_type:"offscreen",occurred_at:savedMessage.created_at,
       description:"София рассказала Максу о повторном вечере "+day+": «"+text+"»",
       participant_ids:ids,known_by:ids,importance:4};
     const rows=await db("bot_world_events",{on_conflict:"event_key"},"POST",row,"resolution=ignore-duplicates,return=representation");
     if(Array.isArray(rows)&&rows.some(x=>x.event_key===eventKey))return true;
     const old=await db("bot_world_events",{world_id:"eq."+worldId,event_key:"eq."+eventKey,select:"event_key,known_by,description",limit:"1"});
     return Array.isArray(old)&&old.some(x=>x.event_key===eventKey&&exact(x.known_by)&&x.description===row.description);
   },
 };
}
