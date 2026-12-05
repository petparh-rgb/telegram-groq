// The virtual city clock is separate from authentication, API throttles,
// message timestamps and other infrastructure using real UTC.
export const CITY_CLOCK_RATE = 4;
export const CITY_SKIP_HOURS = Object.freeze([1, 3, 6, 12]);
const HOUR = 3600000;
const validTime = n => Number.isSafeInteger(n) && n >= 0 && n <= 8640000000000000;
const validRevision = n => Number.isSafeInteger(n) && n >= 0;
export function readCityClock(raw) {
  if (!raw || typeof raw !== "object" || raw.rate !== CITY_CLOCK_RATE ||
      !validTime(raw.realAnchorMs) || !validTime(raw.cityAnchorMs) ||
      !validRevision(raw.revision)) return null;
  return {realAnchorMs:raw.realAnchorMs,cityAnchorMs:raw.cityAnchorMs,
    rate:CITY_CLOCK_RATE,revision:raw.revision};
}
export function createCityClock(realNow, cityNow = realNow) {
  if (!validTime(realNow) || !validTime(cityNow)) throw new TypeError("Invalid clock anchor");
  return {realAnchorMs:realNow,cityAnchorMs:cityNow,rate:CITY_CLOCK_RATE,revision:0};
}
export function cityTimeAt(clock, realNow) {
  const c=readCityClock(clock);
  if (!validTime(realNow)) throw new TypeError("Invalid real time");
  if (!c) return new Date(realNow);
  const cityMs=c.cityAnchorMs+Math.max(0,realNow-c.realAnchorMs)*c.rate;
  if (!validTime(cityMs)) throw new RangeError("City time out of range");
  return new Date(cityMs);
}
// Optimistic revision prevents duplicate or stale skip requests. The caller
// must compare the revision and persist this result under the world lock.
export function skipCityClock(clock, realNow, hours, expectedRevision) {
  const c=readCityClock(clock);
  if (!c || !validTime(realNow) || realNow<c.realAnchorMs ||
      !CITY_SKIP_HOURS.includes(hours) || c.revision!==expectedRevision ||
      !validRevision(c.revision+1)) return null;
  const target=cityTimeAt(c,realNow).getTime()+hours*HOUR;
  if(!validTime(target)) return null;
  return {...c,realAnchorMs:realNow,cityAnchorMs:target,revision:c.revision+1};
}
export function elapsedCityHours(lastCityMs, currentCityMs) {
  if (!validTime(lastCityMs) || !validTime(currentCityMs) || currentCityMs<lastCityMs)
    return null;
  return (currentCityMs-lastCityMs)/HOUR;
}
