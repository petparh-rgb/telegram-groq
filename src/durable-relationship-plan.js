// Persist the first successful model analysis before applying any deltas.
export async function loadOrCreateRelationshipPlan(db,turnId,kind,calculate){
  const read=async()=>{
    const rows=await db("story_relationship_plans",{turn_id:"eq."+String(turnId),kind:"eq."+kind,select:"changes",limit:"1"});
    if(!Array.isArray(rows))throw new Error("Relationship plan lookup not confirmed");
    if(!rows.length)return null;
    if(!Array.isArray(rows[0].changes))throw new Error("Invalid stored relationship plan");
    return rows[0].changes;
  };
  if(!turnId||!["pair","player"].includes(kind))throw new Error("Invalid relationship plan scope");
  const existing=await read();
  if(existing!==null)return existing;
  const changes=await calculate();
  if(!Array.isArray(changes)||changes.length>100)throw new Error("Invalid relationship analysis");
  // Do not replace an existing plan, including a plan with zero changes.
  await db("story_relationship_plans",{on_conflict:"turn_id,kind"},"POST",{turn_id:String(turnId),kind,changes},"resolution=ignore-duplicates,return=minimal");
  const saved=await read();
  if(saved===null)throw new Error("Relationship plan not confirmed");
  return saved;
}
export function normalizeRelationshipChange(change){
  const delta=v=>Math.max(-5,Math.min(5,Math.round(Number(v)||0)));
  return {...change,trust:delta(change.trust),affection:delta(change.affection),tension:delta(change.tension),sexual_attraction:delta(change.sexual_attraction),history:String(change.history||"Story relationship update").slice(0,250),relationship:String(change.relationship||"").slice(0,500)};
}
export async function applyStoredRelationshipChange(db,turnId,kind,change,playerId=null){
  const key=kind==="pair"?String(change.character_id)+":"+String(change.target_character_id):String(change.character_id);
  const raw=await db("rpc/apply_story_relationship_change",{},"POST",{p_turn_id:String(turnId),p_kind:kind,p_key:key,p_player_id:playerId==null?null:String(playerId)});
  const result=Array.isArray(raw)?raw[0]:raw;
  if(result?.ok!==true)throw new Error("Relationship write not confirmed");
  return result;
}
