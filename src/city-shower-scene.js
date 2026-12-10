import {cityTimeAt,readCityClock,cityClockPending} from "./city-clock.js";
import {readConfirmedPrivatePosition} from "./city-private-position.js";
import {citySofiaId} from "./city-sofia-wardrobe.js";

export const showerRoom="homebathroom";
export const showerActivity="Принимает душ";
export const postShowerLabel="Короткое белое банное полотенце";
export const postShowerOutfitKey="home-after-shower-towel";
export const showerAngles=Object.freeze({
  "homebathroom-sofia-shower-front":"Три четверти",
  "homebathroom-sofia-shower-side":"Сбоку",
  "homebathroom-sofia-shower-back":"Со спины",
});
export const isShowerAngle=key=>typeof key==="string"&&Object.hasOwn(showerAngles,key);

// Starts only on a committed arrival for the shower, never just from the
// morning schedule, dialogue text or an ordinary bathroom visit.
export function isPostShowerPosition(world,realMs) {
  if(!world||!Number.isSafeInteger(realMs)||cityClockPending(world))return false;
  const person=world.per_character?.[citySofiaId],start=person?.sofia_shower;
  const clock=readCityClock(world.city_clock);
  if(!start||start.arrivedAt!==person.private_zone_at||start.clockRevision!==(clock?.revision??null)||
     person.current_activity!==showerActivity||
     readConfirmedPrivatePosition(person,new Date(realMs))?.locationId!==showerRoom)return false;
  const until=cityTimeAt(clock,realMs).getTime()-start.startedCityMs;
  return Number.isSafeInteger(start.startedCityMs)&&until>=5*60_000&&until<45*60_000;
}

export async function readPostShowerSceneAvailability({db,worldId,now=Date.now()}){
  if(typeof db!=="function"||!worldId)return false;
  try{
    const [positions,states]=await Promise.all([
      db("bot_city_positions",{world_id:"eq."+worldId,select:"world_id,location_id",limit:"2"}),
      db("bot_world_states",{world_id:"eq."+worldId,select:"world_id,world_state",limit:"2"}),
    ]);
    const ours=rows=>Array.isArray(rows)&&rows.length===1&&String(rows[0]?.world_id)===String(worldId);
    return ours(positions)&&positions[0].location_id===showerRoom&&ours(states)&&isPostShowerPosition(states[0].world_state,now);
  }catch{return false;}
}
