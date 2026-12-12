// Ordinary public dialogue attached to an already observed group agreement.
// No additional model call. Only a scoped, bounded transcript is persisted.
import {groupPlanId} from "../city-group-plans.js";
import {findCharacterIdentityConflicts} from "../story-output-guard.js";
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const time=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))?Date.parse(v):NaN;
const sorted=ids=>JSON.stringify([...ids].sort());
const norm=s=>s.normalize("NFKC").toLocaleLowerCase("ru-RU").replace(/[^\p{L}\p{N}]+/gu," ").trim();
export function buildPublicMeetingDialogueRows({proposals,plans,evidence,characters,occupiedIds=[],worldId,storyId=null,cityStart,cityEnd,realAt,previousEvents=[]}={}){
 if(!key(worldId)||(storyId!==null&&!key(storyId))||!Array.isArray(plans)||!Array.isArray(evidence)||!Array.isArray(characters)||!Array.isArray(occupiedIds)||typeof realAt!=="function"||!Number.isFinite(cityStart)||!Number.isFinite(cityEnd)||cityStart>cityEnd)return [];
 const roster=new Map(characters.filter(c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name??"").trim()&&String(c.name).trim().toLocaleLowerCase("ru-RU")!=="макс").map(c=>[String(c.id),String(c.name).trim().slice(0,80)]));
 const blocked=new Set(occupiedIds.map(String)),out=[];
 const items=Array.isArray(proposals)?proposals.slice(0,8):[];
 const prior=new Set((Array.isArray(previousEvents)?previousEvents:[]).filter(e=>e?.world_id==null||e.world_id===worldId).map(e=>e?.event_key));
 for(const plan of plans.slice(0,12)){
  if(out.length>=2)break;
  const ids=plan?.participant_ids;
  if(!Array.isArray(ids)||ids.length<2||ids.length>4||new Set(ids).size!==ids.length||ids.some(id=>!roster.has(id)||blocked.has(id)))continue;
  const id=groupPlanId(plan),eventKey="lw-public-dialogue:"+worldId+":"+id;
  if(prior.has(eventKey))continue;
  const proofs=evidence.filter(e=>e?.plan_id===id&&e.location_id===plan.location_id&&Array.isArray(e.participant_ids)&&sorted(e.participant_ids)===sorted(ids));
  const candidates=items.filter(p=>p?.plan_id===id);
  if(proofs.length!==1||candidates.length!==1)continue;
  const p=candidates[0],occurred=time(p.occurred_at),observed=time(proofs[0].observed_city_at);
  if(!Number.isFinite(occurred)||!Number.isFinite(observed)||observed<time(plan.starts_at)||occurred<Math.max(observed,cityStart)||occurred>=time(plan.ends_at)||occurred>cityEnd||time(plan.ends_at)>cityEnd)continue;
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
  const description="Разговор на согласованной публичной встрече: "+lines.join(" | ");
  if(description.length>700)continue;
  const real=realAt(occurred);
  if(!(real instanceof Date)||!Number.isFinite(real.getTime()))continue;
  out.push({world_id:worldId,source_story_id:storyId,event_key:eventKey,event_type:"offscreen",occurred_at:real.toISOString(),description,participant_ids:[...ids],known_by:[...ids],importance:2});
 }
 return out;
}

// Consequences are accepted only from a new, exactly confirmed dialogue row.
// A duplicate INSERT returning no row cannot authorize another change.
const moods={calm:"Спокойное настроение",cheerful:"Хорошее настроение",thoughtful:"Задумчивое настроение",concerned:"Обеспокоенность"};
const goals={follow_up:"Вернуться к обсуждённому вопросу",finish_errand:"Завершить текущие дела",rest:"Немного отдохнуть",keep_contact:"Поддерживать общение"};
export function readPublicDialogueConsequences({proposals,dialogueRows,savedRows,occupiedIds=[]}={}){
 const result={personal:{},relationships:[]};
 if(!Array.isArray(proposals)||!Array.isArray(dialogueRows)||!Array.isArray(savedRows)||!Array.isArray(occupiedIds))return result;
 const occupied=new Set(occupiedIds.map(String)),personal=new Map(),pairs=new Map();
 for(const row of dialogueRows.slice(0,2)){
  const ids=row?.participant_ids;
  if(!Array.isArray(ids)||ids.length<2||ids.length>4||new Set(ids).size!==ids.length||ids.some(id=>!key(id)||occupied.has(id)))continue;
  const id=String(row.event_key||"").split(":").at(-1);
  if(!/^[a-f0-9]{32}$/.test(id)||row.event_key!=="lw-public-dialogue:"+row.world_id+":"+id)continue;
  const same=savedRows.filter(s=>s?.event_key===row.event_key);
  if(same.length!==1)continue;
  const saved=same[0];
  if(saved.world_id!==row.world_id||saved.source_story_id!==row.source_story_id||saved.event_type!=="offscreen"||saved.description!==row.description||time(saved.occurred_at)!==time(row.occurred_at)||!Array.isArray(saved.participant_ids)||!Array.isArray(saved.known_by)||sorted(saved.participant_ids)!==sorted(ids)||sorted(saved.known_by)!==sorted(ids))continue;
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
   const fields=["trust","affection","tension"];
   if(fields.some(f=>!Number.isInteger(entry[f])||Math.abs(entry[f])>2)||!fields.some(f=>entry[f]!==0))continue;
   const pair=JSON.stringify([actor,target]);
   pairs.set(pair,pairs.has(pair)?null:{character_id:actor,target_character_id:target,trust:entry.trust,affection:entry.affection,tension:entry.tension,sexual_attraction:0,reason:"Последствие подтверждённого публичного разговора"});
  }
 }
 result.personal=Object.fromEntries([...personal].filter(([,p])=>p!==null));
 result.relationships=[...pairs.values()].filter(Boolean);
 return result;
}
