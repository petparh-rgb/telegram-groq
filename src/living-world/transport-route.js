// Fictional road network and taxi quotes. Never real routing or real payments.
import {getCityLocation,validateCityMove} from "../city-navigation.js";
import {cityEntryAllowed} from "./city-conditions.js";
const EDGE=5*60000;
const roads=new Set(["resparking","centerparking","mallparking","residential","center","park","waterfront","cafe","restaurant","mall","office"]);
export const isTransportStop=id=>roads.has(id)&&Boolean(getCityLocation(id));
export function taxiFare(edges){
 return Number.isInteger(edges)&&edges>=1&&edges<=12?150+80*edges:null;
}
export function transportRoute({worldId,fromId,toId,cityMs,conditionsEnabled=false}={}){
 if(!isTransportStop(fromId)||!isTransportStop(toId)||fromId===toId||!Number.isSafeInteger(cityMs)||cityMs<0||cityMs>8640000000000000-12*EDGE)return null;
 const queue=[[fromId]],seen=new Set([fromId]);
 while(queue.length){
  const route=queue.shift(),last=route.at(-1),at=cityMs+(route.length-1)*EDGE;
  if(last===toId)return {route,earliestArrivalAt:at,fare:taxiFare(route.length-1)};
  if(route.length>=13)continue;
  for(const id of getCityLocation(last).links){
   if(!isTransportStop(id)||seen.has(id)||!validateCityMove(last,id,new Date(at))||!validateCityMove(last,id,new Date(at+EDGE)))continue;
   if(conditionsEnabled&&(!cityEntryAllowed(worldId,id,at)||!cityEntryAllowed(worldId,id,at+EDGE)))continue;
   seen.add(id);queue.push([...route,id]);
  }
 }
 return null;
}
export function validTransportRoute(route,fromId,toId,cityMs){
 return Array.isArray(route)&&route.length>=2&&route.length<=13&&route[0]===fromId&&route.at(-1)===toId&&new Set(route).size===route.length&&route.every(isTransportStop)&&Number.isSafeInteger(cityMs)&&cityMs>=0&&cityMs<=8640000000000000-12*EDGE&&route.slice(1).every((id,i)=>validateCityMove(route[i],id,new Date(cityMs+i*EDGE))&&validateCityMove(route[i],id,new Date(cityMs+(i+1)*EDGE)));
}
