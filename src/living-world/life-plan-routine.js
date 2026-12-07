// Schedule an opportunity to work on a recorded plan, not its completion.
// Only an existing optional public leisure interval can be adapted.
const destinations={
 routine:{try_routine:["park","waterfront","cafe"]},
 learning:{practice:["cafe","park"]},
 errands:{complete_errand:["mall","center"]},
 leisure:{try_activity:["park","waterfront","mall","cafe"]}
};
export function applyLifePlanRoutine(routine,{hint,cityMs,registered=false}={}){
 if(!routine?.locationId||routine.locationId==="home"||routine.activity!=="Свободное время"||routine.meetingId||routine.needKind||routine.scheduledZoneId||registered)return routine;
 if(!hint||typeof hint.plan_id!=="string"||! /^[a-f0-9]{32}$/.test(hint.plan_id)||!Number.isSafeInteger(cityMs)||!Number.isFinite(Date.parse(hint.due_at))||cityMs>=Date.parse(hint.due_at)||hint.completed_steps!==1)return routine;
 if(!Object.hasOwn(destinations,hint.kind)||!Object.hasOwn(destinations[hint.kind],hint.next_step))return routine;
 const places=destinations[hint.kind][hint.next_step];
 // Preserve the usual destination if suitable. No arbitrary private room,
 // workplace, or additional trip outside the existing leisure interval.
 const original=routine.parentLocationId||routine.locationId;
 const locationId=places.includes(original)?original:places[0];
 return {...routine,locationId,parentLocationId:null,scheduledZoneId:null,lifePlanId:hint.plan_id,lifePlanStep:hint.next_step};
}
