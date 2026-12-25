// Ordinary resident follow-ups based on evidence, not generated claims.
// This proposes public leisure only; it never confirms attendance or changes relationships.
import {createHash} from "node:crypto";
import {normalizeResidentInitiative} from "../city-initiative.js";
import {mergePublicGroupPlans} from "../city-group-plans.js";
import {buildFamiliarityWeights} from "./resident-social-experience.js";

const H=3600000, HALF=H/2, DAY=24*H;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__","max"].includes(v);
const adult=c=>key(c?.id)&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс";
const date=v=>typeof v==="string"?Date.parse(v):NaN;
const pair=(a,b)=>JSON.stringify([a,b].sort());
const stamp=v=>Number.isSafeInteger(v)&&v>=0;
const rank=(seed,id)=>createHash("sha256").update(seed+"|"+id).digest("hex");
const avoid=/устал|измотан|нездоров|приболел|не хочет общаться|хочет побыть одн|раздраж|подавлен/iu;
const options=[["cafe","coffee"],["park","walk"],["restaurant","meal"],["waterfront","walk"],["mall","shopping"]];

export function proposeResidentSocialFollowUp({world,worldId,characters,cityMs,realMs,outcomes=[]}={}){
 if(!world||!key(worldId)||!stamp(cityMs)||!stamp(realMs)||!Array.isArray(characters)||!Array.isArray(outcomes))return null;
 const roster=new Map(characters.filter(adult).slice(0,100).map(c=>[c.id,c]));
 const rows=world.living_world_public_invitations?.items??[];
 if(!Array.isArray(rows)||rows.length>48||rows.some(r=>!stamp(date(r?.createdAt))||date(r.createdAt)>cityMs))return null;
 // At most one new social proposal in six game hours, regardless of provider.
 if(rows.some(r=>date(r.createdAt)>cityMs-6*H))return null;
 const blocked=new Set();
 for(const [id,p] of Object.entries(world.per_character||{})){
  if(p?.living_world_vacation_id||avoid.test(String(p?.current_mood||"")))blocked.add(id);
 }
 for(const r of rows){
  if(["pending","accepted"].includes(r.status)&&date(r.plan?.ends_at)>cityMs){
   blocked.add(r.hostId);blocked.add(r.guestId);
  }
 }
 const familiarity=buildFamiliarityWeights({experience:world.living_world_social_experience,characters:[...roster.values()],worldId,realMs});
 const confirmed=new Map(familiarity);
 for(const r of outcomes){
  if(r?.status!=="met"||!stamp(r.at)||r.at>cityMs||cityMs-r.at>14*DAY||!stamp(r.recordedAt)||r.recordedAt>realMs||
     !roster.has(r.hostId)||!roster.has(r.guestId)||r.hostId===r.guestId)continue;
  const k=pair(r.hostId,r.guestId);
  confirmed.set(k,Math.max(confirmed.get(k)||0,.08));
 }
 const result=[],seed=worldId+"|"+Math.floor(cityMs/(6*H));
 for(const [k,weight] of confirmed){
  const [a,b]=JSON.parse(k);
  if(!roster.has(a)||!roster.has(b)||blocked.has(a)||blocked.has(b))continue;
  // A decline or missed invitation is not a reason to keep asking.
  if(rows.some(r=>pair(r.hostId,r.guestId)===k&&cityMs-date(r.createdAt)<(["declined","expired"].includes(r.status)?7*DAY:2*DAY)))continue;
  for(const [host,guest] of [[a,b],[b,a]]){
   const initiative=normalizeResidentInitiative(roster.get(host).initiative);
   const cooldown=(48-3*initiative)*H;
   if(rows.some(r=>r.hostId===host&&cityMs-date(r.createdAt)<cooldown))continue;
   result.push({host,guest,weight,initiative,rank:rank(seed,host+"|"+guest)});
  }
 }
 result.sort((a,b)=>b.initiative-a.initiative||b.weight-a.weight||a.rank.localeCompare(b.rank));
 const now=new Date(cityMs), existing=mergePublicGroupPlans(world.public_group_plans,[],characters,now);
 for(const candidate of result.slice(0,12)){
  const offset=parseInt(candidate.rank.slice(0,4),16)%options.length;
  for(let t=Math.ceil((cityMs+3*H)/HALF)*HALF;t+H<=cityMs+DAY;t+=HALF){
   const hour=new Date(t).getUTCHours();
   if(hour<10||hour>=20)continue;
   for(let i=0;i<options.length;i++){
    const [location_id,activity]=options[(offset+i)%options.length];
    const starts_at=new Date(t).toISOString(),ends_at=new Date(t+H).toISOString();
    const proposal={host_id:candidate.host,guest_id:candidate.guest,location_id,activity,starts_at,ends_at};
    if(mergePublicGroupPlans(existing,[{...proposal,participant_ids:[candidate.host,candidate.guest]}],characters,now).length===existing.length+1)return proposal;
   }
  }
 }
 return null;
}
