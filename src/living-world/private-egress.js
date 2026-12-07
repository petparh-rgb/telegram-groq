// Neutral egress from an explicitly saved room. No private room is selected
// as a destination for an autonomous visit. Internal path stays server-side.
import {getCityLocation,validateCityMove} from "../city-navigation.js";
import {isPublicMovementLocation} from "../city-world-location.js";
import {readConfirmedPrivatePosition} from "../city-private-position.js";
import {findDecisionRoute} from "./resident-planner.js";
const STEP=5*60000;
const room=id=>Boolean(getCityLocation(id)?.private||id==="clubrestroom");
export function readPrivateExitOrigin(person,profile,realMs){
 if(!person||person.public_location_id||person.living_world_trip_id)return null;
 const privatePoint=readConfirmedPrivatePosition(person,new Date(realMs));
 if(privatePoint)return privatePoint;
 if(person.private_zone_id)return null;
 if(String(profile?.name??"").trim().toLocaleLowerCase("ru-RU")!=="софия")return null;
 const at=Date.parse(person.shared_home_at||"");
 return Number.isFinite(at)&&at>=0&&at<=realMs&&realMs-at<=7200000?{locationId:"home",observedAt:new Date(at).toISOString()}:null;
}
export function findPrivateExitPath(from,goal,cityMs){
 if(!room(from)||!isPublicMovementLocation(goal)||!Number.isSafeInteger(cityMs))return [];
 const q=[[from]],seen=new Set([from]);
 while(q.length){
  const path=q.shift(),last=path.at(-1),start=cityMs+(path.length-1)*STEP,end=start+STEP;
  if(path.length>12)continue;
  for(const id of [...(getCityLocation(last)?.links||[])].sort()){
   if(seen.has(id)||!validateCityMove(last,id,new Date(start))||!validateCityMove(last,id,new Date(end)))continue;
   seen.add(id);
   if(isPublicMovementLocation(id)){
    const rest=findDecisionRoute(id,goal,end);
    if(rest.length&&rest.every(isPublicMovementLocation))return [...path,id];
   }else if(room(id))q.push([...path,id]);
  }
 }
 return [];
}
export function validPrivateExitPath(path,from,to,departCityMs,arrivalCityMs){
 if(!Array.isArray(path)||path.length<2||path.length>12||new Set(path).size!==path.length||
  path[0]!==from||path.at(-1)!==to||!path.slice(0,-1).every(room)||!isPublicMovementLocation(to)||
  !Number.isSafeInteger(departCityMs)||!Number.isSafeInteger(arrivalCityMs)||
  arrivalCityMs<departCityMs+(path.length-1)*STEP)return false;
 return path.slice(1).every((id,i)=>validateCityMove(path[i],id,new Date(departCityMs+i*STEP))&&validateCityMove(path[i],id,new Date(departCityMs+(i+1)*STEP)))&&
  Boolean(validateCityMove(path.at(-2),to,new Date(arrivalCityMs)));
}
