import {citySofiaId} from "../city-sofia-wardrobe.js";
import {appendCityText} from "../city-text-inbox.js";

const H=3_600_000, M=60_000, LIMIT=40;
const stamp=n=>Number.isSafeInteger(n)&&n>=0;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const token=/^[a-f0-9]{32}$/u;
const kinds=new Set(["flattered","curious","ignore","boundary"]);
const pressure=/ты (?:обязана|мне должна)|не приму отказ|не отвертишься|не имеешь права отказать|я не отстану|заткнись/iu;
const compliment=/сексуальн|секси|засмотрелся|завис на|не могу отвести взгляд|не мог отвести взгляд|разбудила во мне|вызываешь желание|сводишь (?:меня )?с ума|меня заводишь|хочется увидеть тебя|глаз не отвести|до утра не усну|с таким кадром.*не усну|не помогает уснуть/iu;
const distance=/устал|измотан|раздраж|нет настроения|не хочет общаться|хочет побыть одн|не в настроении/iu;
const maleNames=new Set(["артём","артем","влад","роман","дмитрий","илья","тимур","константин","матвей","андрей","сергей","денис","марк","арсен"]);
const head=p=>String(p?.name||"").trim().toLocaleLowerCase("ru-RU").split(/\s+/u)[0];
const adult=p=>uuid.test(String(p?.id||""))&&/^\d{1,3}$/u.test(String(p?.age??"").trim())&&Number(p.age)>=18&&Number(p.age)<=120;
const man=p=>adult(p)&&head(p)!=="макс"&&(/^(?:м|мужской|мужчина|male|man)$/iu.test(String(p.gender||"").trim())||maleNames.has(head(p)));
const lineOf={
 flattered:"Комплимент был приятен. Если разговор с ним начнётся сам, можешь отвечать чуть теплее, не принимая это за влечение или обещание.",
 curious:"Этот человек тебя заинтриговал. Ты можешь по своему желанию продолжить флирт или общение, но не обещала встречу и не знаешь его намерений за пределами комментария.",
 ignore:"Ты не захотела продолжать флирт. Не обязана разбирать его слова и не ищи повода для знакомства из-за комментария.",
 boundary:"Напор был неприятен. Если он опять настаивает, спокойно обозначь границу или закончи разговор; не превращай давление в романтику.",
};
function read(world,worldId){
 const raw=world?.city_sofia_feed_reactions;
 if(raw==null)return [];
 if(raw.version!==1||raw.worldId!==worldId||!Array.isArray(raw.items)||raw.items.length>LIMIT||
    new Set(raw.items.map(e=>e?.commentId)).size!==raw.items.length||
    raw.items.some(e=>!e||!token.test(e.commentId||"")||!uuid.test(e.actorId||"")||!kinds.has(e.kind)||!stamp(e.at)))return null;
 return raw.items;
}
const isOccupied=(world,id)=>Boolean(world.per_character?.[id]?.living_world_vacation_id||world.per_character?.[id]?.living_world_trip_id);
const genuinePost=(post,mode)=>post?.characterId===citySofiaId&&Boolean(post.scene)&&token.test(post.id||"")&&stamp(post.at)&&
 (post.mature===true)===(mode==="mature");

// Sofia's own one-direction relationship is an input, not a balance to
// update. Unknown, contradictory or stale context defaults to no pursuit.
function chooseReaction({text,actorId,world,relations,rows,cityMs}){
 if(pressure.test(text))return "boundary";
 if(distance.test(String(world.per_character?.[citySofiaId]?.current_mood||"")))return "ignore";
 const prior=rows.filter(x=>x.actorId===actorId&&x.at<=cityMs&&cityMs-x.at<72*H);
 if(prior.some(x=>x.kind==="boundary"))return "ignore";
 const exactly=(Array.isArray(relations)?relations:[]).filter(r=>r?.character_id===citySofiaId&&r.target_character_id===actorId);
 if(exactly.length!==1)return "flattered";
 const {trust,affection,tension,sexual_attraction}=exactly[0];
 const stats=[trust,affection,tension,sexual_attraction];
 if(stats.some(n=>typeof n!=="number"||!Number.isFinite(n)||n<0||n>100))return "flattered";
 if(tension>=60||trust<18)return "ignore";
 // Attention can spark curiosity, but not erase a bad dynamic or
 // manufacture it for an unrelated sender. The action is at most a text.
 if(trust>=38&&affection>=25&&tension<35&&sexual_attraction>=55&&!prior.some(x=>x.kind==="curious"))
   return "curious";
 return "flattered";
}

export function advanceSofiaFeedReactions({world,worldId,roster,cityMs,relations,publicPosts=[],maturePosts=[]}={}){
 const rows=read(world,worldId), comments=world?.city_social_resident_comments;
 if(!worldId||!stamp(cityMs)||!rows||!Array.isArray(roster)||isOccupied(world,citySofiaId)||
    !roster.some(x=>String(x.id)===citySofiaId&&adult(x))||
    comments?.version!==1||comments.worldId!==worldId||!Array.isArray(comments.items)||comments.items.length>192)return world;
 const people=new Map(roster.filter(man).map(x=>[String(x.id),x]));
 const posts=new Map();
 for(const [mode,list] of [["public",publicPosts],["mature",maturePosts]])
   for(const post of list.filter(p=>genuinePost(p,mode)))posts.set(mode+":"+post.id,post);
 const done=new Set(rows.map(r=>r.commentId));
 const source=comments.items.filter(c=>{
   const p=posts.get(c?.mode+":"+c?.postId);
   return p&&!c.replyTo&&!done.has(c.id)&&token.test(c.id||"")&&people.has(c.actorId)&&stamp(c.at)&&
     c.at>=p.at&&c.at<=cityMs-20*M&&cityMs-c.at<=36*H&&typeof c.text==="string"&&c.text.length<=160&&
     (pressure.test(c.text)||compliment.test(c.text));
 }).sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id))[0];
 if(!source)return world;
 const kind=chooseReaction({text:source.text,actorId:source.actorId,world,relations,rows,cityMs});
 let next={...world,city_sofia_feed_reactions:{version:1,worldId,items:[...rows.filter(x=>x.at<=cityMs&&cityMs-x.at<14*24*H),
   {commentId:source.id,actorId:source.actorId,kind,at:cityMs}].slice(-LIMIT)}};
 if(kind==="curious"&&!isOccupied(world,source.actorId)){
   next=appendCityText({world:next,worldId,roster,senderId:citySofiaId,recipientId:source.actorId,
     text:"Твой комментарий я заметила. Ты всем так прямо говоришь или сегодня мне повезло? 🙂",
     eventKey:"sofia-feed-reaction:"+source.id,cityMs});
 }
 return next;
}

export function formatSofiaFeedReactions({world,worldId,roster,actorId,cityMs}={}){
 if(actorId!==citySofiaId||!stamp(cityMs)||!Array.isArray(roster))return "";
 const rows=read(world,worldId);
 if(!rows?.length)return "";
 const names=new Map(roster.filter(man).map(x=>[String(x.id),String(x.name).replace(/[\r\n]/gu," ").slice(0,70)]));
 const latest=new Map();
 for(const item of rows)if(names.has(item.actorId)&&item.at<=cityMs&&cityMs-item.at<=48*H)latest.set(item.actorId,item);
 const lines=[...latest.values()].slice(-3).map(item=>names.get(item.actorId)+": "+lineOf[item.kind]);
 return lines.length?"ЛИЧНАЯ РЕАКЦИЯ СОФИИ НА КОММЕНТАРИИ (знает только София; не событие, не согласие на встречу или близость):\n"+lines.join("\n"):"";
}
