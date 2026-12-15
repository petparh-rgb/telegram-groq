import {bankBetrayalField,bankCaseSofiaSeparation} from "./living-world/bank-betrayal-case.js";
import {citySofiaId} from "./city-sofia-wardrobe.js";
import {readDesire} from "./character-desire.js";
import {projectClubIntoxication,nightClubDesire} from "./night-club.js";
import {cityTimeAt} from "./city-clock.js";
import {projectWorldLocation} from "./city-world-location.js";
// Read-only presentation of stored character facts. Never expose private memories,
// secrets, hidden motives, or infer a relationship from a missing row.
const text=(value,max)=>typeof value==="string"&&value.trim()?value.trim().slice(0,max):null;
const metric=value=>value!==null&&value!==undefined&&value!==""&&Number.isFinite(Number(value))&&Number(value)>=0&&Number(value)<=100?Number(value):null;
export function projectCityProfile(person,relation,state,now=new Date()){
  const age=Number(person?.age);
  const elapsed=now.getTime()-Date.parse(state?.last_simulated_at||"");
  const fresh=Number.isFinite(elapsed)&&elapsed>=0&&elapsed<=4*3600000;
  const world=state?.world_state,id=String(person?.id);
  const cityNow=cityTimeAt(world?.city_clock,now.getTime());
  const intoxication=projectClubIntoxication(world?.club_intoxication?.[id],cityNow);
  const confirmedLocationId=projectWorldLocation(state,id,now)?.locationId;
  const club=nightClubDesire(person,world?.character_desire?.[id],{confirmedLocationId,cityNow,intoxication});
  return {
    age:Number.isInteger(age)&&age>=18&&age<=120?age:null,
    profession:text(person?.profession,180),
    personality:text(person?.personality,2000),
    mood:fresh?text(state?.world_state?.per_character?.[String(person?.id)]?.current_mood,160):null,
    trust:metric(relation?.trust),affection:metric(relation?.affection),tension:metric(relation?.tension),
    desire:readDesire(world?.character_desire?.[id]),
    ...(id===citySofiaId&&bankCaseSofiaSeparation(world,state?.world_id??world?.[bankBetrayalField]?.worldId,cityNow.getTime())?{familyStatus:"separated"}:{}),
    ...(intoxication?{intoxication:intoxication.level}:{}),
    ...(club.nightClubEffect?{clubEffect:true}:{}),
  };
}
export function sanitizeCityProfile(profile){
  return {
    age:Number.isInteger(profile?.age)&&profile.age>=18&&profile.age<=120?profile.age:null,
    profession:text(profile?.profession,180),personality:text(profile?.personality,2000),mood:text(profile?.mood,160),
    trust:metric(profile?.trust),affection:metric(profile?.affection),tension:metric(profile?.tension),
    desire:readDesire(profile?.desire),
    ...(profile?.familyStatus==="separated"?{familyStatus:"separated"}:{}),
    ...(Number.isInteger(profile?.intoxication)&&profile.intoxication>=0&&profile.intoxication<=100?{intoxication:profile.intoxication}:{}),
    ...(profile?.clubEffect===true?{clubEffect:true}:{}),
  };
}
