import {prepareSceneParticipation} from "./city-scene-participation.js";
// Call only inside the shared chat, city and world locks. loadSnapshot must
// read authoritative server state, not accept a client-supplied snapshot.
const cursor=id=>typeof id==="string"&&/^[1-9][0-9]{0,18}$/.test(id)&&BigInt(id)<=9223372036854775807n;
export async function executeSceneParticipation({enabled=false,loadSnapshot,db,onCommitted,request}={}){
 const fail=reason=>({ok:false,reason});
 if(enabled!==true)return fail("disabled");
 if(typeof loadSnapshot!=="function"||typeof db!=="function"||typeof onCommitted!=="function")return fail("service_unavailable");
 if(!request||typeof request!=="object")return fail("invalid_request");
 const {id,locationId,characterId,action,lastId,expectedIds}=request;
 if(!["leave","return"].includes(action)||!cursor(lastId)||!Array.isArray(expectedIds))return fail("invalid_request");
 const snapshot=await loadSnapshot();
 if(!snapshot||String(snapshot.story?.id)!==id||snapshot.currentId!==locationId)return fail("story_changed");
 const proposal=prepareSceneParticipation({...snapshot,characterId,action,lastId,expectedIds});
 if(!proposal.ok)return proposal;
 let value;
 try{
  const raw=await db("rpc/transition_story_participation",{},"POST",proposal.rpcArgs);
  value=Array.isArray(raw)&&raw.length===1?raw[0]:raw;
 }catch{return {ok:false,reason:"outcome_unknown",refreshRequired:true};}
 if(!value||typeof value.ok!=="boolean")return {ok:false,reason:"outcome_unknown",refreshRequired:true};
 if(value.ok===false)return fail("transition_rejected");
 if(value.storyId!==id||value.characterId!==characterId||value.action!==action||!cursor(value.eventId))
  return {ok:false,reason:"outcome_unknown",refreshRequired:true};
 // A committed write must never be reported as a rejected write just because
 // its cache refresh failed. The caller must reload authoritative state.
 try{await onCommitted({storyId:id,characterId,action,eventId:value.eventId});}
 catch{return {ok:true,storyId:id,eventId:value.eventId,refreshRequired:true};}
 return {ok:true,storyId:id,eventId:value.eventId};
}
