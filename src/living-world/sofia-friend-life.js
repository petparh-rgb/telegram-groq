import {appendResidentInvitationMessages} from "./resident-invitation-messages.js";
import {appendCityText} from "../city-text-inbox.js";
import {chooseSofiaFeedFollowup,recordSofiaFeedOuting,readSofiaFeedOutings} from "./sofia-feed-outings.js";
import {isDeepStrictEqual} from "node:util";
import {getCityLocation,formatCityClock} from "../city-navigation.js";
import {cityClockPending,readCityClock,cityTimeAt} from "../city-clock.js";
import {groupPlanId,normalizePublicGroupPlan} from "../city-group-plans.js";
import {readConfirmedPlanPresence} from "./live-activity.js";
import {advancePublicInvitations,isAgreedPublicPlan} from "./public-invitations-bridge.js";
import {publicAppointmentDecision,publicAppointmentObservationTimes} from "./public-appointment-lifecycle.js";
import {proposeSofiaFriendOuting,resolveSofiaFriends,sofiaFriendOptions} from "./sofia-friends.js";

const H=3_600_000, M=60_000,D=24*H, MAX=32;
const byIds=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every(id=>b.includes(id))&&new Set(a).size===a.length&&new Set(b).size===b.length;
const samePair=(f,row)=>byIds([f.sofiaId,f.friendId],[row?.hostId,row?.guestId]);
const timestamp=raw=>typeof raw==="string"?Date.parse(raw):NaN;
const knowsActivities={coffee:"кофе",walk:"прогулка",meal:"ужин",shopping:"покупки",workout:"тренировка"};

export function readSofiaFriendOutcomes({world,worldId,characters,cityMs}={}){
 const friends=resolveSofiaFriends(characters),ledger=world?.sofia_friendship_outcomes;
 if(!ledger||ledger.worldId!==worldId||!Array.isArray(ledger.items)||ledger.items.length>MAX)return [];
 const items=new Map();
 for(const r of ledger.items){
  if(!friends.some(f=>samePair(f,r)&&f.places.some(([loc,activity])=>loc===r.locationId&&activity===r.activity))||
     !/^[a-f0-9]{32}$/u.test(r.planId||"")||!Number.isSafeInteger(r.at)||r.at>cityMs||cityMs-r.at>14*D||
     !["met","waited"].includes(r.status)||r.status==="waited"&&![r.hostId,r.guestId].includes(r.arrivedId))continue;
  if(!items.has(r.planId))items.set(r.planId,r);
 }
 return [...items.values()].sort((a,b)=>a.at-b.at||a.planId.localeCompare(b.planId));
}

function matchingPlan(row,characters,friend,cityMs){
 const start=timestamp(row?.plan?.starts_at),end=timestamp(row?.plan?.ends_at),created=timestamp(row?.createdAt);
 if(!Number.isFinite(start)||!Number.isFinite(end)||!Number.isFinite(created)||created>cityMs||start<created||
   !friend.places.some(([loc,activity])=>loc===row.plan.location_id&&activity===row.plan.activity))return null;
 const plan=normalizePublicGroupPlan(row.plan,characters,new Date(created),{checkSchedule:false});
 return plan&&byIds(plan.participant_ids,[row.hostId,row.guestId])&&groupPlanId(plan)===row.id?plan:null;
}

// A due inbox is allowed one rules-only pass ahead of a background AI call.
export function sofiaFriendInboxDue(world,cityMs){
 const rows=world?.living_world_public_invitations?.items;
 return Array.isArray(rows)&&rows.length<=48&&rows.some(r=>r?.status==="pending"&&
   (cityMs>=timestamp(r.createdAt)+30*M||cityMs>=timestamp(r.plan?.starts_at)));
}

export function advanceSofiaFriendLife({world,worldId,characters,realMs,cityMs,allowNegotiate=true,allowPropose=allowNegotiate}={}){
 const no={changed:false,world};
 if(!worldId||!world||!Number.isSafeInteger(cityMs)||!Number.isSafeInteger(realMs)||
    world.pending_incoming_call||cityClockPending(world)||readCityClock(world.city_clock)?.paused)return no;
 const friends=resolveSofiaFriends(characters);
 if(!friends.length)return no;
 const rows=world.living_world_public_invitations?.items??[];
 if(!Array.isArray(rows)||rows.length>48)return no;
 const outcomes=readSofiaFriendOutcomes({world,worldId,characters,cityMs});
 const byPlan=new Set(outcomes.map(row=>row.planId)),fresh=[];
 const responses=[],elapsed=[];
 const movements=Array.isArray(world.living_world_execution?.journal)?world.living_world_execution.journal.slice(-128):[];
 for(const row of rows){
  const pair=friends.find(f=>samePair(f,row));
  if(!pair)continue;
  const plan=matchingPlan(row,characters,pair,cityMs);
  if(!plan)continue;
  const start=timestamp(plan.starts_at),end=timestamp(plan.ends_at);
  if(["pending","expired"].includes(row.status)&&start<=cityMs&&cityMs-start<=36*H)
   elapsed.push({row,pair,start});
  const response=allowNegotiate&&publicAppointmentDecision(world,row,cityMs);
  if(response)responses.push(response);
  if(row.status!=="accepted"||!isAgreedPublicPlan(world,plan,cityMs)||end>cityMs||cityMs-end>2*H||byPlan.has(row.id))continue;
  const together=readConfirmedPlanPresence({worldId,world,plans:[plan],realMs,cityMs})[0];
  const base={planId:row.id,hostId:row.hostId,guestId:row.guestId,locationId:plan.location_id,activity:plan.activity,at:end,recordedAt:realMs};
  if(together)fresh.push({...base,status:"met"});
  else{
   const arrivals=new Set(movements.filter(e=>e?.worldId===worldId&&
     e.type==="arrive"&&plan.participant_ids.includes(e.actorId)&&e.locationId===plan.location_id&&
     Number.isSafeInteger(e.revision)&&e.id==="lw-"+e.revision&&/^lw-[1-9]\d{0,15}$/u.test(e.tripId||"")&&
     Array.isArray(e.knownBy)&&e.knownBy.length===1&&e.knownBy[0]===e.actorId&&
     Number.isFinite(timestamp(e.recordedAt))&&timestamp(e.recordedAt)<=realMs&&e.cityMs>=start&&e.cityMs<end).map(e=>e.actorId));
   // One recorded arrival is not evidence that the partner deliberately
   // skipped. This is a private prompt to ask what happened, not an accusation.
   if(arrivals.size===1)fresh.push({...base,status:"waited",arrivedId:[...arrivals][0]});
  }
 }
 if(!allowNegotiate&&!fresh.length)return no;
 const nextOutcomes=[...outcomes,...fresh].sort((a,b)=>a.at-b.at).slice(-MAX);
 const blocked=Object.entries(world.per_character||{}).filter(([,p])=>p?.living_world_vacation_id).map(([id])=>id);
 let patch=fresh.length?{sofia_friendship_outcomes:{worldId,items:nextOutcomes}}:{};
 if(allowNegotiate){
  const now=new Date(cityMs);
  const retry=allowPropose?elapsed.sort((a,b)=>b.start-a.start).find(({row,pair,start})=>
   // Never retry a refusal or restart a chain of elapsed invitations.
   !rows.some(other=>other.id!==row.id&&samePair(pair,other)&&
     (timestamp(other.createdAt)>=timestamp(row.createdAt)||
      ["pending","expired"].includes(other.status)&&timestamp(other.plan?.starts_at)>=start-3*D)))?.row:null;
  const followup=allowPropose&&!retry?chooseSofiaFeedFollowup({world,worldId,friends,cityMs,blocked}):null;
  const args={world,characters,now,invitationLedger:world.living_world_public_invitations,
    plans:world.public_group_plans,friendOutcomes:nextOutcomes,occupiedIds:blocked};
  const fromFeed=followup?proposeSofiaFriendOuting({...args,feedFollowup:followup}):[];
  // A real conversation in Sofia's public comments can take the place
  // of her routine next outing, but never bypass availability or consent.
  const resent=retry?proposeSofiaFriendOuting({...args,retryInvite:retry}):[];
  const proposals=resent.length?resent:fromFeed.length?fromFeed:allowPropose&&!retry?proposeSofiaFriendOuting(args):[];
  if(proposals.length||responses.length||sofiaFriendInboxDue(world,cityMs)&&rows.some(r=>r.status==="pending"&&timestamp(r.plan?.starts_at)<=cityMs)){
   // Observe outcomes before pruning ended agreements; mutations only move
   // proposals or responses through the existing canonical plan ledger.
   const result=advancePublicInvitations({world,
    proposals,responses,characters,now,occupiedIds:[]});
   if(result.valid&&!isDeepStrictEqual(result.ledger,world.living_world_public_invitations)){
    patch={...patch,living_world_public_invitations:result.ledger,public_group_plans:result.plans};
    for(const response of responses){
     const reply=result.ledger.items.find(r=>r.id===response.invitation_id&&r.status===(response.decision==="accept"?"accepted":"declined"));
     if(!reply)continue;
     const prior=patch.city_text_inbox?{...world,city_text_inbox:patch.city_text_inbox}:world;
     const text=reply.status==="accepted"
      ?"Да, мне подходит. Увидимся в «"+getCityLocation(reply.plan.location_id).name+"» в "+formatCityClock(new Date(reply.plan.starts_at))+" (время города)."
      :"В этот раз не получится. Спасибо, что позвала.";
     const message=appendCityText({world:prior,worldId,roster:characters,senderId:reply.guestId,recipientId:reply.hostId,text,
       eventKey:"sofia-friend-response:"+reply.id,cityMs});
     if(message!==prior)patch.city_text_inbox=message.city_text_inbox;
    }
    if(proposals.length&&!resent.length&&!fromFeed.length){
     const prior={...world,...patch};
     const message=appendResidentInvitationMessages({world:prior,worldId,roster:characters,cityMs,
       before:world.living_world_public_invitations,after:result.ledger,includeResponses:false});
     if(message!==prior)patch.city_text_inbox=message.city_text_inbox;
    }
    if(resent.length){
     const sent=resent[0],replacement=result.ledger.items.find(r=>r.status==="pending"&&r.hostId===sent.host_id&&r.guestId===sent.guest_id&&r.plan.starts_at===sent.starts_at&&r.plan.location_id===sent.location_id);
     if(replacement&&!rows.some(r=>r.id===replacement.id)){
      const feed=readSofiaFeedOutings(world,worldId);
      if(feed?.some(x=>x.planId===retry.id))patch.city_sofia_feed_outings={...world.city_sofia_feed_outings,
       items:feed.map(x=>x.planId===retry.id?{...x,planId:replacement.id}:x)};
      const place=getCityLocation(replacement.plan.location_id).name;
      const prior=patch.city_text_inbox?{...world,city_text_inbox:patch.city_text_inbox}:world;
      const message=appendCityText({world:prior,worldId,roster:characters,senderId:replacement.hostId,recipientId:replacement.guestId,
        text:"На прошлое время мы так и не договорились. Как тебе «"+place+"» в "+formatCityClock(new Date(replacement.plan.starts_at))+" (время города)?",
        eventKey:"sofia-friend-reoffer:"+retry.id,cityMs});
      if(message!==prior)patch.city_text_inbox=message.city_text_inbox;
     }
    }
    if(fromFeed.length){
     const sent=fromFeed[0], row=result.ledger.items.find(r=>r.status==="pending"&&r.hostId===sent.host_id&&r.guestId===sent.guest_id&&
       r.plan.starts_at===sent.starts_at&&r.plan.location_id===sent.location_id&&!rows.some(old=>old.id===r.id));
     if(row){
      const prior=patch.city_text_inbox?{...world,city_text_inbox:patch.city_text_inbox}:world;
      const recorded=recordSofiaFeedOuting(prior,worldId,followup,row.id,cityMs);
      if(recorded!==prior){
       const place=getCityLocation(row.plan.location_id).name;
       const text=followup.text+" Предлагаю «"+place+"», в "+formatCityClock(new Date(row.plan.starts_at))+" (время города).";
       const withMessage=appendCityText({world:recorded,worldId,roster:characters,senderId:row.hostId,recipientId:row.guestId,
         text,eventKey:"sofia-feed-outing:"+followup.replyId,cityMs});
       patch.city_sofia_feed_outings=recorded.city_sofia_feed_outings;
       if(withMessage!==recorded)patch.city_text_inbox=withMessage.city_text_inbox;
      }
     }
    }
   }
  }
 }
 if(!Object.keys(patch).length)return no;
 return {changed:true,world:{...world,...patch}};
}

export function formatSofiaFriendConsequences({world,worldId,characters,actorId,cityMs}={}){
 const outcomes=readSofiaFriendOutcomes({world,worldId,characters,cityMs});
 if(!outcomes.length)return "";
 const names=new Map(characters.map(c=>[String(c.id),String(c.name||"").slice(0,55)]));
 const lines=[];
 const origins=new Set((readSofiaFeedOutings(world,worldId)||[]).filter(x=>x.at<=cityMs).map(x=>x.planId));
 for(const f of resolveSofiaFriends(characters).filter(f=>[f.sofiaId,f.friendId].includes(String(actorId)))){
  const friendName=names.get(f.sofiaId===String(actorId)?f.friendId:f.sofiaId);
  const own=outcomes.filter(row=>samePair(f,row)&&(row.status==="met"||row.arrivedId===String(actorId)));
  for(const item of own.slice(-2)){
   const place=getCityLocation(item.locationId).name;
   lines.push(item.status==="met"?friendName+": вы обе действительно были вместе в локации «"+place+ "» по договорённости."+(origins.has(item.planId)?" Идея встречи возникла после разговора под фото Софии.":"")+" Содержание разговора бери только из отдельной записи.":
    "Ты пришла в «"+place+"» по договорённости с "+friendName+", но совместное присутствие не подтверждено. Если уместно, можешь спросить, что случилось; не обвиняй её и не выдумывай причину.");
  }
  const favorite=sofiaFriendOptions(f,own)[0]?.[1];
  if(favorite&&own.filter(row=>row.status==="met"&&row.activity===favorite).length>=2)
   lines.push("С "+friendName+" уже несколько раз получилось встретиться: "+knowsActivities[favorite]+". Можешь снова предложить это занятие, если обе свободны.");
 }
 return lines.length?"ДЕЙСТВИТЕЛЬНЫЕ ПОСЛЕДСТВИЯ ДРУЖЕСКИХ ПЛАНОВ (личный контекст):\n"+lines.join("\n"):"";
}


// Max can see outcomes of ordinary public agreements, not either person's
// private reaction or a claim that the absent person deliberately missed it.
export function projectSofiaFriendCityEvents({world,worldId,characters,realMs=Date.now(),activity=[]}){
 if(!Number.isSafeInteger(realMs)||!Array.isArray(characters))return [];
 const cityMs=cityTimeAt(readCityClock(world?.city_clock),realMs).getTime();
 const names=new Map(characters.map(c=>[String(c.id),String(c.name||"").replace(/[\r\n]+/gu," ").slice(0,55)]));
 const outcomes=readSofiaFriendOutcomes({world,worldId,characters,cityMs})
  .filter(e=>Number.isSafeInteger(e.recordedAt)&&e.recordedAt<=realMs&&cityMs-e.at<=D)
  .slice(-4);
 if(!outcomes.length)return [];
 const observed=publicAppointmentObservationTimes({world,worldId,characters,realMs,cityMs},outcomes);
 return outcomes.map(e=>{
   // The ordinary journal may already contain the very same observation.
   if(activity.some(row=>row.id==="presence-"+e.planId))return null;
   const where=getCityLocation(e.locationId);
   if(!where||where.private||!names.get(e.hostId)||!names.get(e.guestId))return null;
   const parties=names.get(e.hostId)+" и "+names.get(e.guestId);
   const at=observed.get(e.planId);
   if(e.status==="met"&&at==null)return null;
   const result=e.status==="met"?"совместное присутствие подтверждено":"совместное присутствие не подтверждено";
   return {id:"friend-result-"+e.planId,at:e.recordedAt,
    text:formatCityClock(new Date(at??e.at))+" (игровое) — "+parties+", «"+where.name+"»: "+result+"."};
  }).filter(Boolean);
}
