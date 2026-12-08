// Real-time inactivity is independent of the paused virtual clock.
// The latest committed reply also grants the player a full response window.
export const CITY_FOCUS_IDLE_MS=10*60*1000;
export function focusIdleExpired({now,activity=[],busy=false}={}){
 if(busy||!Number.isSafeInteger(now)||now<0||!Array.isArray(activity)||!activity.length)return false;
 const times=activity.filter(v=>v!==null&&v!==undefined).map(v=>typeof v==="number"?v:typeof v==="string"?Date.parse(v):NaN);
 if(!times.length||times.some(v=>!Number.isSafeInteger(v)||v<0||v>now))return false;
 return now-Math.max(...times)>=CITY_FOCUS_IDLE_MS;
}

/** Check independent accounts in bounded parallel groups.
 * Preserve the active-story short circuit for each account and never treat
 * an unconfirmed read as evidence that the city is idle.
 */
export async function readFocusAcrossAccounts(ids,{readActiveStory,readCalls,isLiveCall}){
 for(let offset=0;offset<ids.length;offset+=3){
  const results=await Promise.allSettled(ids.slice(offset,offset+3).map(async id=>{
   if(await readActiveStory(id))return true;
   const calls=await readCalls(id);
   if(!Array.isArray(calls)||calls.length>=100)throw new Error("Unconfirmed city focus");
   return calls.some(isLiveCall);
  }));
  if(results.some(result=>result.status==="fulfilled"&&result.value===true))return true;
  const failed=results.find(result=>result.status==="rejected");
  if(failed)throw failed.reason;
 }
 return false;
}

// Local busy state is sufficient to decline a background task, never to
// authorize it. Check the authoritative focus and then local state again.
export async function canRunIdleTask({locallyBusy,readFocus}){
 if(locallyBusy())return false;
 if(await readFocus()!==false)return false;
 return !locallyBusy();
}
