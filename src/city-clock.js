// The virtual city clock is separate from authentication, API throttles,
// message timestamps and other infrastructure using real UTC.
export const CITY_CLOCK_RATE = 4;
export const CITY_CLOCK_RATES = Object.freeze([4,8,10,12]);
export const validCityClockRate = rate => CITY_CLOCK_RATES.includes(rate);
export const CITY_SKIP_HOURS = Object.freeze([1, 3, 6, 12]);
const HOUR = 3600000;
const validTime = n => Number.isSafeInteger(n) && n >= 0 && n <= 8640000000000000;
const validRevision = n => Number.isSafeInteger(n) && n >= 0;
function normalizeCitySkipReplay(raw){
 if(!validTime(raw?.skippedFromCityMs))return null;
 const stored=raw.skipReplay;
 const toCityMs=stored?.toCityMs??raw.cityAnchorMs;
 const realMs=stored?.realMs??raw.realAnchorMs;
 const rate=stored?.rate??raw.rate;
 if(!validTime(toCityMs)||!validTime(realMs)||!validCityClockRate(rate)||
   realMs>raw.realAnchorMs||!CITY_SKIP_HOURS.includes((toCityMs-raw.skippedFromCityMs)/HOUR))return null;
 return {fromCityMs:raw.skippedFromCityMs,toCityMs,realMs,rate};
}
function carryCitySkipReplay(clock){
 const replay=normalizeCitySkipReplay(clock);
 if(!replay)return {};
 const {fromCityMs,...skipReplay}=replay;
 return {skippedFromCityMs:fromCityMs,skipReplay};
}
export function readCityClock(raw) {
  if (!raw || typeof raw !== "object" || !validCityClockRate(raw.rate) ||
      !validTime(raw.realAnchorMs) || !validTime(raw.cityAnchorMs) ||
      !validRevision(raw.revision) || (raw.paused!==undefined&&typeof raw.paused!=="boolean")) return null;
  return {...carryCitySkipReplay(raw),realAnchorMs:raw.realAnchorMs,cityAnchorMs:raw.cityAnchorMs,
    rate:raw.rate,revision:raw.revision,...(raw.paused===true?{paused:true,...(raw.manualPause===true?{manualPause:true}:{})}:{})};
}
export function createCityClock(realNow, cityNow = realNow) {
  if (!validTime(realNow) || !validTime(cityNow)) throw new TypeError("Invalid clock anchor");
  return {realAnchorMs:realNow,cityAnchorMs:cityNow,rate:CITY_CLOCK_RATE,revision:0};
}
export function cityTimeAt(clock, realNow) {
  const c=readCityClock(clock);
  if (!validTime(realNow)) throw new TypeError("Invalid real time");
  if (!c) return new Date(realNow);
  const cityMs=c.cityAnchorMs+(c.paused?0:Math.max(0,realNow-c.realAnchorMs)*c.rate);
  if (!validTime(cityMs)) throw new RangeError("City time out of range");
  return new Date(cityMs);
}
// Optimistic revision prevents duplicate or stale skip requests. The caller
// must compare the revision and persist this result under the world lock.
export function skipCityClock(clock, realNow, hours, expectedRevision) {
  const c=readCityClock(clock);
  if (!c || c.paused || !validTime(realNow) || realNow<c.realAnchorMs ||
      !CITY_SKIP_HOURS.includes(hours) || c.revision!==expectedRevision ||
      !validRevision(c.revision+1)) return null;
  const skippedFromCityMs=cityTimeAt(c,realNow).getTime();
  const target=skippedFromCityMs+hours*HOUR;
  if(!validTime(target)) return null;
  return {...c,realAnchorMs:realNow,cityAnchorMs:target,revision:c.revision+1,skippedFromCityMs,
    skipReplay:{toCityMs:target,realMs:realNow,rate:c.rate}};
}
// A speed or focus change can move the live anchor, but must not
// change the already accepted historical window awaiting route replay.
export function readCitySkipReplay(raw){
 const clock=readCityClock(raw);
 return clock?normalizeCitySkipReplay(clock):null;
}
export function elapsedCityHours(lastCityMs, currentCityMs) {
  if (!validTime(lastCityMs) || !validTime(currentCityMs) || currentCityMs<lastCityMs)
    return null;
  return (currentCityMs-lastCityMs)/HOUR;
}

// Keep the actual checkpoint and virtual checkpoint distinct. An interval
// projects fictional event offsets onto the real elapsed interval for storage
// in the existing real-time ledger. Virtual plan validation uses city dates.
export function citySimulationWindow(state, lastRealMs, realNow) {
  const clock=readCityClock(state?.city_clock);
  if(!validTime(realNow))throw new TypeError("Invalid real time");
  const previous=validTime(lastRealMs)?Math.min(lastRealMs,realNow):realNow;
  const cityNow=cityTimeAt(clock,realNow).getTime();
  const lastCity=clock&&validTime(state?.city_clock_checkpoint_ms)
    ? Math.min(cityNow,state.city_clock_checkpoint_ms)
    : Math.min(cityNow,previous);
  return {clock,realStart:previous,realEnd:realNow,cityStart:lastCity,cityEnd:cityNow,
    elapsedHours:(cityNow-lastCity)/HOUR};
}
export function eventRealTime(window,hoursAgo){
  const citySpan=window.cityEnd-window.cityStart;
  const fraction=citySpan>0?Math.max(0,Math.min(1,1-Number(hoursAgo)*HOUR/citySpan)):1;
  return new Date(Math.round(window.realStart+(window.realEnd-window.realStart)*fraction));
}
export function eventCityTime(window,realTime){
  const realSpan=window.realEnd-window.realStart;
  const fraction=realSpan>0?Math.max(0,Math.min(1,(realTime-window.realStart)/realSpan)):1;
  return new Date(Math.round(window.cityStart+(window.cityEnd-window.cityStart)*fraction));
}
export function cityClockNarrativePending(state){
  const clock=readCityClock(state?.city_clock);
  const processed=state?.city_clock_processed_revision;
  return Boolean(clock&&clock.revision>(validRevision(processed)?processed:0));
}

// Gameplay can resume after the rules-only pass, without claiming that
// provider-generated events were saved. A newer skip blocks again until its own pass.
export function cityClockPending(state){
  if(!cityClockNarrativePending(state))return false;
  return state.city_clock_operational_revision!==state.city_clock.revision;
}

// Pause/resume re-anchor at exactly the current city instant. Revision is
// reserved for manual time skips and must not trigger simulation catch-up.
export function setCityClockPaused(clock,realNow,paused){
 const c=readCityClock(clock);
 if(!c||!validTime(realNow)||realNow<c.realAnchorMs||typeof paused!=="boolean")return null;
 if(Boolean(c.paused)===paused)return c;
 const next={...c,realAnchorMs:realNow,cityAnchorMs:cityTimeAt(c,realNow).getTime()};
 if(paused)next.paused=true;else {delete next.paused;delete next.manualPause;}
 return next;
}
export function cityFocusRequired({activeStory=false,activeCall=false,transition=false,manualPause=false}={}){
 return manualPause===true||Boolean(activeStory||activeCall||transition);
}

// Change only the pace from the exact current instant. A rate change is not a
// skip and must not invalidate routes or create a catch-up revision.
export function setCityClockRate(clock,realNow,rate){
 const c=readCityClock(clock);
 if(!c||!validCityClockRate(rate)||!validTime(realNow)||realNow<c.realAnchorMs)return null;
 if(c.rate===rate)return c;
 return {...c,rate,realAnchorMs:realNow,cityAnchorMs:cityTimeAt(c,realNow).getTime()};
}
