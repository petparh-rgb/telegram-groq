import {readDesire} from "./character-desire.js";

export const NIGHT_CLUB_ID="nightclub";
export const NIGHT_CLUB_OPEN_HOUR=22;
export const NIGHT_CLUB_CLOSE_HOUR=6;

export function isNightClubOpen(cityNow){
  const hour=cityNow instanceof Date?cityNow.getUTCHours():NaN;
  return Number.isFinite(hour)&&(hour>=NIGHT_CLUB_OPEN_HOUR||hour<NIGHT_CLUB_CLOSE_HOUR);
}

export function eligibleNightClubVisitor(character){
  const age=String(character?.age??"").trim();
  return /^\d{1,3}$/.test(age)&&Number(age)>=18&&Number(age)<=120&&
    !["макс","max"].includes(String(character?.name||"").trim().toLocaleLowerCase("ru-RU"))&&Boolean(character?.id);
}

// The temporary setting applies to confirmed presence, not a calendar
// forecast. Never overwrite the owner's saved value or automatic/manual mode.
export function nightClubDesire(character,base,{confirmedLocationId,cityNow}={}){
  const saved=readDesire(base);
  const active=eligibleNightClubVisitor(character)&&confirmedLocationId===NIGHT_CLUB_ID&&isNightClubOpen(cityNow);
  return {...saved,effectiveValue:active?100:saved.value,nightClubEffect:active};
}
