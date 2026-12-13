import {citySocialCommentRows} from "./city-social-comments.js";
import {createHash} from "node:crypto";
import {citySofiaId} from "./city-sofia-wardrobe.js";

const H=3_600_000;
const digest=(...bits)=>createHash("sha256").update(JSON.stringify(bits)).digest("hex").slice(0,32);
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const tone=/^[a-f0-9]{32}$/u;
const stamp=n=>Number.isSafeInteger(n)&&n>=0;
const topics=Object.freeze({
 book:{label:"книги и книжные фотографии",place:"книжный уголок в торговом центре"},
 park:{label:"прогулки в парке",place:"парк"},
 cafe:{label:"одежда для кафе",place:"кафе"},
 gym:{label:"спортивные образы",place:"зал"},
 waterfront:{label:"образы для набережной",place:"набережная"},
});
export const sofiaPublishedPhotoId=({worldId,entry,copy,actorId=citySofiaId})=>copy.draft?
 digest(worldId,actorId,"special",entry.scene):
 copy.editorial?digest(worldId,actorId,"wardrobe-note",entry.scene):
 copy.mature?digest(worldId,actorId,"night-photo",entry.scene):digest(worldId,entry.arrivalId,actorId);

// Only public engagement on Sofia's real published photos can inform her
// public life. An unseen, private or civic thread never implies friendship
// or attraction. Do not copy raw comments or arbitrary subject names here.
export function readSofiaPhotoInterest({world,worldId,photos,cityMs}={}){
 if(typeof worldId!=="string"||!worldId||!stamp(cityMs)||!Array.isArray(photos))return [];
 const npc=world?.city_social_resident_comments,user=world?.city_social_comments,likes=world?.city_social_likes;
 const rows=(ledger,limit)=>ledger?.version===1&&ledger.worldId===worldId&&Array.isArray(ledger.items)&&ledger.items.length<=limit?ledger.items:[];
 const npcRows=rows(npc,192),userRows=citySocialCommentRows(user,worldId)??[];
 const liked=new Set(likes?.version===1&&Array.isArray(likes.ids)&&likes.ids.length<=160?likes.ids.filter(id=>typeof id==="string"&&tone.test(id)):[]);
 return photos.filter(p=>p&&tone.test(p.id)&&Object.hasOwn(topics,p.topic)&&stamp(p.at)&&p.at<=cityMs&&cityMs-p.at<=96*H).slice(-16).map(p=>{
   const readers=new Set(npcRows.filter(c=>c?.mode==="public"&&c.postId===p.id&&!c.replyTo&&uuid.test(c.actorId||"")&&c.actorId!==citySofiaId&&stamp(c.at)&&c.at>=p.at&&c.at<=cityMs).map(c=>c.actorId));
   const maxCommented=userRows.some(c=>c?.mode==="public"&&c.postId===p.id&&typeof c.text==="string"&&c.text.trim());
   const score=Math.min(3,readers.size)+Number(liked.has(p.id))+Number(maxCommented);
   return {topic:p.topic,at:p.at,score};
 }).filter(x=>x.score>=2).sort((a,b)=>b.score-a.score||b.at-a.at);
}

export function formatSofiaPhotoInterest({world,worldId,photos,cityMs,actorId}={}){
 if(actorId!==citySofiaId)return "";
 const interest=readSofiaPhotoInterest({world,worldId,photos,cityMs})[0];
 if(!interest)return "";
 const topic=topics[interest.topic];
 return "ЛЕНТА СОФИИ: под твоей публичной публикацией про "+topic.label+" появился живой отклик. Можно захотеть вернуться к этой теме, выбрать для будущего визита "+topic.place+" или обсудить это с близким человеком. Это возможный личный интерес, не решение, не обязательство, не подтверждение встречи и не признак влечения.";
}
