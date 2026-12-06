// Bounded, public-only operational snapshots. Never restore over live data.
// Canonical tuples survive PostgreSQL JSONB object-key reordering.
import {createHash} from "node:crypto";
import {createDecisionState} from "./decision-engine.js";
import {projectWorldLocation} from "../city-world-location.js";
import {cityClockPending,readCityClock} from "../city-clock.js";
import {isLiveResidentInTransit} from "./live-executor.js";
const ordinary=new Set(["center","residential","park","waterfront","cafe","office","mall","restaurant"]);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const rev=v=>Number.isSafeInteger(v)&&v>=0;
const age=v=>/^\d{1,3}$/.test(String(v??"").trim())&&Number(v)>=18&&Number(v)<=120;
const MAX=8;
const digest=c=>createHash("sha256").update(JSON.stringify([c.version,c.worldId,c.realMs,c.cityMs,c.sourceMs,c.clockRevision,c.executionRevision,c.residents.map(r=>[r.id,r.status,r.locationId,r.observedMs])])).digest("hex");
function valid(c,worldId){
 if(!c||c.version!==1||!key(worldId)||c.worldId!==worldId||!time(c.realMs)||!time(c.cityMs)||!time(c.sourceMs)||c.sourceMs>c.realMs||!(c.clockRevision===null||rev(c.clockRevision))||!rev(c.executionRevision)||!Array.isArray(c.residents)||c.residents.length>100||!/^[a-f0-9]{64}$/.test(c.checksum||""))return false;
 let prior="";
 for(const r of c.residents){
  if(!r||!key(r.id)||r.id<=prior||!["observed","unknown","in_transit"].includes(r.status))return false;
  prior=r.id;
  if(r.status==="observed"){if(!ordinary.has(r.locationId)||!time(r.observedMs)||r.observedMs>c.realMs||c.realMs-r.observedMs>7200000)return false;}
  else if(r.locationId!==null||r.observedMs!==null)return false;
 }
 return digest(c)===c.checksum;
}
function records(world,worldId){
 const raw=world?.living_world_checkpoints;
 if(raw?.version!==1||!Array.isArray(raw.items)||raw.items.length>MAX)return [];
 const seen=new Set();
 return raw.items.filter(c=>{if(!valid(c,worldId)||seen.has(c.checksum))return false;seen.add(c.checksum);return true;}).sort((a,b)=>a.realMs-b.realMs||a.checksum.localeCompare(b.checksum));
}
export function capturePublicCheckpoint({worldId,world,roster,realMs,cityMs,lastSimulatedAt,enabled=true}){
 const no={changed:false,world,checkpoint:null};
 const sourceMs=Date.parse(lastSimulatedAt||"");
 if(!enabled||!key(worldId)||!world||!Array.isArray(roster)||roster.length>100||!time(realMs)||!time(cityMs)||!time(sourceMs)||sourceMs>realMs||cityClockPending(world)||world.pending_incoming_call)return no;
 const old=records(world,worldId);
 if(old.at(-1)?.realMs>realMs)return no;
 const executionRevision=world.living_world_execution?.revision??0;
 if(!rev(executionRevision))return no;
 const people=new Map();
 for(const p of roster){
  const id=String(p?.id??"");
  if(!key(id)||!age(p.age)||String(p.name??"").trim().toLocaleLowerCase("ru-RU")==="макс"||people.has(id))continue;
  const transit=isLiveResidentInTransit(world,id);
  const position=transit?null:projectWorldLocation({world_state:world},id,new Date(realMs));
  const observed=ordinary.has(position?.locationId);
  people.set(id,{id,status:transit?"in_transit":observed?"observed":"unknown",locationId:observed?position.locationId:null,observedMs:observed?Date.parse(position.observedAt):null});
 }
 if(!people.size)return no;
 const residents=[...people.values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const payload={version:1,worldId,realMs,cityMs,sourceMs,clockRevision:readCityClock(world.city_clock)?.revision??null,executionRevision,residents};
 const checkpoint={...payload,checksum:digest(payload)};
 if(!valid(checkpoint,worldId)||old.some(c=>c.checksum===checkpoint.checksum))return no;
 return {changed:true,checkpoint,world:{...world,living_world_checkpoints:{version:1,items:[...old,checkpoint].slice(-MAX)}}};
}
export function readPublicCheckpointSummary(world,worldId){
 const list=records(world,worldId),latest=list.at(-1);
 return latest?{count:list.length,lastSavedAt:new Date(latest.realMs).toISOString(),observed:latest.residents.filter(r=>r.status==="observed").length,unknown:latest.residents.filter(r=>r.status!=="observed").length}:null;
}
// Isolated navigation seed, not a restored story or a full historical ledger.
// Interrupted trips become unknown; no position is fabricated.
export function seedPublicCheckpoint(checkpoint,newWorldId){
 if(!valid(checkpoint,checkpoint?.worldId)||!key(newWorldId)||newWorldId===checkpoint.worldId)throw Error("Invalid public checkpoint seed");
 return {lineage:{sourceWorldId:checkpoint.worldId,sourceChecksum:checkpoint.checksum,sourceExecutionRevision:checkpoint.executionRevision},state:createDecisionState({worldId:newWorldId,cityMs:checkpoint.cityMs,playerId:"__player__",residents:checkpoint.residents.map(r=>({id:r.id,locationId:r.locationId,occupied:false}))})};
}
