// Preserve a resident's own goals through incomplete background responses.
// A missing field is not a decision to abandon a goal.
const text=(v,max)=>typeof v==="string"?v.trim().slice(0,max):"";
const normalize=v=>v.normalize("NFKC").toLocaleLowerCase("ru-RU").replace(/ё/g,"е").replace(/[^\p{L}\p{N}]+/gu," ").trim();
const timestamp=(v,now)=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&Date.parse(v)<=Date.parse(now)?v:null;
export function preserveResidentIntent(previous={},update={},now,{occupied=false,source="background"}={}){
 const oldGoal=text(previous?.current_goal,300),oldMood=text(previous?.current_mood,180);
 const proposedGoal=occupied?"":text(update?.current_goal,300),proposedMood=occupied?"":text(update?.current_mood,180);
 const changed=Boolean(proposedGoal&&normalize(proposedGoal)!==normalize(oldGoal));
 const goal=changed?proposedGoal:oldGoal||proposedGoal;
 const at=timestamp(previous?.living_world_goal_changed_at,now);
 const reason=["background","dialogue"].includes(previous?.living_world_goal_source)?previous.living_world_goal_source:null;
 return {current_goal:goal,current_mood:proposedMood||oldMood,living_world_goal_changed_at:changed&&Number.isFinite(Date.parse(now))?now:at,living_world_goal_source:changed?(source==="dialogue"?"dialogue":"background"):reason};
}
