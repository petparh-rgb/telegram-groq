// Read-only Living World preview. Never changes the live world or calls a model.
// Uses only fresh, already-authorized public observations and routine fields.
import {createDecisionState,applyWorldDecision} from "./decision-engine.js";
import {selectResidentPlans} from "./resident-planner.js";
import {getCityLocation} from "../city-navigation.js";
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
export function livingWorldPreview({worldId,cityMs,characters,roster,paused=false,enabled=true}){
 if(!enabled)return {mode:"disabled"};
 if(paused)return {mode:"paused"};
 if(!key(worldId)||!Number.isSafeInteger(cityMs)||!Array.isArray(characters)||!Array.isArray(roster)||characters.length>100||roster.length>100)return {mode:"unavailable"};
 try{
  const profiles=new Map(roster.filter(p=>key(String(p.id))).map(p=>[String(p.id),{id:String(p.id),name:p.name,age:p.age,citySchedule:p.citySchedule}]));
  const residents=characters.filter(c=>profiles.has(c.characterId)).map(c=>{
   const id=c.observedLocation?.locationId,loc=getCityLocation(id);
   return {id:c.characterId,locationId:c.presenceSource==="observed"&&loc&&!loc.private&&id!=="home"?id:null};
  });
  const state=createDecisionState({worldId,cityMs,residents,playerId:"__player__"});
  const candidates=selectResidentPlans(state,residents.map(p=>profiles.get(p.id)),cityMs);
  // Validate candidate actions without applying them to the live state.
  const valid=candidates.filter(({actorId,plan},i)=>applyWorldDecision(state,{...plan.action,id:"preview"+i,worldId,actorId,revision:state.revision},cityMs).ok).length;
  return {mode:"shadow",residents:residents.length,observed:residents.filter(p=>p.locationId!==null).length,proposals:valid};
 }catch{return {mode:"unavailable"};}
}
export function sanitizeLivingWorldPreview(value){
 const mode=value?.mode;
 if(["disabled","paused","unavailable"].includes(mode))return {mode};
 if(mode!=="shadow"||![value.residents,value.observed,value.proposals].every(Number.isSafeInteger)||value.residents<0||value.residents>100||value.observed<0||value.observed>value.residents||value.proposals<0||value.proposals>Math.min(6,value.observed))return null;
 return {mode,residents:value.residents,observed:value.observed,proposals:value.proposals};
}
