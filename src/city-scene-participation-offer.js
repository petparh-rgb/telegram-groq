// Read-only offers. A suggestion never changes participation or creates dialogue.
import {chooseSceneDepartureOffer,SCENE_DEPARTURE_SLOT_MS} from "./city-scene-departure.js";
import {chooseLocalSceneOffer} from "./city-scene-initiative.js";
import {prepareSceneParticipation} from "./city-scene-participation.js";
export function chooseParticipationOffer({snapshot,actions,messages,relations,cityMs}={}){
 if(!snapshot||!Array.isArray(actions)||!Array.isArray(messages)||!Array.isArray(relations)||!(snapshot.ledger instanceof Map))return null;
 const {realMs,worldId,activeId,currentId,ledger}=snapshot;
 // Wait one real half-hour after any confirmed leave/return before offering
 // another change for that character. Unknown boundary time is not permission.
 const boundaryTimes=new Map(messages.map(m=>[String(m?.id),Date.parse(m?.created_at||"")]));
 const ready=actions.filter(a=>{
  const action=a?.action==="leave_scene"?"leave":a?.action==="return_scene"?"return":null;
  if(!action||!prepareSceneParticipation({...snapshot,characterId:a.characterId,action}).ok)return false;
  const rows=ledger.get(a.characterId);
  const recent=rows.flatMap(r=>[r.source==="returned"?r.joinedMessageId:null,r.leftMessageId]).filter(Boolean);
  if(!recent.length)return action==="leave";
  const newest=recent.reduce((a,b)=>BigInt(a)>BigInt(b)?a:b);
  const time=boundaryTimes.get(newest);
  return Number.isFinite(time)&&realMs-time>=SCENE_DEPARTURE_SLOT_MS;
 });
 const departure=chooseSceneDepartureOffer({...snapshot,cityMs});
 if(departure&&ready.some(a=>a.action==="leave_scene"&&a.characterId===departure.characterId))
  return {characterId:departure.characterId,action:"leave_scene",reason:departure.reason,offerId:departure.offerId};
 const candidates=ready.filter(a=>a.action==="return_scene").map(a=>({characterId:a.characterId,locationId:currentId}));
 const returning=chooseLocalSceneOffer({worldId,storyId:activeId,locationId:currentId,candidates,roster:snapshot.roster,relations,world:snapshot.world,realMs,cityMs,blocked:snapshot.blocked});
 return returning?{characterId:returning.characterId,action:"return_scene",reason:"resume_conversation",offerId:returning.offerId}:null;
}
