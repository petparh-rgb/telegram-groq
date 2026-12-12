import {appendCityText} from "../city-text-inbox.js";
import {formatCityClock,getCityLocation} from "../city-navigation.js";

export function appendResidentInvitationMessages({world,worldId,roster,cityMs,before,after,includeNew=true,includeResponses=true}={}){
 let next=world;
 const old=new Map((before?.items??[]).map(r=>[r.id,r]));
 for(const r of after?.items??[]){
  const prior=old.get(r.id);
  if(r.plan?.activity==="interview")continue; // Journalist owns their invitations.
  const place=getCityLocation(r.plan?.location_id);
  const startsAt=new Date(r.plan?.starts_at);
  if(!place||!Number.isFinite(startsAt.getTime()))continue;
  const time=formatCityClock(startsAt);
  if(includeNew&&!prior&&r.status==="pending"){
   next=appendCityText({world:next,worldId,roster,cityMs,senderId:r.hostId,recipientId:r.guestId,
    eventKey:"resident-invite:"+r.id,text:"Как насчёт встречи в «"+place.name+"» в "+time+" (время города)?"});
  }
  if(includeResponses&&prior?.status==="pending"&&["accepted","declined"].includes(r.status)){
   next=appendCityText({world:next,worldId,roster,cityMs,senderId:r.guestId,recipientId:r.hostId,
    eventKey:"resident-invite-response:"+r.id,text:r.status==="accepted"
      ?"Да, подходит. Встречаемся в «"+place.name+"» в "+time+" (время города).":"В этот раз не получится."});
  }
 }
 return next;
}
