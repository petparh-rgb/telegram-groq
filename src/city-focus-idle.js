// Real-time inactivity is independent of the paused virtual clock.
// The latest committed reply also grants the player a full response window.
export const CITY_FOCUS_IDLE_MS=10*60*1000;
export function focusIdleExpired({now,activity=[],busy=false}={}){
 if(busy||!Number.isSafeInteger(now)||now<0||!Array.isArray(activity)||!activity.length)return false;
 const times=activity.filter(v=>v!==null&&v!==undefined).map(v=>typeof v==="number"?v:typeof v==="string"?Date.parse(v):NaN);
 if(!times.length||times.some(v=>!Number.isSafeInteger(v)||v<0||v>now))return false;
 return now-Math.max(...times)>=CITY_FOCUS_IDLE_MS;
}
