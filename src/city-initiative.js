import { createHash } from "node:crypto";

import { getCityLocation } from "./city-navigation.js";

const localConversationRooms=new Set(["homehall","homeliving","homekitchen","homebalcony"]);
export const cityAllowsLocalConversationInitiative=id=>localConversationRooms.has(id);
export function hasCityInitiativePresence(visitor,locationId){
  const location=getCityLocation(locationId);
  return Boolean(visitor && location && locationId!=="home" && visitor.locationId===locationId &&
    (location.private ? cityAllowsLocalConversationInitiative(locationId)&&visitor.presenceSource==="local_confirmed" : visitor.presenceSource==="observed"));
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bounded=(value,fallback)=>value==null||value===""||!Number.isFinite(Number(value))?fallback:Math.max(0,Math.min(100,Number(value)));
const unit=key=>createHash("sha256").update(key).digest().readUInt32BE(0)/4294967296;

// Respect the existing resident profile scale; do not infer traits from a name.
export function normalizeResidentInitiative(value){
  if(value==null||value===""||!/^\d+$/.test(String(value).trim()))return 8;
  const n=Number(value);return n>=1&&n<=10?n:8;
}

export function canResidentStartCityConversation(relation={},currentMood=""){
  const mood=String(currentMood||"").toLocaleLowerCase("ru-RU");
  return bounded(relation?.trust,50)>=20&&bounded(relation?.tension,0)<70&&
    !/зл[а-яё]*|раздраж|устал|тревож|не хочет общаться|подавлен|измотан/u.test(mood);
}

// One stable opportunity per half-hour, location and shared world. It is
// an offer, not a completed encounter or a new memory until accepted.
export function chooseCityInitiative({worldId,locationId,visitors=[],relations=[],moods={},now=new Date(),paused=false,sponsorSignals={}}) {
  if(paused||!worldId||!locationId||locationId==="home"||!Number.isFinite(now.getTime()))return null;
  const slot=Math.floor(now.getTime()/1800000);
  const candidates=[];
  for(const visitor of visitors){
    if(!uuid.test(String(visitor.characterId||"")))continue;
    const id=String(visitor.characterId);
    const relation=relations.find(row=>String(row.character_id)===id)||{};
    const trust=bounded(relation.trust,50);
    const affection=bounded(relation.affection,0);
    const tension=bounded(relation.tension,0);
    const mood=String(moods[id]?.current_mood||"").toLocaleLowerCase("ru-RU");
    if(!canResidentStartCityConversation(relation,mood))continue;
    // A real position is required for autonomous offers. Routine availability
    // remains distinct from the observed position's human-readable label.
    if(!hasCityInitiativePresence(visitor,locationId)||visitor.initiativeEligible!==true)continue;
    const free=true;
    const positive=/радост|весел|спокой|довол|общитель|хорошее/.test(mood);
    const support=sponsorSignals[id];
    const respect=Math.min(.10,bounded(support?.respect,0)*.001+bounded(support?.loyalty,0)*.0015);
    const baseline=.20+trust*.003+affection*.003-tension*.004+(positive?.12:0)+(free?.12:0)+respect;
    // Scale relative to the historical default of eight. Low initiative
    // reduces frequency but does not forbid an ordinary social interaction.
    const initiative=normalizeResidentInitiative(visitor.initiative);
    const chance=Math.max(.04,Math.min(.85,baseline*(.30+.0875*initiative)));
    const key=String(worldId)+"|"+locationId+"|"+slot+"|"+id;
    const draw=unit(key);
    if(draw>=chance)continue;
    candidates.push({characterId:id,offerId:String(slot),priority:draw/chance});
  }
  candidates.sort((a,b)=>a.priority-b.priority||a.characterId.localeCompare(b.characterId));
  const selected=candidates[0];
  return selected?{characterId:selected.characterId,offerId:selected.offerId}:null;
}

export const CITY_INVITATION_COOLDOWN_MS = 12 * 60 * 60 * 1000;

export function cityInvitationDue(state, now = new Date()) {
  const time = now.getTime();
  if (!Number.isFinite(time)) return false;
  return [state?.last_city_invitation_at, state?.last_contact_at].every(value => {
    const previous = Date.parse(value || "");
    return !Number.isFinite(previous) || time - previous >= CITY_INVITATION_COOLDOWN_MS;
  });
}

// Select at most one invitation across public locations, only from an
// established relationship. This does not move Max or open a story.
export function chooseCityInvitation({worldId,currentLocationId,visitors=[],relations=[],moods={},now=new Date(),state={},paused=false}) {
  if(paused || !cityInvitationDue(state,now)) return null;
  const known = relations.filter(row => bounded(row.trust,0)>=35);
  const knownIds = new Set(known.map(row=>String(row.character_id)));
  const locations = [...new Set(visitors.filter(v=>v.presenceSource==="observed").map(v=>v.locationId).filter(id=>id&&id!=="home"))].sort();
  const candidates = [];
  for(const locationId of locations){
    const people=visitors.filter(v=>v.locationId===locationId&&knownIds.has(String(v.characterId)));
    const offer=chooseCityInitiative({worldId,locationId,visitors:people,relations:known,moods,now});
    const person=people.find(v=>v.characterId===offer?.characterId);
    if(person)candidates.push({...offer,locationId,name:person.name,activity:person.activity});
  }
  candidates.sort((a,b)=>{
    const local=Number(b.locationId===currentLocationId)-Number(a.locationId===currentLocationId);
    return local||unit(worldId+"|"+a.offerId+"|"+a.characterId)-unit(worldId+"|"+b.offerId+"|"+b.characterId)||a.characterId.localeCompare(b.characterId);
  });
  return candidates[0]||null;
}
