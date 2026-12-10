import {cityAllowsLocalConversationInitiative} from "./city-initiative.js";
import {getCityLocation} from "./city-navigation.js";

const safeActivity = new Map([
  ["homekitchen",new Map([["заваривает чай","заваривает чай"],["готовит чай","готовит чай"],["режет лимон к чаю","режет лимон к чаю"]])],
  ["homeliving",new Map([["отдыхает в гостиной","отдыхает"],["читает книгу","читает книгу"],["смотрит телевизор","смотрит телевизор"]])],
  ["homebalcony",new Map([["вышла на балкон","стоит на балконе"],["смотрит на город","смотрит на город"]])],
  ["homehall",new Map([["готовится выйти из дома","собирается выйти"]])],
  ["bank",new Map([["заполняет бланк","заполняет бланк"]])],
  ["gym",new Map([["тренируется","тренируется"]])],
  ["gymweights",new Map([["тренируется","тренируется"],["силовая тренировка","тренируется"]])],
  ["gymcardio",new Map([["тренируется","тренируется"],["бегает на дорожке","бегает на дорожке"]])],
  ["cafe",new Map([["пьёт кофе","пьёт кофе"],["пьет кофе","пьёт кофе"],["читает книгу","читает книгу"]])],
  ["cafehall",new Map([["пьёт кофе","пьёт кофе"],["пьет кофе","пьёт кофе"],["читает книгу","читает книгу"]])],
  ["cafewindow",new Map([["пьёт кофе","пьёт кофе"],["пьет кофе","пьёт кофе"],["читает книгу","читает книгу"]])],
]);

// Never turn a plan, unrelated room activity or private body-care state into an observation.
export function readQuietPresenceActivity(locationId,activity){
 const key=typeof activity==="string"?activity.trim().toLocaleLowerCase("ru-RU"):"";
 const options=safeActivity.get(locationId);
 if(!options)return null;
 return options.get(key)||([...options.values()].includes(key)?key:null);
}

export function projectQuietPresenceActivity(visitor,person){
 const id=visitor?.locationId,location=getCityLocation(id);
 if(!location)return null;
 if(visitor.presenceSource==="local_confirmed"){
  if(!cityAllowsLocalConversationInitiative(id)||person?.private_zone_id!==id)return null;
 }else if(visitor.presenceSource==="observed"){
  if(location.private||person?.public_location_id!==id||Date.parse(person.public_location_at)!==Date.parse(visitor.observedAt))return null;
 }else return null;
 return readQuietPresenceActivity(id,person?.current_activity);
}
