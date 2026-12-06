// A roster is not evidence that a character actually took part in a turn.
export function storyTurnResponders(story,replies){
  const roster=new Map((story?.characters||[]).map(c=>[String(c.id),c]));
  const seen=new Set(),result=[];
  for(const reply of Array.isArray(replies)?replies:[]){
    const id=String(reply?.character?.id||"");
    if(!roster.has(id)||seen.has(id)||!String(reply?.answer||"").trim())continue;
    seen.add(id);result.push(roster.get(id));
  }
  return result;
}
export function filterTurnRelationshipChanges(changes,responders,{pair=false}={}){
  const ids=new Set((responders||[]).map(c=>String(c.id)));
  const seen=new Set(),result=[];
  for(const change of Array.isArray(changes)?changes:[]){
    const id=String(change?.character_id||"");
    const target=String(change?.target_character_id||"");
    if(!ids.has(id)||(pair&&(!ids.has(target)||id===target)))continue;
    const key=pair?id+":"+target:id;
    if(seen.has(key))continue;
    seen.add(key);result.push(change);
  }
  return result;
}
