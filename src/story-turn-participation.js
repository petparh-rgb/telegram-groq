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

/** Return a conservative view of shared context for a character who joined later.
 * Personal memories and explicit later dialogue remain available separately. */
export function restrictJoinedStoryContext({story,history,joinMessageId,sceneState="",storySummary="",groupPlan=""}){
  if(joinMessageId==null)return {story,history,sceneState,storySummary,groupPlan};
  const boundary=String(joinMessageId);
  if(!/^\d+$/.test(boundary))throw new Error("Invalid story join boundary");
  const visible=(Array.isArray(history)?history:[]).filter(message=>{
    const id=String(message.id??"");
    return /^\d+$/.test(id)&&BigInt(id)>=BigInt(boundary);
  });
  return {
    story:{...story,scene:"",summary:"",title:"Текущая встреча"},
    history:visible,
    sceneState:"",
    storySummary:"",
    groupPlan:"Персонаж присоединился позже. Учитывай только доступный журнал после присоединения и личные воспоминания. Не считай предыдущие события своим опытом."
  };
}
