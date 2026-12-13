// Anchor the subject to the player's own saved turns, never to an NPC's
// potentially ungrounded replies. The history is already scoped to one call.
export function resolvePhoneTopic(query,previousTurns,{opens,follows,switches,maxTurns=60}={}){
 const clean=value=>typeof value==="string"?value.trim().slice(0,1000):"";
 const current=clean(query);
 if(!current||switches(current))return null;
 if(opens(current))return {anchor:current,followup:false};
 if(!follows(current)||!Array.isArray(previousTurns))return null;
 for(let i=previousTurns.length-1;i>=Math.max(0,previousTurns.length-maxTurns);i--){
  const row=previousTurns[i];
  if(row?.speaker_type!=="user")continue;
  const text=clean(row.content);
  if(!text)continue;
  if(switches(text))return null;
  if(opens(text))return {anchor:text,followup:true};
  if(!follows(text))return null;
 }
 return null;
}
