// Ordinary public dialogue attached to an already observed group agreement.
// No additional model call. Only a scoped, bounded transcript is persisted.
import {activityKey,attendanceKey,dialogueKey,dialoguePrefix,meetingEventSaved,recordedActivity} from "./public-meeting-events.js";
import {groupPlanId} from "../city-group-plans.js";
import {findCharacterIdentityConflicts} from "../story-output-guard.js";
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const time=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))?Date.parse(v):NaN;
const sorted=ids=>JSON.stringify([...ids].sort());
const norm=s=>s.normalize("NFKC").toLocaleLowerCase("ru-RU").replace(/[^\p{L}\p{N}]+/gu," ").trim();
const remainingDialogues=(prior,worldId)=>2-[...prior].filter(k=>typeof k==="string"&&k.startsWith(dialogueKey(worldId,""))).length;
function dialogueProof(plan,id,evidence){
 const matches=evidence.filter(e=>e?.plan_id===id);
 const [proof]=matches,at=time(proof?.observed_city_at);
 return matches.length===1&&proof.location_id===plan.location_id&&Array.isArray(proof.participant_ids)&&
  sorted(proof.participant_ids)===sorted(plan.participant_ids)&&at>=time(plan.starts_at)&&at<time(plan.ends_at)?proof:null;
}

// Keep the plan, observation and speaker profiles together when reducing
// the background prompt. An active plan or an already written fact must
// not take the place of an ended appointment awaiting its first narration.
export function compactMeetingContext({worldId,plans,evidence,cityNow,previousEvents}){
 const done=new Set(previousEvents.filter(e=>e.world_id===worldId).map(e=>e.event_key));
 const confirmed=[],selected=[],speakers=new Set(),remaining=remainingDialogues(done,worldId);
 for(const plan of plans){
  if(confirmed.length>=remaining)break;
  if(plan.activity==="interview"||time(plan.ends_at)>cityNow)continue;
  const id=groupPlanId(plan);
  if([activityKey,dialogueKey,attendanceKey].some(makeKey=>done.has(makeKey(worldId,id))))continue;
  const proof=dialogueProof(plan,id,evidence??[]);
  if(!proof||new Set([...speakers,...plan.participant_ids]).size>6)continue;
  for(const actor of plan.participant_ids)speakers.add(actor);
  confirmed.push({plan_id:id,participant_ids:proof.participant_ids,location_id:proof.location_id,observed_city_at:proof.observed_city_at});
  selected.push({...plan,plan_id:id});
 }
 for(const plan of plans){
  if(selected.length>=3)break;
  if(time(plan.ends_at)>cityNow)selected.push({...plan,plan_id:groupPlanId(plan)});
 }
 return {confirmed,plans:selected,speakers};
}

export function buildPublicMeetingDialogueRows({proposals,plans,evidence,characters,occupiedIds=[],worldId,storyId=null,cityStart,cityEnd,realAt,previousEvents=[],effectOccupiedIds=occupiedIds}={}){
 if(!key(worldId)||(storyId!==null&&!key(storyId))||!Array.isArray(plans)||!Array.isArray(evidence)||!Array.isArray(characters)||!Array.isArray(occupiedIds)||typeof realAt!=="function"||!Number.isFinite(cityStart)||!Number.isFinite(cityEnd)||cityStart>cityEnd)return [];
 const roster=new Map(characters.filter(c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name??"").trim()&&String(c.name).trim().toLocaleLowerCase("ru-RU")!=="макс").map(c=>[String(c.id),String(c.name).trim().slice(0,80)]));
 const blocked=new Set(occupiedIds.map(String)),out=[];
 const items=Array.isArray(proposals)?proposals.slice(0,8):[];
 const prior=new Set((Array.isArray(previousEvents)?previousEvents:[]).filter(e=>e?.world_id==null||e.world_id===worldId).map(e=>e?.event_key));
 const remaining=remainingDialogues(prior,worldId);
 // Up to 48 retained invitations plus 12 visible calendar plans.
 for(const plan of plans.slice(0,60)){
  if(out.length>=remaining)break;
  if(plan?.activity==="interview")continue;
  const ids=plan?.participant_ids;
  if(!Array.isArray(ids)||ids.length<2||ids.length>4||new Set(ids).size!==ids.length||ids.some(id=>!roster.has(id)||blocked.has(id)))continue;
  const id=groupPlanId(plan),eventKey=dialogueKey(worldId,id);
  if(prior.has(eventKey)||prior.has(attendanceKey(worldId,id))||prior.has(activityKey(worldId,id)))continue;
  const proof=dialogueProof(plan,id,evidence);
  const candidates=items.filter(p=>p?.plan_id===id);
  if(!proof||candidates.length!==1)continue;
  const p=candidates[0],occurred=time(p.occurred_at),observed=time(proof.observed_city_at);
  // A plan can start before one checkpoint and end after it. For the
  // earlier slice accept only the exact committed observation instant.
  const priorObservation=occurred<cityStart&&occurred===observed&&Number.isFinite(time(proof.recorded_at));
  const start=time(plan.starts_at),end=time(plan.ends_at);
  if(![start,end,observed,occurred].every(Number.isFinite)||observed<start||occurred<observed||
     (occurred<cityStart&&!priorObservation)||occurred>=end||end>cityEnd)continue;
  if(!Array.isArray(p.turns)||p.turns.length<2||p.turns.length>6)continue;
  const speakers=new Set(),phrases=new Set(),lines=[];
  let valid=true,last=null;
  for(const turn of p.turns){
   const speaker=turn?.speaker_id,text=typeof turn?.text==="string"?turn.text.trim():"";
   if(!ids.includes(speaker)||speaker===last||!text||text.length>220||/[\r\n]/.test(text)||findCharacterIdentityConflicts(text,characters,"Макс").length){valid=false;break;}
   const normalized=norm(text);
   if(!normalized||phrases.has(normalized)){valid=false;break;}
   phrases.add(normalized);speakers.add(speaker);last=speaker;lines.push(roster.get(speaker)+": "+text);
  }
  if(!valid||speakers.size!==ids.length)continue;
  const description=dialoguePrefix+lines.join(" | ");
  if(description.length>700)continue;
  const real=priorObservation?new Date(proof.recorded_at):realAt(occurred);
  if(!(real instanceof Date)||!Number.isFinite(real.getTime()))continue;
  const city_meeting={version:1,plan_id:id,city_ms:occurred,observed_city_at:proof.observed_city_at,
   ...dialogueSnapshot(p,ids,ids.some(actor=>effectOccupiedIds.includes(actor)))};
  out.push({world_id:worldId,source_story_id:storyId,event_key:eventKey,city_meeting,event_type:"offscreen",occurred_at:real.toISOString(),description,participant_ids:[...ids],known_by:[...ids],importance:2});
 }
 return out;
}

// Store only bounded, participant-scoped enums and numbers in the same
// INSERT as the conversation. Never put private effects in diary prose.
const moods={calm:"Спокойное настроение",cheerful:"Хорошее настроение",thoughtful:"Задумчивое настроение",concerned:"Обеспокоенность"};
const goals={follow_up:"Вернуться к обсуждённому вопросу",finish_errand:"Завершить текущие дела",rest:"Немного отдохнуть",keep_contact:"Поддерживать общение"};
const pairIn=(e,ids)=>ids.includes(e?.actor_id)&&ids.includes(e?.target_id)&&e.actor_id!==e.target_id;
const validDelta=e=>["trust","affection","tension"].every(f=>Number.isInteger(e[f])&&Math.abs(e[f])<=2)&&
 (e.trust!==0||e.affection!==0||e.tension!==0);
function dialogueSnapshot(proposal,ids,away){
 const rows=(field,limit)=>Array.isArray(proposal[field])?proposal[field].slice(0,limit):[];
 const impressions=rows("impressions",12);
 return {
  impressions:impressions.filter(e=>pairIn(e,ids)&&["positive","negative"].includes(e.impression)&&
    impressions.filter(other=>other?.actor_id===e.actor_id&&other.target_id===e.target_id).length===1)
   .map(({actor_id,target_id,impression})=>({actor_id,target_id,impression})),
  personal_effects:away?[]:rows("personal_effects",8).filter(e=>ids.includes(e?.actor_id)).map(({actor_id,mood,goal})=>({
   actor_id,...(typeof mood==="string"&&Object.hasOwn(moods,mood)?{mood}:{}),
   ...(typeof goal==="string"&&Object.hasOwn(goals,goal)?{goal}:{})
  })).filter(e=>e.mood||e.goal),
  relationship_effects:away?[]:rows("relationship_effects",12).filter(e=>pairIn(e,ids)&&validDelta(e))
    .map(({actor_id,target_id,trust,affection,tension})=>({actor_id,target_id,trust,affection,tension})),
 };
}

export function persistedDialogueEffects({worldId,plans,evidence,rows}){
 const savedRows=[];
 for(const plan of plans){
  const eventKey=dialogueKey(worldId,groupPlanId(plan));
  const matches=rows.filter(e=>e.event_key===eventKey);
  if(matches.length===1&&matches[0].city_meeting&&recordedActivity(matches[0],worldId,plan,evidence))savedRows.push(matches[0]);
 }
 return {dialogueRows:savedRows,savedRows,proposals:savedRows.map(r=>r.city_meeting)};
}

export function readPublicDialogueConsequences({proposals,dialogueRows,savedRows,occupiedIds=[]}={}){
 const result={personal:{},relationships:[]};
 if(!Array.isArray(proposals)||!Array.isArray(dialogueRows)||!Array.isArray(savedRows)||!Array.isArray(occupiedIds))return result;
 const occupied=new Set(occupiedIds.map(String)),personal=new Map(),pairs=new Map();
 for(const row of dialogueRows.slice(0,2)){
  const ids=row?.participant_ids;
  if(!Array.isArray(ids)||ids.length<2||ids.length>4||new Set(ids).size!==ids.length||ids.some(id=>!key(id)||occupied.has(id)))continue;
  const id=String(row.event_key||"").split(":").at(-1);
  if(!/^[a-f0-9]{32}$/.test(id)||row.event_key!==dialogueKey(row.world_id,id))continue;
  if(!meetingEventSaved(row,savedRows))continue;
  const matches=proposals.slice(0,8).filter(p=>p?.plan_id===id);
  if(matches.length!==1)continue;
  const p=matches[0];
  for(const entry of Array.isArray(p.personal_effects)?p.personal_effects.slice(0,8):[]){
   const actor=entry?.actor_id;
   if(!ids.includes(actor))continue;
   const patch={};
   if(Object.hasOwn(moods,entry.mood))patch.current_mood=moods[entry.mood];
   if(Object.hasOwn(goals,entry.goal))patch.current_goal=goals[entry.goal];
   if(!Object.keys(patch).length)continue;
   personal.set(actor,personal.has(actor)?null:patch);
  }
  for(const entry of Array.isArray(p.relationship_effects)?p.relationship_effects.slice(0,12):[]){
   const actor=entry?.actor_id,target=entry?.target_id;
   if(actor===target||!ids.includes(actor)||!ids.includes(target))continue;
   if(!validDelta(entry))continue;
   const pair=JSON.stringify([actor,target]);
   pairs.set(pair,pairs.has(pair)?null:{sourceEventKey:row.event_key,character_id:actor,target_character_id:target,trust:entry.trust,affection:entry.affection,tension:entry.tension,sexual_attraction:0,reason:"Последствие подтверждённого публичного разговора"});
  }
 }
 result.personal=Object.fromEntries([...personal].filter(([,p])=>p!==null));
 result.relationships=[...pairs.values()].filter(Boolean);
 return result;
}
