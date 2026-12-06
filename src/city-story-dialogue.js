// Compare the durable history revision while the caller owns the same
// distributed chat lock as Telegram story turns. Never fabricate Telegram IDs.
export function validStoryCursor(value){
  return value===null||(typeof value==="string"&&/^[a-zA-Z0-9-]{1,80}$/.test(value));
}
export async function readStoryCursor(db,id){
  const rows=await db("messages",{story_id:"eq."+id,select:"id",order:"created_at.desc,id.desc",limit:"1"});
  if(!Array.isArray(rows))throw new Error("Invalid story cursor");
  if(!rows.length)return null;
  const cursor=String(rows[0].id??"");
  if(!validStoryCursor(cursor))throw new Error("Invalid message ID");
  return cursor;
}
export async function runMiniStoryTurn({id,lastId,message,db,loadActive,blocked,process,resumeId=null,loadPending=async()=>null}){
  if(!validStoryCursor(lastId))return {ok:false,message:"Обнови переписку."};
  const reason=await blocked();
  if(reason)return {ok:false,message:reason};
  const story=await loadActive(id);
  if(!story)return {ok:false,message:"История больше не активна. Обнови переписку."};
  if(await readStoryCursor(db,id)!==lastId)return {ok:false,message:"Переписка изменилась. Проверь новые реплики перед отправкой."};
  const pending=await loadPending();
  if(resumeId!==null){
    if(!/^\d+$/.test(String(resumeId))||!pending||String(pending.id)!==String(resumeId))return {ok:false,message:"Незавершённый ход изменился. Обнови переписку."};
    return process(story,String(pending.content),pending);
  }
  if(pending)return {ok:false,message:"Сначала восстанови незавершённый ход."};
  return process(story,message,null);
}
