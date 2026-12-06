import { getCityLocation } from "./city-navigation.js";
const normalized = name => String(name || "").trim().toLocaleLowerCase("ru-RU").replace(/ё/g,"е");
export function isFitnessLocation(id) {
  const loc=getCityLocation(id);
  return Boolean(loc&&(loc.id==="gym"||loc.parent==="gym"||["reception","gymlounge"].includes(loc.id)));
}
function isAtFitness(state){
  if(!state)return false;
  const id=state.private_zone_id||state.public_location_id;
  if(id)return isFitnessLocation(id);
  return /^(?:тренажерный зал(?: \(тц\))?|фитнес(?:-клуб)?|спортзал|gym)$/iu.test(normalized(state.location));
}
// This is a location consistency constraint, not proof of a shared activity.
export function trainerPresenceCompatible(characters, updates, previous={}){
  const sofia=characters.find(c=>normalized(c.name)==="софия");
  const roman=characters.find(c=>normalized(c.name)==="роман");
  if(!sofia||!roman)return true;
  if(!Object.hasOwn(updates||{},String(sofia.id))&&!Object.hasOwn(updates||{},String(roman.id)))return true;
  const position=c=>Object.hasOwn(updates||{},String(c.id))?updates[String(c.id)]:previous[String(c.id)];
  return !isAtFitness(position(sofia))||isAtFitness(position(roman));
}
