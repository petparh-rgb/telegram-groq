// Durable execution contract, independent of production storage.
// Adapter read/lookup/commit must be scoped by world and trusted server-side.
// commit must atomically compare revision, insert unique action and update state.
import {applyWorldDecision} from "./decision-engine.js";
const validId = id => typeof id==="string" && /^[A-Za-z0-9_-]{1,80}$/.test(id);
const clone = value => JSON.parse(JSON.stringify(value));
const signature = p => JSON.stringify([p.worldId,p.actorId,p.type,p.destinationId??null,p.revision,p.meetingId??null,p.guestId??null,p.locationId??null,p.activity??null,p.startsAt??null,p.endsAt??null,...(["recipientId","callId","topic"].some(k=>p[k]!==undefined)?[p.recipientId??null,p.callId??null,p.topic??null]:[])]);
const fail = reason => ({ok:false,reason,event:null,replayed:false});

export function createWorldDecisionService({storage,clock}){
  if(!storage||["read","lookup","commit"].some(k=>typeof storage[k]!=="function")||typeof clock!=="function")throw new TypeError("Missing storage/clock adapter");
  return {async execute(worldId,proposal){
    if(!validId(worldId)||!proposal||proposal.worldId!==worldId||!validId(proposal.id)||!validId(proposal.actorId)||!Number.isSafeInteger(proposal.revision))return fail("invalid_identity");
    const request={id:proposal.id,worldId,actorId:proposal.actorId,type:proposal.type,destinationId:proposal.destinationId,revision:proposal.revision};
    for(const field of ["meetingId","guestId","locationId","activity","startsAt","endsAt","recipientId","callId","topic"]){
      if(proposal[field]!==undefined)request[field]=proposal[field];
    }
    if(typeof request.type!=="string"||["destinationId","meetingId","guestId","locationId","activity","recipientId","callId","topic"].some(field=>request[field]!==undefined&&!validId(request[field]))||["startsAt","endsAt"].some(field=>request[field]!==undefined&&!Number.isSafeInteger(request[field])))return fail("invalid_action");
    const fingerprint=signature(request);
    function replay(record){
      if(record?.fingerprint!==fingerprint)return fail("action_id_conflict");
      return {ok:true,reason:null,event:clone(record.event),replayed:true};
    }
    const previous=await storage.lookup(worldId,request.id);
    if(previous)return replay(previous);
    const state=await storage.read(worldId);
    if(!state||state.worldId!==worldId)return fail("world_not_found");
    // Use the server clock, not a model/client supplied timestamp.
    const cityMs=await clock(worldId);
    const decision=applyWorldDecision(state,request,cityMs);
    if(!decision.ok){
      // Another executor may have won the race since our initial lookup.
      const winner=await storage.lookup(worldId,request.id);
      return winner?replay(winner):fail(decision.reason);
    }
    const result=await storage.commit({worldId,expectedRevision:request.revision,actionId:request.id,
      fingerprint,state:decision.state,event:decision.event});
    if(result?.status==="committed"||result?.status==="duplicate"){
      const confirmed=replay(result.record);
      if(result.status==="committed"&&!confirmed.ok)throw new Error("Invalid commit acknowledgement");
      return {...confirmed,replayed:confirmed.ok&&result.status==="duplicate"};
    }
    if(result?.status==="stale")return fail("stale_revision");
    throw new Error("Unconfirmed decision commit");
  }};
}

// Test adapter only. Snapshots can be serialized/reloaded to exercise restart
// behavior. Not a database or a substitute for transactional persistence.
export function createMemoryDecisionStore(snapshot={worlds:[],records:[]}){
  const worlds=new Map(snapshot.worlds.map(s=>[s.worldId,clone(s)]));
  const records=new Map(snapshot.records.map(r=>[JSON.stringify([r.worldId,r.actionId]),clone(r)]));
  const recordKey=(worldId,actionId)=>JSON.stringify([worldId,actionId]);
  return {
    async read(worldId){return worlds.has(worldId)?clone(worlds.get(worldId)):null;},
    async lookup(worldId,actionId){const r=records.get(recordKey(worldId,actionId));return r?clone(r):null;},
    async commit(input){
      const {worldId,expectedRevision,actionId,fingerprint,state,event}=input;
      const key=recordKey(worldId,actionId),existing=records.get(key);
      if(existing)return {status:"duplicate",record:clone(existing)};
      const current=worlds.get(worldId);
      if(!current||current.revision!==expectedRevision)return {status:"stale"};
      if(state.worldId!==worldId||event.worldId!==worldId||event.id!==actionId||
        state.revision!==expectedRevision+1||event.revision!==state.revision||state.cityMs!==event.cityMs||state.cityMs<current.cityMs)throw new Error("Invalid commit");
      // No await between compare and both writes: one atomic JS turn.
      const next=clone(state),record=clone({worldId,actionId,fingerprint,event});
      worlds.set(worldId,next);records.set(key,record);
      return {status:"committed",record:clone(record)};
    },
    async readRecords(worldId,throughRevision){
      if(!validId(worldId)||!Number.isSafeInteger(throughRevision)||throughRevision<0)throw TypeError("Invalid record scope");
      return clone([...records.values()].filter(r=>r.worldId===worldId&&r.event.revision<=throughRevision).sort((a,b)=>a.event.revision-b.event.revision));
    },
    snapshot(){return clone({worlds:[...worlds.values()],records:[...records.values()]});}
  };
}
