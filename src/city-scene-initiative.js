// A read-only, deterministic opportunity to join an ordinary public scene.
import {createHash} from "node:crypto";
import {getCityZoneRoutine} from "./city-routines.js";
import {isPublicMovementLocation} from "./city-world-location.js";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bounded=(v,lo,hi,fallback)=>v==null||v===""||!Number.isFinite(Number(v))?fallback:Math.max(lo,Math.min(hi,Number(v)));
const draw=key=>createHash("sha256").update(key).digest().readUInt32BE(0)/4294967296;
export const SCENE_OFFER_SLOT_MS=30*60000;
export function chooseLocalSceneOffer({worldId,storyId,locationId,candidates=[],roster=[],relations=[],world,realMs,cityMs,blocked=false}={}){
 if(blocked||!uuid.test(String(storyId||""))||!worldId||!isPublicMovementLocation(locationId)||!world||
 !Number.isSafeInteger(realMs)||realMs<0||!Number.isSafeInteger(cityMs)||
 !Number.isFinite(new Date(realMs).getTime())||!Number.isFinite(new Date(cityMs).getTime())||
 !Array.isArray(candidates)||!Array.isArray(roster)||!Array.isArray(relations)||candidates.length>100||roster.length>100)return null;
 const slot=Math.floor(realMs/SCENE_OFFER_SLOT_MS),time=new Date(cityMs),eligible=[];
 for(const candidate of candidates){
  const id=candidate?.characterId;
  if(!uuid.test(String(id||""))||candidate.locationId!==locationId)continue;
  const person=roster.find(p=>String(p.id)===id),relation=relations.find(r=>String(r.character_id)===id);
  if(!person||!relation)continue;
  const trust=bounded(relation.trust,0,100,0),tension=bounded(relation.tension,0,100,100);
  if(trust<35||tension>=65)continue;
  const mood=String(world.per_character?.[id]?.current_mood||"").toLocaleLowerCase("ru-RU");
  if(/зл[а-яё]*|раздраж|устал|тревож|не хочет общаться|подавлен|измотан/.test(mood))continue;
  const routine=getCityZoneRoutine(person,time);
  if(!["Свободное время","Личные дела"].includes(routine?.activity))continue;
  const initiative=bounded(person.initiative,0,10,5);
  if(initiative<3)continue;
  const chance=Math.min(.85,.08+initiative*.045+trust*.002-tension*.002);
  const score=draw([worldId,storyId,locationId,slot,id].join("|"));
  if(score<chance)eligible.push({characterId:id,score:score/chance});
 }
 eligible.sort((a,b)=>a.score-b.score||a.characterId.localeCompare(b.characterId));
 return eligible.length?{characterId:eligible[0].characterId,storyId:String(storyId),locationId,offerId:String(slot)}:null;
}
