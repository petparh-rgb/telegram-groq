import { getCityLocation } from "./city-navigation.js";

const keyPattern=/^[a-z][a-z0-9_-]{0,63}$/;
const idPattern=/^[a-zA-Z0-9_-]{1,128}$/;
const clean=(value)=>typeof value==="string"?value.trim():"";
const normalizeName=(value)=>clean(value).normalize("NFKC").toLocaleLowerCase("ru-RU").replace(/ё/g,"е");
const validId=value=>typeof value==="string"&&idPattern.test(value);
const requireId=(value,label)=>{if(!validId(value))throw new TypeError("Invalid "+label);return value;};
const adultAge=value=>Number.isInteger(value)&&value>=18&&value<=120;
const publicPlace=id=>{const loc=getCityLocation(id);return loc&&!loc.private&&loc.id!=="home"?loc:null;};

// Scheduling is a forecast, never a proof of attendance or interaction.
// Days refer to the beginning of a shift; an overnight shift may end next day.
export function validateResidentSchedule(schedule){
  if(!schedule||!Array.isArray(schedule.days)||schedule.days.length===0
    ||schedule.days.some(d=>!Number.isInteger(d)||d<0||d>6)
    ||new Set(schedule.days).size!==schedule.days.length
    ||!Number.isInteger(schedule.start)||schedule.start<0||schedule.start>23
    ||!Number.isInteger(schedule.end)||schedule.end<0||schedule.end>23
    ||schedule.start===schedule.end||!publicPlace(schedule.locationId)
    ||!clean(schedule.activity)||schedule.activity.length>120)throw new TypeError("Invalid resident schedule");
  const place=getCityLocation(schedule.locationId);
  if(place.id==="nightclub"||place.id.startsWith("club")){
    const duration=(schedule.end-schedule.start+24)%24;
    for(let i=0;i<duration;i++){const h=(schedule.start+i)%24;if(h>=6&&h<22)throw new TypeError("Club shift outside opening hours");}
  }
  return {...schedule,days:[...schedule.days]};
}

function validateProfile(profile){
  if(!profile||typeof profile.key!=="string"||!keyPattern.test(profile.key)
    ||!clean(profile.name)||profile.name.length>80||normalizeName(profile.name)==="макс"
    ||!adultAge(profile.age)||!clean(profile.profession)||profile.profession.length>120
    ||!clean(profile.goal)||profile.goal.length>200)throw new TypeError("Invalid resident profile");
  return {key:profile.key,name:clean(profile.name),age:profile.age,profession:clean(profile.profession),
    goal:clean(profile.goal),schedule:validateResidentSchedule(profile.schedule)};
}

// Dry-run only. The caller must load complete, authoritative world membership
// plus the corresponding existing profiles. No name-based identity adoption.
// Existing membership is authoritative and existing character data is never overwritten.
export function planResidentImport({worldId,existing,profiles,approvedKeys,complete=false}){
  requireId(worldId,"world ID");
  if(complete!==true||!Array.isArray(existing)||!Array.isArray(profiles)||!Array.isArray(approvedKeys))throw new TypeError("Complete roster and explicit approval required");
  const byKey=new Map(),names=new Map(),ids=new Set();
  for(const row of existing){
    if(row?.worldId!==worldId)throw new Error("Mixed or unscoped world membership");
    const id=requireId(row.characterId,"character ID"),name=normalizeName(row.name);
    if(!name||ids.has(id))throw new Error("Ambiguous existing roster");
    ids.add(id);
    if(!names.has(name))names.set(name,[]);
    names.get(name).push(id);
    if(row.profileKey!=null){
      if(typeof row.profileKey!=="string"||!keyPattern.test(row.profileKey)||byKey.has(row.profileKey))throw new Error("Ambiguous existing profile key");
      byKey.set(row.profileKey,row);
    }
  }
  const catalog=new Map(),catalogNames=new Set();
  for(const value of profiles){
    const p=validateProfile(value),name=normalizeName(p.name);
    if(catalog.has(p.key)||catalogNames.has(name))throw new Error("Duplicate proposed profile");
    catalog.set(p.key,p);catalogNames.add(name);
  }
  const approved=new Set(approvedKeys);
  if(approved.size!==approvedKeys.length||[...approved].some(k=>!catalog.has(k)))throw new Error("Unknown or duplicate approved key");
  const create=[],keep=[],conflicts=[];
  for(const key of [...approved].sort()){
    const profile=catalog.get(key),row=byKey.get(key);
    if(row){
      keep.push({key,characterId:row.characterId});continue;
    }
    const matches=names.get(normalizeName(profile.name));
    if(matches?.length){conflicts.push({key,reason:"name_collision",characterIds:[...matches]});continue;}
    create.push({worldId,profileKey:key,profile});
  }
  // An import with any ambiguity is not executable. No partial import.
  return {worldId,ready:conflicts.length===0,create,keep,conflicts};
}

// The saved membership and schedule must belong to this world and stable character ID.
// No fallback to a profile's display name, no guessed location, no private information.
export function projectResidentRoutine({worldId,character,membership,now=new Date()}){
  requireId(worldId,"world ID");
  if(!character||!membership||membership.worldId!==worldId||membership.characterId!==character.id||!validId(character.id))return null;
  if(!adultAge(Number(character.age))||normalizeName(character.name)==="макс")return null;
  const schedule=validateResidentSchedule(membership.schedule);
  if(!(now instanceof Date)||!Number.isFinite(now.getTime()))throw new TypeError("Invalid city time");
  const day=now.getUTCDay(),hour=now.getUTCHours()+now.getUTCMinutes()/60;
  const active=schedule.start<schedule.end
    ?schedule.days.includes(day)&&hour>=schedule.start&&hour<schedule.end
    :(schedule.days.includes(day)&&hour>=schedule.start)||(schedule.days.includes((day+6)%7)&&hour<schedule.end);
  return {characterId:character.id,name:character.name,locationId:active?schedule.locationId:null,activity:active?schedule.activity:"Нет запланированных общественных занятий",source:"schedule"};
}

// Pure selection only: persisted per-resident completion is required from the caller.
// At least four of six default slots serve the oldest queue when enough residents exist.
// Active story participants are handled independently; they never consume background slots.
export function selectBackgroundResidents({worldId,members,activeIds=[],priorityIds=[],limit=6,priorityLimit=2}){
  requireId(worldId,"world ID");
  if(!Array.isArray(members)||!Array.isArray(activeIds)||!Array.isArray(priorityIds)
     ||!Number.isInteger(limit)||limit<1||limit>6||!Number.isInteger(priorityLimit)||priorityLimit<0||priorityLimit>Math.min(2,limit-1))throw new TypeError("Invalid selection budget");
  const active=new Set(activeIds),priority=new Set(priorityIds),seen=new Set(),candidates=[];
  for(const row of members){
    if(row?.worldId!==worldId)throw new Error("Mixed world membership");
    const id=requireId(row.characterId,"character ID");
    if(seen.has(id))throw new Error("Duplicate membership");
    seen.add(id);
    if(active.has(id))continue;
    const time=row.lastCompletedAt==null?Number.NEGATIVE_INFINITY:Date.parse(row.lastCompletedAt);
    if(row.lastCompletedAt!=null&&!Number.isFinite(time))throw new Error("Invalid completion checkpoint");
    candidates.push({id,time});
  }
  candidates.sort((a,b)=>a.time===b.time?(a.id<b.id?-1:a.id>b.id?1:0):a.time-b.time);
  const oldest=candidates.slice(0,limit-priorityLimit),chosen=new Set(oldest.map(c=>c.id));
  for(const c of candidates){if(chosen.size>=limit)break;if(priority.has(c.id))chosen.add(c.id);}
  for(const c of candidates){if(chosen.size>=limit)break;chosen.add(c.id);}
  return [...chosen];
}
