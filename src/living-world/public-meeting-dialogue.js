// Ordinary public dialogue attached to an already observed group agreement.
// No additional model call. Only a scoped, bounded transcript is persisted.
import {groupPlanId} from "../city-group-plans.js";
import {findCharacterIdentityConflicts} from "../story-output-guard.js";
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const time=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))?Date.parse(v):NaN;
const sorted=ids=>JSON.stringify([...ids].sort());
const norm=s=>s.normalize("NFKC").toLocaleLowerCase("ru-RU").replace(/[^\p{L}\p{N}]+/gu," ").trim();
export function buildPublicMeetingDialogueRows({proposals,plans,evidence,characters,occupiedIds=[],worldId,storyId,cityStart,cityEnd,realAt,previousEvents=[]}={}){
 if(!key(worldId)||!key(storyId)||!Array.isArray(plans)||!Array.isArray(evidence)||!Array.isArray(characters)||!Array.isArray(occupiedIds)||typeof realAt!=="function"||!Number.isFinite(cityStart)||!Number.isFinite(cityEnd)||cityStart>cityEnd)return [];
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
