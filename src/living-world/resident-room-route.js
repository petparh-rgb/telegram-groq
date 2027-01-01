import {isVictoriaHouseholdResident} from "../city-victoria-household.js";
import {bankBetrayalField,bankCaseSofiaSeparation} from "./bank-betrayal-case.js";
import {showerActivity,showerRoom} from "../city-shower-scene.js";
import {getCityLocation,validateCityMove} from "../city-navigation.js";
import {isPublicMovementLocation} from "../city-world-location.js";
import {getCityRoutine,isSofiaSharedHomeResident,isSofiaEveningReturnWindow} from "../city-routines.js";
import {citySofiaId} from "../city-sofia-wardrobe.js";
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
  if(profile?.id===citySofiaId&&bankCaseSofiaSeparation(world,world?.[bankBetrayalField]?.worldId,cityMs))return null;
  const date=new Date(cityMs);
  // Victoria has a private nighttime bedroom destination; Sofia-specific routines stay unchanged.
  if(isVictoriaHouseholdResident(profile)&&profile.cityAddresses?.home?.unitId==="home"){
    return getCityRoutine(profile,date)?.plannedHomeRest===true?{locationId:"homebedroom",activity:"Возвращается в спальню отдыхать",eveningReturn:true}:null;
  }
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

export function sofiaHomeReturnDue(world,cityMs){
  if(bankCaseSofiaSeparation(world,world?.[bankBetrayalField]?.worldId,cityMs))return false;
  const person=world?.per_character?.[citySofiaId],trip=world?.living_world_execution?.journeys?.[citySofiaId];
  if(trip?.sofiaHomeReturn===true)return true;
  return Boolean(person&&Number.isSafeInteger(cityMs)&&isSofiaEveningReturnWindow(new Date(cityMs))&&
    !person.living_world_home_rest&&!person.living_world_vacation_id&&!person.living_world_trip_id&&!trip);
}

// A background model can leave a bedroom label without a usable room ID.
// Resume only an otherwise unlocated Sofia at her own district checkpoint,
// observed soon after her last committed departure. It is routing evidence
// only; neither a fresh public sighting nor an arrival at the house.
export function readSofiaHomeReturnRecovery(profile,person,realMs){
  if(profile?.id!==citySofiaId||!isSofiaSharedHomeResident(profile)||!person||
    !["Спальня Софии","Местоположение не подтверждено"].includes(person.location)||
    person.public_location_id||person.public_location_at||person.private_zone_id||person.private_zone_at||
    person.shared_home_at||person.living_world_home_rest||person.living_world_home_egress||
    person.living_world_trip_id||person.living_world_vacation_id||person.city_npc_home_arrival)return null;
  const point=person.living_world_last_public_position,move=Date.parse(person.living_world_last_move_at||"");
  const at=Date.parse(point?.observedAt||""),contact=Date.parse(person.last_contact_at||"");
  return point?.locationId==="residential"&&Number.isFinite(move)&&Number.isFinite(at)&&move<=at&&
    at-move<=45*60_000&&at<=realMs&&realMs-at<=48*H&&(!Number.isFinite(contact)||contact<=at)
    ?{locationId:"residential",observedAt:point.observedAt,recoveredOrigin:true,sharedHomeReturnRecovery:true}:null;
}

export function hasCommittedSofiaPosition(person,allowBedroom=false){
  const point=person?.living_world_last_public_position;
  const lastMove=Date.parse(person?.living_world_last_move_at||"");
  const date=value=>Date.parse(value||"");
  return Number.isFinite(lastMove)&&Boolean(
    person.public_location_id&&person.public_location_id===point?.locationId&&
      person.public_location_at===point.observedAt&&date(point.observedAt)>=lastMove||
    (isSharedCommonRoom(person.private_zone_id)||allowBedroom&&person.private_zone_id==="homebedroom")&&person.private_zone_id===person.city_npc_home_arrival?.locationId&&
      person.private_zone_at===person.city_npc_home_arrival.at&&date(person.private_zone_at)>=lastMove);
}
export function householdRoomOrigin(person,realMs){
  if(!person||person.living_world_trip_id)return null;
  const id=person.private_zone_id||(person.shared_home_at?"home":null);
  if(!id||!homeOriginRooms.has(id)||person.public_location_id)return null;
  const at=id==="home"?person.shared_home_at:person.private_zone_at;
  const ms=Date.parse(at||"");
  return Number.isFinite(ms)&&realMs>=ms&&realMs-ms<=2*H?{locationId:id,observedAt:at}:null;
}

export function householdRoute(from,to,cityMs,profile){
  if(!supported(from)||from===to||!Number.isSafeInteger(cityMs))return [];
  const path=from==="home"?[from,to]:[from,"home",to];
  return validHouseholdRoute(path,from,to,cityMs,profile)?path:[];
}

export function validHouseholdRoute(path,from,to,cityMs,profile){
  // Only from inside Sofia's own home at the scheduled bathroom times.
  const date=new Date(cityMs), hour=date.getUTCHours(), minute=date.getUTCMinutes();
  const bathroom=to==="homebathroom"&&homeOriginRooms.has(from)&&
    (hour===6&&minute>=5&&minute<55||hour===8&&minute>=15&&minute<40);
  const bedroom=to==="homebedroom"&&isVictoriaHouseholdResident(profile)&&profile.cityAddresses?.home?.unitId==="home";
  return Array.isArray(path)&&supported(from)&&(isSharedCommonRoom(to)||bathroom||bedroom)&&from!==to&&
    path[0]===from&&path.at(-1)===to&&(from==="home"?path.length===2:path.length===3&&path[1]==="home")&&
    path.slice(1).every((id,i)=>Boolean(validateCityMove(path[i],id,new Date(cityMs))));
}
