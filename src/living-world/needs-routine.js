// Deterministic destination preference for an already available leisure slot.
// Use the last committed needs checkpoint rather than changing the goal on
// every movement tick. Arrival alone never satisfies a need.
import {summarizeLeisureHabits} from "./resident-leisure-habits.js";
const choices={rest:["park","waterfront"],recreation:["park","mall","waterfront"]};
const valid=v=>Number.isFinite(v)&&v>=0&&v<=100;
export function applyNeedsRoutine(routine,{needs,habits,cityMs}={}){
 if(!routine?.locationId||routine.locationId==="home"||routine.activity!=="Свободное время"||routine.meetingId||routine.scheduledZoneId)return routine;
 if(needs?.version!==1||!Number.isSafeInteger(cityMs)||!Number.isSafeInteger(needs.updatedAt)||needs.updatedAt<0||needs.updatedAt>cityMs||cityMs-needs.updatedAt>24*3600000||!["rest","recreation","social"].every(k=>valid(needs[k])))return routine;
 const need=needs.rest>=65&&needs.rest>=needs.recreation?"rest":needs.recreation>=65?"recreation":null;
 if(!need)return routine;
 const places=choices[need];
 const preferred=summarizeLeisureHabits(habits,needs.updatedAt).find(h=>places.includes(h.locationId))?.locationId;
 const locationId=preferred|| (places.includes(routine.parentLocationId||routine.locationId)?routine.parentLocationId||routine.locationId:places[0]);
 return {...routine,locationId,parentLocationId:null,scheduledZoneId:null,activity:"Свободное время",needKind:need};
}
