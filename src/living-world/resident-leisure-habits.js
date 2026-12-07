// Count only completed leisure destinations, never forecast slots or
// intermediate route edges. One observation per location and city date.
const places=new Set(["cafe","park","mall","waterfront","restaurant"]);
const day=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString().slice(0,10)===v;
export function readLeisureHabits(value,cityMs){
 if(!Number.isFinite(cityMs)||Math.abs(cityMs)>8640000000000000||value?.version!==1||!Array.isArray(value.visits)||value.visits.length>60)return [];
 const today=new Date(cityMs).toISOString().slice(0,10),seen=new Set(),out=[];
 for(const visit of value.visits){
  if(!places.has(visit?.locationId)||!day(visit.cityDay)||visit.cityDay>today||cityMs-Date.parse(visit.cityDay)>30*86400000)continue;
  const key=visit.cityDay+"|"+visit.locationId;
  if(seen.has(key))continue;seen.add(key);out.push({locationId:visit.locationId,cityDay:visit.cityDay});
 }
 return out.sort((a,b)=>a.cityDay.localeCompare(b.cityDay)||a.locationId.localeCompare(b.locationId));
}
export function recordLeisureArrival(previous,{destinationId,locationId,activity,meetingId,privateExit=false,cityMs}={}){
 if(!places.has(locationId)||destinationId!==locationId||activity!=="Свободное время"||meetingId||privateExit||!Number.isFinite(cityMs)||Math.abs(cityMs)>8640000000000000)return previous;
 const visits=readLeisureHabits(previous,cityMs),cityDay=new Date(cityMs).toISOString().slice(0,10);
 if(visits.some(v=>v.locationId===locationId&&v.cityDay===cityDay))return previous;
 return {version:1,visits:[...visits,{locationId,cityDay}].slice(-60)};
}
export function summarizeLeisureHabits(value,cityMs){
 const counts=new Map();
 for(const v of readLeisureHabits(value,cityMs))counts.set(v.locationId,(counts.get(v.locationId)||0)+1);
 return [...counts].filter(([,n])=>n>=2).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([locationId,days])=>({locationId,days}));
}
