// LW-06: immutable sandbox checkpoints and independent timeline seeds.
// A checksum detects accidental alteration; it is not an authorization token.
import {createHash} from "node:crypto";
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const clone=v=>JSON.parse(JSON.stringify(v));
const digest=v=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
function verifySnapshot(state,records,worldId){
 if(!state||state.worldId!==worldId||!Number.isSafeInteger(state.revision)||state.revision<0||
   !Number.isSafeInteger(state.cityMs)||state.cityMs<0||!Array.isArray(state.events)||
   !Array.isArray(records)||records.length!==state.revision)throw Error("Incomplete checkpoint history");
 let last=-1;const ids=new Set();
 for(let i=0;i<records.length;i++){
  const r=records[i],e=r?.event;
  if(r?.worldId!==worldId||e?.worldId!==worldId||!key(r.actionId)||r.actionId!==e.id||
    ids.has(r.actionId)||e.revision!==i+1||!Number.isSafeInteger(e.cityMs)||e.cityMs<0||e.cityMs<last||e.cityMs>state.cityMs||
    typeof r.fingerprint!=="string")throw Error("Invalid checkpoint history");
  let signature;
  try{signature=JSON.parse(r.fingerprint);}catch{throw Error("Invalid action fingerprint");}
  if(!Array.isArray(signature)||signature[0]!==worldId||signature[1]!==e.actorId||signature[2]!==e.type||signature[4]!==i)throw Error("Invalid action fingerprint");
  ids.add(r.actionId);last=e.cityMs;
 }
 if(records.length&&last!==state.cityMs)throw Error("Checkpoint clock mismatch");
 if(JSON.stringify(state.events)!==JSON.stringify(records.slice(-512).map(r=>r.event)))throw Error("Checkpoint event window mismatch");
}
export async function createWorldCheckpoint({storage,worldId,checkpointId}){
 if(!key(worldId)||!key(checkpointId)||typeof storage?.read!=="function"||typeof storage?.readRecords!=="function")throw TypeError("Invalid checkpoint request");
 const state=await storage.read(worldId);
 if(!state||state.worldId!==worldId)throw Error("World not found");
 const records=await storage.readRecords(worldId,state.revision);
 verifySnapshot(state,records,worldId);
 const payload=clone({version:1,checkpointId,worldId,state,records});
 return {...payload,checksum:digest(payload)};
}
export function forkWorldCheckpoint(checkpoint,newWorldId){
 if(!checkpoint||checkpoint.version!==1||!key(checkpoint.checkpointId)||!key(checkpoint.worldId)||
   !key(newWorldId)||newWorldId===checkpoint.worldId)throw TypeError("Invalid fork request");
 const {checksum,...payload}=checkpoint;
 if(typeof checksum!=="string"||digest(payload)!==checksum)throw Error("Checkpoint checksum mismatch");
 verifySnapshot(payload.state,payload.records,payload.worldId);
 const state=clone(payload.state);state.worldId=newWorldId;
 state.events=state.events.map(e=>({...e,worldId:newWorldId}));
 const records=payload.records.map(r=>{
  const signature=JSON.parse(r.fingerprint);signature[0]=newWorldId;
  return {...clone(r),worldId:newWorldId,event:{...clone(r.event),worldId:newWorldId},fingerprint:JSON.stringify(signature)};
 });
 verifySnapshot(state,records,newWorldId);
 return {lineage:{sourceWorldId:payload.worldId,checkpointId:payload.checkpointId,sourceRevision:state.revision,checksum},
   snapshot:{worlds:[state],records}};
}
