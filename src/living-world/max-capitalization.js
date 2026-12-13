// Fixed effective annual return for the owner's fictional bank account.
export const MAX_MONTHLY_RETURN = Math.expm1(Math.log(2.5) / 12);
const validTime = n => Number.isSafeInteger(n) && n >= 0 && n <= 8640000000000000;
export const MAX_CAPITALIZATION_MONTHS = 120000;
export const validCapitalizationMonth = n => Number.isSafeInteger(n) && n >= 0 && n <= MAX_CAPITALIZATION_MONTHS;

// Preserve the original calendar day and time; clip to the last day of
// short months without letting February permanently move an anniversary.
export function capitalizationAnniversary(start, month) {
  if (!validTime(start) || !validCapitalizationMonth(month)) return NaN;
  const d = new Date(start), day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + month, 1);
  const end = new Date(d);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  d.setUTCDate(Math.min(day, end.getUTCDate()));
  return d.getTime();
}

export function dueCapitalizationMonths(start, now) {
  if (!validTime(start) || !validTime(now) || now < start) return 0;
  const a = new Date(start), b = new Date(now);
  const gap = Math.min(MAX_CAPITALIZATION_MONTHS,
    (b.getUTCFullYear()-a.getUTCFullYear())*12 + b.getUTCMonth()-a.getUTCMonth());
  return Math.max(0, gap - (capitalizationAnniversary(start,gap) > now ? 1 : 0));
}

export function maxCapitalizationSetting(world, worldId) {
  const x = world?.living_world_max_capitalization;
  return x?.version === 1 && x.worldId === worldId && x.annualBps === 15000 &&
    typeof x.playerId === "string" && x.playerId === world.living_world_finance_player_id &&
    validTime(x.startCityMs) ? x : null;
}
