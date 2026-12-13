import {showerActivity,showerRoom} from "../city-shower-scene.js";
import {getCityLocation,validateCityMove} from "../city-navigation.js";
import {isPublicMovementLocation} from "../city-world-location.js";
import {getCityRoutine,isSofiaSharedHomeResident} from "../city-routines.js";
import {isSofiaHomeMorning} from "../shared-home-presence.js";

const H=3600000;
const topics=Object.freeze({
  cafe:[[/окн|почит|книг/u,"cafewindow"],[/террас|воздух/u,"cafepatio"],[/сто[йя]к|заказ/u,"cafecounter"],[/встрет|столик|бесед/u,"cafehall"]],
  restaurant:[[/террас|воздух/u,"restterrace"],[/барн|у бара/u,"restbar"],[/ужин|обед|столик|меню/u,"resthall"]],
  mall:[[/кино|фильм|сеанс/u,"mallcinema"],[/обед|перекус|фуд.кор/u,"mallfood"],[/магазин|покупк|витрин/u,"mallshops"]],
  gym:[[/кардио|дорожк|велотренаж/u,"gymcardio"],[/силов|гантел|тяга|штанг/u,"gymweights"],[/растяж|группов|йог/u,"gymstudio"],[/отдых|пауз/u,"gymlounge"]],
  office:[[/отдых|обед|пауз|перерыв/u,"officebreak"],[/работ|документ|проект/u,"officework"]],
  park:[[/бег|тренир|спорт/u,"parksport"],[/пруд|утк/u,"parklake"],[/сад|цвет/u,"parkgarden"],[/скам|отдых|книг/u,"parkbenches"],[/фонтан/u,"parkfountain"]],
  waterfront:[[/пляж|берег/u,"waterbeach"],[/причал|лодк/u,"waterpier"],[/скам|книг|отдых/u,"waterbenches"],[/вид|закат/u,"waterview"]],
  center:[[/магазин|витрин|покупк/u,"centerstreet"],[/транспорт|автобус/u,"centerstop"],[/площадь|ярмарк/u,"centersquare"]],
  residential:[[/парков|автомоб/u,"resparking"],[/сквер|зелень/u,"ressquare"],[/двор/u,"resyard"],[/прогул/u,"reswalk"]],
  nightclub:[[/танц/u,"clubdance"],[/барн|у бара/u,"clubbar"],[/отдых|бесед|пауз/u,"clublounge"]],
});
function building(id){
  const place=getCityLocation(id);
  return place?.parent||(["reception","gymlounge"].includes(id)?"gym":String(id).startsWith("club")?"nightclub":place?.id);
}
export function isOrdinaryPublicRoomChange(from,to){
  return from!==to&&isPublicMovementLocation(from)&&isPublicMovementLocation(to)&&building(from)===building(to);
}

// The resident's current confirmed activity can steer their next ordinary
// room. It neither confirms a position nor overrides an authorized booking.
export function choosePublicRoutineRoom(routine,person,realMs){
  if(!routine?.locationId||routine.scheduledZoneId||routine.meetingId||routine.needKind)return routine;
  const parent=building(routine.locationId);
  if(!Object.hasOwn(topics,parent))return routine;
  const observed=Date.parse(person?.last_background_update_at||"");
  const actualPlace=person?.public_location_id||person?.living_world_last_public_position?.locationId;
  const fresh=Number.isFinite(observed)&&realMs>=observed&&realMs-observed<=2*H&&building(actualPlace)===parent;
  const text=(fresh&&typeof person.current_activity==="string"?person.current_activity:routine.activity||"").toLocaleLowerCase("ru-RU");
  const room=topics[parent].find(([pattern])=>pattern.test(text))?.[1];
  if(!room||!isPublicMovementLocation(room)||building(room)!==parent)return routine;
  return {...routine,parentLocationId:parent,locationId:room};
}

const sharedCommonRooms=new Set(["homehall","homeliving","homekitchen","homebalcony"]);
const homeOriginRooms=new Set(["home",...sharedCommonRooms,"homebedroom","homebathroom"]);
export const isSharedCommonRoom=id=>sharedCommonRooms.has(id);
const supported=id=>homeOriginRooms.has(id)||id==="residential";

export function householdRoomObjective(profile,world,cityMs){
  const date=new Date(cityMs);
  const morning=isSofiaHomeMorning(profile,date);
  const returning=!morning&&isSofiaSharedHomeResident(profile)&&getCityRoutine(profile,date)?.plannedHomeRest===true;
  if(!morning&&!returning)return null;
  const scene=world?.sofia_private_encounters?.at?.(-1);
  if(scene?.sofiaId===String(profile.id)&&!scene.endedAt)return null;
  // An evening return enters through the hall, not straight into a private room.
  if(returning)return {locationId:"homehall",activity:"Вернулась домой",eveningReturn:true};
  const hour=date.getUTCHours(),minute=date.getUTCMinutes();
  if(hour===6&&minute>=5&&minute<55)return {locationId:showerRoom,activity:showerActivity};
  if(hour===8&&minute>=15&&minute<40)return {locationId:"homebathroom",activity:"Ненадолго зашла в туалет"};
  return hour<7?{locationId:"homekitchen",activity:"Заваривает чай"}:
    hour<8?{locationId:"homeliving",activity:"Отдыхает в гостиной"}:
    hour<9?{locationId:"homebalcony",activity:"Вышла на балкон"}:
    {locationId:"homehall",activity:"Готовится выйти из дома"};
}

export function householdRoomOrigin(person,realMs){
  if(!person||person.living_world_trip_id)return null;
  const id=person.private_zone_id||(person.shared_home_at?"home":null);
  if(!id||!homeOriginRooms.has(id)||person.public_location_id)return null;
  const at=id==="home"?person.shared_home_at:person.private_zone_at;
  const ms=Date.parse(at||"");
  return Number.isFinite(ms)&&realMs>=ms&&realMs-ms<=2*H?{locationId:id,observedAt:at}:null;
}

export function householdRoute(from,to,cityMs){
  if(!supported(from)||from===to||!Number.isSafeInteger(cityMs))return [];
  const path=from==="home"?[from,to]:[from,"home",to];
  return validHouseholdRoute(path,from,to,cityMs)?path:[];
}

export function validHouseholdRoute(path,from,to,cityMs){
  // Only from inside Sofia's own home at the scheduled bathroom times.
  const date=new Date(cityMs), hour=date.getUTCHours(), minute=date.getUTCMinutes();
  const bathroom=to==="homebathroom"&&homeOriginRooms.has(from)&&
    (hour===6&&minute>=5&&minute<55||hour===8&&minute>=15&&minute<40);
  return Array.isArray(path)&&supported(from)&&(isSharedCommonRoom(to)||bathroom)&&from!==to&&
    path[0]===from&&path.at(-1)===to&&(from==="home"?path.length===2:path.length===3&&path[1]==="home")&&
    path.slice(1).every((id,i)=>Boolean(validateCityMove(path[i],id,new Date(cityMs))));
}
