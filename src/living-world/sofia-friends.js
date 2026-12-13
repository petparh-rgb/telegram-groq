import {playerMeetingReservations} from "../city-player-invitations.js";
import {normalizePublicGroupPlan,mergePublicGroupPlans} from "../city-group-plans.js";
const H=3600000, HALF=H/2;
const profiles=[["алина","Алина","тренировки, кофе и прогулки",[["gym","workout"],["cafe","coffee"],["park","walk"],["waterfront","walk"]]],["виктория","Виктория","кино, покупки и ужины",[["mall","shopping"],["restaurant","meal"],["cafe","coffee"]]]];
const name=p=>String(p?.name||"").trim().toLocaleLowerCase("ru-RU");
const adult=p=>/^[a-zA-Z0-9_-]{1,80}$/.test(String(p?.id??""))&&!["__proto__","constructor","prototype","__player__"].includes(String(p.id))&&/^\d{1,3}$/.test(String(p.age??"").trim())&&Number(p.age)>=18&&Number(p.age)<=120;
export function resolveSofiaFriends(characters){
 if(!Array.isArray(characters))return [];
 const unique=n=>{const rows=characters.filter(p=>name(p)===n);return rows.length===1&&adult(rows[0])?String(rows[0].id):null;};
 const sofiaId=unique("софия");if(!sofiaId)return [];
 return profiles.flatMap(([n,label,interests,places])=>{const friendId=unique(n);return friendId&&friendId!==sofiaId?[{sofiaId,friendId,label,interests,places}]:[];});
}
const pair=(f,r)=>(f.sofiaId===r?.hostId&&f.friendId===r?.guestId)||(f.sofiaId===r?.guestId&&f.friendId===r?.hostId);
export function proposeSofiaFriendOuting({world,characters,now,invitationLedger,plans,friendOutcomes=[],occupiedIds=[],feedFollowup=null,retryInvite=null}={}){
 const at=now?.getTime(),friends=resolveSofiaFriends(characters);if(!Number.isFinite(at)||!friends.length||!Array.isArray(occupiedIds))return [];
 const preferredFriend=retryInvite?friends.find(f=>pair(f,retryInvite)):feedFollowup?friends.find(f=>f.friendId===feedFollowup.friendId):null;
 if(retryInvite&&!preferredFriend)return [];
 const busy=new Set(occupiedIds.map(String));const rows=invitationLedger?.items??[];if(!Array.isArray(rows)||rows.length>48)return [];
 if(rows.some(r=>r.id!==retryInvite?.id&&friends.some(f=>pair(f,r))&&
   (r.status==="pending"&&Date.parse(r.plan?.starts_at)>at||Date.parse(r.createdAt)>=at-36*H&&(!retryInvite||pair(preferredFriend,r)))))return [];
 const reserved=playerMeetingReservations(world,at);
 const current=mergePublicGroupPlans(plans,[],characters,now,{occupiedIds});
 const first=Math.ceil((at+3*H)/HALF)*HALF, cycle=Math.floor(at/(48*H));
 for(let t=first;t+H<=at+24*H;t+=HALF){
  const h=new Date(t).getUTCHours();if(h<11||h>=21)continue;
  const start=new Date(t).toISOString();
  // Route confirmations are separate ticks. Prefer a two-hour window where
  // free schedules allow it; short slots remain usable as a fallback.
  for(const duration of [2*H,H]){
   if(t+duration>at+24*H)continue;
   const end=new Date(t+duration).toISOString();
   for(let n=0;n<(preferredFriend?1:friends.length);n++){
    const f=preferredFriend||friends[(cycle+n)%friends.length];if(busy.has(f.sofiaId)||busy.has(f.friendId))continue;
    if(rows.some(r=>r?.status==="pending"&&r.plan?.starts_at<end&&start<r.plan?.ends_at&&[r.hostId,r.guestId].some(id=>id===f.sofiaId||id===f.friendId)))continue;
    const options=sofiaFriendOptions(f,friendOutcomes,cycle+n);
    const eligible=retryInvite?options.filter(([id,activity])=>id===retryInvite.plan.location_id&&activity===retryInvite.plan.activity)
      :feedFollowup?options.filter(([id])=>feedFollowup.preferredPlaces.includes(id)):options;
    for(const [place,activity] of eligible){
     const p=normalizePublicGroupPlan({participant_ids:[f.sofiaId,f.friendId],location_id:place,activity,starts_at:start,ends_at:end},characters,now);
     if(!p||mergePublicGroupPlans(current,[p],characters,now,{occupiedIds,reserved}).length!==current.length+1)continue;
     const [host_id,guest_id]=retryInvite?[retryInvite.hostId,retryInvite.guestId]:
       preferredFriend||Math.floor(cycle/2)%2?[f.sofiaId,f.friendId]:[f.friendId,f.sofiaId];
     return [{host_id,guest_id,location_id:place,activity,starts_at:start,ends_at:end}];
    }
   }
  }
 }
 return [];
}
// Use only concrete arrivals. Two verified successes can establish a
// recurring activity; a pair of wait-only visits shifts the next invitation.
export function sofiaFriendOptions(friend,outcomes,cycle=0){
 const relevant=(Array.isArray(outcomes)?outcomes:[]).filter(row=>pair(friend,row));
 const ranked=friend.places.map(([loc,activity],index)=>{
   const recent=relevant.filter(row=>row.activity===activity).slice(-3);
   const met=recent.filter(row=>row.status==="met").length;
   const missed=recent.filter(row=>row.status==="waited").length;
   return {entry:[loc,activity],rank:(met>=2?10:0)-(missed>=2?20:0),order:(index-cycle%friend.places.length+friend.places.length)%friend.places.length};
 });
 return ranked.sort((a,b)=>b.rank-a.rank||a.order-b.order).map(row=>row.entry);
}
export function formatSofiaFriendsContext(characters,actorId){
 const id=String(actorId),rows=resolveSofiaFriends(characters).filter(f=>[f.sofiaId,f.friendId].includes(id));if(!rows.length)return "";
 return "ТВОИ ДРУЖЕСКИЕ СВЯЗИ (не записи о событиях): "+rows.map(f=>(f.sofiaId===id?f.label:"София")+" — твоя подруга. Общие интересы: "+f.interests+".").join(" ")+" У каждой свои дела. Не выдумывай встречи, сообщения или секреты подруги.";
}
export function formatSofiaFriendsSimulation(characters){
 const rows=resolveSofiaFriends(characters);if(!rows.length)return "";
 return "ДРУЖБА, НЕ ПРОШЕДШИЕ СОБЫТИЯ: "+rows.map(f=>"София ("+f.sofiaId+") и "+f.label+" ("+f.friendId+") — подруги, общие интересы: "+f.interests).join("; ")+". У каждой свои дела. Они могут писать и приглашать друг друга; гость может отказаться. Не выдумывай состоявшиеся встречи и не передавай секреты автоматически. Не вовлекай Макса без его действий.";
}
