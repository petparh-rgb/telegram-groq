// LW-05: reconstruct personal memories from committed sandbox records only.
// Model output, forecasts and uncommitted proposals are never evidence.
import {getCityLocation} from "../city-navigation.js";
import {memoryEditorialRules} from "./memory-editor.js";
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const socialStatus=Object.freeze({invite:"pending",accept_invitation:"accepted",decline_invitation:"declined",cancel_invitation:"cancelled",expire_invitation:"expired",confirm_meeting:"met"});
const movement=new Set(["depart","arrive","cancel_journey"]);
const callStatus={start_call:["ringing"],accept_call:["active"],decline_call:["declined"],end_call:["completed","cancelled"],expire_call:["missed","timed_out"]};
const noticeTopics=new Set(["greeting","check_in","meeting_update"]);
const publicPlace=id=>key(id)&&Boolean(getCityLocation(id)&&!getCityLocation(id).private&&id!=="home");
const clone=v=>JSON.parse(JSON.stringify(v));
const empty=(worldId,actorId)=>({worldId,actorId,revision:0,episodes:[],facts:[],experience:[],lastCityMs:null});

// readRecords is a trusted storage adapter; its records must be committed,
// ordered and world-scoped. The entire prefix is required in this prototype.
function checkedRecords(records,worldId){
 if(!Array.isArray(records)||!key(worldId))throw new TypeError("Invalid memory source");
 const ordered=[...records].sort((a,b)=>(a?.event?.revision??0)-(b?.event?.revision??0));
 const seen=new Set();let revision=0,lastTime=-1;
 for(const r of ordered){
  const e=r?.event;
  if(r?.worldId!==worldId||!e||e.worldId!==worldId||r.actionId!==e.id||
    !key(e.id)||!key(e.actorId)||seen.has(e.id)||e.revision!==revision+1||
    !time(e.cityMs)||e.cityMs<lastTime)throw Error("Invalid committed event sequence");
  seen.add(e.id);revision=e.revision;lastTime=e.cityMs;
 }
 return ordered;
}

function visibleEpisode(e,actorId,people){
 if(Object.hasOwn(callStatus,e.type)||e.type==="send_notice"){
  if(!Array.isArray(e.participantIds)||e.participantIds.length!==2||new Set(e.participantIds).size!==2||!e.participantIds.every(id=>key(id)&&people.has(id))||!e.participantIds.includes(actorId)||!e.participantIds.includes(e.actorId)||!Array.isArray(e.knownBy)||e.knownBy.length!==2||!e.participantIds.every(id=>e.knownBy.includes(id)))return null;
  const base={sourceId:e.id,sourceRevision:e.revision,cityMs:e.cityMs,otherId:e.participantIds.find(id=>id!==actorId)};
  if(e.type==="send_notice")return noticeTopics.has(e.topic)&&e.recipientId!==e.actorId&&e.participantIds.includes(e.recipientId)?{...base,kind:"notice",topic:e.topic,direction:e.actorId===actorId?"sent":"received",...(key(e.meetingId)&&e.topic==="meeting_update"?{meetingId:e.meetingId}: {})}:null;
  return key(e.callId)&&callStatus[e.type].includes(e.callStatus)?{...base,kind:"call",callId:e.callId,status:e.callStatus}:null;
 }
 if(Object.hasOwn(socialStatus,e.type)){
  if(e.meetingStatus!==socialStatus[e.type]||!key(e.meetingId)||!publicPlace(e.locationId)||
    !Array.isArray(e.participantIds)||e.participantIds.length!==2||
    new Set(e.participantIds).size!==2||!e.participantIds.every(id=>key(id)&&people.has(id))||
    !e.participantIds.includes(e.actorId)||!e.participantIds.includes(actorId)||
    !Array.isArray(e.knownBy)||e.knownBy.length!==2||
    !e.participantIds.every(id=>e.knownBy.includes(id)))return null;
  return {sourceId:e.id,sourceRevision:e.revision,cityMs:e.cityMs,kind:"social",status:e.meetingStatus,
    meetingId:e.meetingId,locationId:e.locationId,otherId:e.participantIds.find(id=>id!==actorId)};
 }
 if(e.actorId!==actorId||!movement.has(e.type))return null;
 if(e.type==="depart"&&publicPlace(e.fromId)&&publicPlace(e.toId))return {sourceId:e.id,sourceRevision:e.revision,cityMs:e.cityMs,kind:"departure",fromId:e.fromId,toId:e.toId};
 if(e.type==="arrive"&&publicPlace(e.locationId))return {sourceId:e.id,sourceRevision:e.revision,cityMs:e.cityMs,kind:"arrival",locationId:e.locationId};
 if(e.type==="cancel_journey")return {sourceId:e.id,sourceRevision:e.revision,cityMs:e.cityMs,kind:"journey_cancelled"};
 return null;
}

export function projectPersonalMemory({worldId,actorId,residentIds,records,editorial=null}){
 if(!key(actorId)||!Array.isArray(residentIds)||residentIds.length>100||
   residentIds.some(id=>!key(id))||new Set(residentIds).size!==residentIds.length)throw new TypeError("Invalid memory scope");
 const {pinned,hidden}=memoryEditorialRules(editorial,worldId,actorId);
 const people=new Set(residentIds);
 if(!people.has(actorId))return empty(worldId,actorId);
 const source=checkedRecords(records,worldId),episodes=[],facts=new Map(),experience=new Map();
 for(const r of source){
  const e=r.event;
  const episode=visibleEpisode(e,actorId,people);
  if(!episode)continue;
  if(!hidden.has(e.id))episodes.push(pinned.has(e.id)?{...episode,pinned:true}:episode);
  if(episode.kind==="departure"||episode.kind==="arrival"||episode.kind==="journey_cancelled"){
   facts.set("last_position",{key:"last_position",value:episode.kind==="arrival"?episode.locationId:null,
     sourceId:e.id,sourceRevision:e.revision,cityMs:e.cityMs});
  }
  if(episode.kind==="call")facts.set("call:"+episode.callId,{key:"call:"+episode.callId,value:episode.status,sourceId:e.id,sourceRevision:e.revision,cityMs:e.cityMs});
  if(episode.kind==="social"){
   facts.set("meeting:"+episode.meetingId,{key:"meeting:"+episode.meetingId,value:episode.status,
     sourceId:e.id,sourceRevision:e.revision,cityMs:e.cityMs});
   // Co-presence is not a conversation, emotional reaction, or consent to
   // another activity. Only count actual confirmed meeting records.
   if(episode.status==="met"&&!hidden.has(e.id)){
    const id=episode.otherId,prior=experience.get(id)||{otherId:id,confirmedMeetings:0,lastMeetingSourceId:null,meetingIds:[]};
    if(!prior.meetingIds.includes(episode.meetingId))experience.set(id,{...prior,
      confirmedMeetings:prior.confirmedMeetings+1,lastMeetingSourceId:e.id,meetingIds:[...prior.meetingIds,episode.meetingId]});
   }
  }
 }
 const retained=[...episodes.filter(e=>e.pinned),...episodes.filter(e=>!e.pinned).slice(-(200-episodes.filter(e=>e.pinned).length))].sort((a,b)=>a.sourceRevision-b.sourceRevision);
 return {worldId,actorId,revision:source.length,lastCityMs:source.at(-1)?.event.cityMs??null,
   episodes:retained,facts:[...facts.values()].filter(f=>!hidden.has(f.sourceId)).sort((a,b)=>b.sourceRevision-a.sourceRevision).slice(0,200),
   experience:[...experience.values()].map(({meetingIds,...summary})=>summary)};
}

export function recallPersonalMemory(memory,{actorId,worldId,query="",limit=12}={}){
 if(!memory||memory.actorId!==actorId||memory.worldId!==worldId)return [];
 const words=String(query).toLowerCase().split(/[^\p{L}\p{N}_-]+/u).filter(w=>w.length>=2).slice(0,20);
 const score=e=>words.filter(w=>[e.kind,e.status,e.locationId,e.fromId,e.toId,e.otherId,e.meetingId,e.callId,e.topic].filter(Boolean).join(" ").toLowerCase().includes(w)).length;
 const cap=Number.isInteger(limit)?Math.max(0,Math.min(30,limit)):12;
 return clone(memory.episodes.map(e=>({e,score:score(e)})).sort((a,b)=>Number(Boolean(b.e.pinned))-Number(Boolean(a.e.pinned))||b.score-a.score||b.e.sourceRevision-a.e.sourceRevision).slice(0,cap).map(x=>x.e));
}

export function createPersonalMemoryReader({storage}){
 if(typeof storage?.read!=="function"||typeof storage?.readRecords!=="function")throw TypeError("Missing memory source adapter");
 return {async read(worldId,actorId,editorial=null){
  if(!key(worldId)||!key(actorId))throw TypeError("Invalid memory scope");
  const state=await storage.read(worldId);
  if(!state||state.worldId!==worldId||actorId===state.playerId||!Object.hasOwn(state.people,actorId))return empty(worldId,actorId);
  const records=await storage.readRecords(worldId,state.revision);
  if(!Array.isArray(records)||records.length!==state.revision)throw Error("Incomplete committed history");
  return projectPersonalMemory({worldId,actorId,residentIds:Object.keys(state.people),records,editorial});
 }};
}
