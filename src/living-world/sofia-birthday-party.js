import {playerMeetingReservations} from "../city-player-invitations.js";
import {projectCityBirthdays} from "../city-calendar.js";
import {groupPlanId,mergePublicGroupPlans} from "../city-group-plans.js";
import {resolveSofiaFriends} from "./sofia-friends.js";
import {residentIsVacationing} from "./vacation-flow.js";

const H=3600000,D=24*H;
const dayKey=t=>new Date(t).toISOString().slice(0,10);
export function upcomingSofiaBirthday(world,roster,cityMs){
 if(!Number.isSafeInteger(cityMs)||!Array.isArray(roster))return null;
 const people=roster.filter(p=>String(p?.name||"").trim().toLocaleLowerCase("ru-RU")==="софия");
 if(people.length!==1)return null;
 return projectCityBirthdays(people,new Date(cityMs),world?.city_birthdays)[0]??null;
}
export function mayPlanSofiaBirthday(world,cityMs){
 if(!Number.isSafeInteger(cityMs)||!world?.city_birthdays||typeof world.city_birthdays!=="object")return false;
 const days=[dayKey(cityMs),dayKey(cityMs+D)];
 return Object.values(world.city_birthdays).some(date=>typeof date==="string"&&days.some(d=>d>=date&&d.slice(5)===date.slice(5)&&world.city_sofia_birthday_party?.date!==d));
}
export function advanceSofiaBirthdayParty({world,roster,cityMs}={}){
 const birthday=upcomingSofiaBirthday(world,roster,cityMs);
 if(!birthday)return world;
 const date=birthday.startsAt.slice(0,10);
 if(world.city_sofia_birthday_party?.date===date||residentIsVacationing(world,birthday.characterId))return world;
 const friends=resolveSofiaFriends(roster).filter(f=>f.sofiaId===birthday.characterId&&!residentIsVacationing(world,f.friendId));
 const at=Date.parse(birthday.startsAt),now=new Date(cityMs);
 if(!friends.length)return world;
 const before=mergePublicGroupPlans(world.public_group_plans,[],roster,now);
 for(const offset of [19.5,20,20.5,21]){
   const startsAt=at+offset*H,end=startsAt+H;
   if(startsAt-cityMs<.75*H||end-cityMs>D)continue;
   for(const guests of [friends,...friends.map(f=>[f])]){
     const plan={participant_ids:[birthday.characterId,...guests.map(f=>f.friendId)].sort(),location_id:"restaurant",activity:"meal",
       starts_at:new Date(startsAt).toISOString(),ends_at:new Date(end).toISOString()};
     const plans=mergePublicGroupPlans(before,[plan],roster,now,{reserved:playerMeetingReservations(world,cityMs)});
     if(plans.length!==before.length+1)continue;
     return {...world,public_group_plans:plans,city_sofia_birthday_party:{date,planId:groupPlanId(plan),plan}};
   }
 }
 return world;
}
export function formatSofiaBirthdayContext(world,roster,actorId,cityMs){
 const b=upcomingSofiaBirthday(world,roster,cityMs);
 if(!b||String(actorId)!==b.characterId)return "";
 const starts=Date.parse(b.startsAt),party=world.city_sofia_birthday_party;
 const today=starts<=cityMs;
 const planning=party?.date===b.startsAt.slice(0,10)&&Date.parse(party.plan?.ends_at)>cityMs&&
   world.public_group_plans?.some(p=>groupPlanId(p)===party.planId);
 return "ТВОЙ ДЕНЬ РОЖДЕНИЯ: "+(today?"сегодня":"игровая дата "+b.startsAt.slice(0,10))+". "+
   (planning?"У тебя запланирован праздничный ужин с подругами в ресторане в "+party.plan.starts_at.slice(11,16)+". Можешь рассказать Максу о своих планах; его участие не подразумевается. ":"")+
   "Реагируй на поздравления и свои планы естественно. Запись даты или плана не означает, что праздник уже прошёл, кто-то приехал или подарил подарок.";
}
export const labelSofiaBirthdayPlans=(rows,world)=>rows.map(row=>row.planId&&row.planId===world?.city_sofia_birthday_party?.planId?{...row,activity:"🎂 Праздничный ужин Софии"}:row);
