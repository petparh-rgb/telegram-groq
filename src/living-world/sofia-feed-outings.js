import {citySofiaId} from "../city-sofia-wardrobe.js";
import {readSofiaPublicPhotoTopics} from "../city-sofia-photo-posts.js";

const H=3_600_000, MAX=20;
const token=/^[a-f0-9]{32}$/u;
const stamp=n=>Number.isSafeInteger(n)&&n>=0;
const topics=Object.freeze({
 book:{options:["cafe"],invite:"Продолжим разговор про книги за кофе? Мне правда интересно, что ты сейчас читаешь."},
 park:{options:["park","waterfront","cafe"],invite:"Мы так и не договорили под фото. Как насчёт выбраться вместе, когда обе свободны?"},
 cafe:{options:["cafe"],invite:"Под фото уже столько разговоров про кафе. Может, увидимся и спокойно поболтаем?"},
 gym:{options:["gym","park"],invite:"После разговора под фото захотелось выбраться не одной. Тебе подходит?"},
 waterfront:{options:["waterfront","park","cafe"],invite:"Продолжим разговор не в комментариях? Хочу выбраться из дома на пару часов."},
});
export function readSofiaFeedOutings(world,worldId){
 const raw=world?.city_sofia_feed_outings;
 if(raw==null)return [];
 if(raw.version!==1||raw.worldId!==worldId||!Array.isArray(raw.items)||raw.items.length>MAX||
    raw.items.some(x=>!x||!token.test(x.replyId||"")||!token.test(x.planId||"")||!Object.hasOwn(topics,x.topic)||!stamp(x.at))||
    new Set(raw.items.map(x=>x.replyId)).size!==raw.items.length)return null;
 return raw.items;
}

export function recordSofiaFeedOuting(world,worldId,followup,planId,cityMs){
 const rows=readSofiaFeedOutings(world,worldId);
 if(!rows||!token.test(planId||"")||!token.test(followup?.replyId||"")||!Object.hasOwn(topics,followup?.topic)||
    !stamp(cityMs)||rows.some(x=>x.replyId===followup.replyId))return world;
 return {...world,city_sofia_feed_outings:{version:1,worldId,
  items:[...rows.filter(x=>x.at<=cityMs&&cityMs-x.at<30*24*H),{replyId:followup.replyId,planId,topic:followup.topic,at:cityMs}].slice(-MAX)}};
}

export function chooseSofiaFeedFollowup({world,worldId,friends,cityMs,blocked=[]}){
 const used=readSofiaFeedOutings(world,worldId), comments=world?.city_social_resident_comments;
 if(!used||!stamp(cityMs)||!Array.isArray(friends)||comments?.version!==1||comments.worldId!==worldId||
    !Array.isArray(comments.items)||comments.items.length>192)return null;
 const blockedIds=new Set(blocked);
 if(blockedIds.has(citySofiaId))return null;
 const state=world?.per_character?.[citySofiaId];
 if(/устал|измотан|нездоров|приболел|не хочет общаться|хочет побыть одн/iu.test(String(state?.current_mood||"")))return null;
 const posts=new Map(readSofiaPublicPhotoTopics(world,worldId,cityMs).filter(p=>Object.hasOwn(topics,p.topic)).map(p=>[p.id,p]));
 const publicRows=comments.items.filter(c=>c?.mode==="public"&&posts.has(c.postId)&&token.test(c.id||"")&&stamp(c.at)&&
  c.at>=posts.get(c.postId).at&&c.at<=cityMs);
 for(const reply of publicRows.filter(c=>c.actorId===citySofiaId&&token.test(c.replyTo||"")&&
   cityMs-c.at>=H/2&&cityMs-c.at<=96*H&&!used.some(x=>x.replyId===c.id)).sort((a,b)=>b.at-a.at)){
   const parent=publicRows.find(c=>c.id===reply.replyTo&&c.postId===reply.postId&&!c.replyTo&&c.at<reply.at);
   if(!parent||blockedIds.has(parent.actorId))continue;
   const friend=friends.find(f=>f.sofiaId===citySofiaId&&f.friendId===parent.actorId);
   if(!friend)continue;
   const topic=posts.get(reply.postId).topic,data=topics[topic];
   const options=data.options.filter(loc=>friend.places.some(([id])=>id===loc));
   if(options.length)return {friendId:friend.friendId,preferredPlaces:options,topic,replyId:reply.id,text:data.invite};
 }
 return null;
}
