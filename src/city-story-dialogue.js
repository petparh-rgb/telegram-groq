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
export async function runMiniStoryTurn({id,lastId,message,db,loadActive,blocked,process,resumeId=null,loadPending=async()=>null,onReject=()=>{}}){
  const reject=(code,message)=>{onReject(code);return {ok:false,message};};
  if(!validStoryCursor(lastId))return reject("invalid_cursor","Обнови переписку.");
  const reason=await blocked();
  if(reason)return reject("scene_blocked",reason);
  const story=await loadActive(id);
  if(!story)return reject("inactive_scene","История больше не активна. Обнови переписку.");
  if(await readStoryCursor(db,id)!==lastId)return reject("cursor_changed","Переписка изменилась. Проверь новые реплики перед отправкой.");
  const pending=await loadPending();
  if(resumeId!==null){
    if(!/^\d+$/.test(String(resumeId))||!pending||String(pending.id)!==String(resumeId))return reject("pending_changed","Незавершённый ход изменился. Обнови переписку.");
    return process(story,String(pending.content),pending);
  }
  if(pending)return reject("pending_turn","Сначала восстанови незавершённый ход.");
  return process(story,message,null);
}

// Free text is a story turn first. An optional roster action that was not
// applied must not swallow the player's words. Uncertain writes still throw,
// and confirmed ineligible participants still get the existing safety error.
export async function resolveMiniStoryTextInvitation({pendingTurn,invite,errorMessage}){
  if(pendingTurn)return {invitation:null,blocked:null,warning:null};
  const invitation=await invite();
  const error=errorMessage(invitation);
  if(!error)return {invitation,blocked:null,warning:null};
  if(invitation.status==="underage")return {invitation:null,blocked:error,warning:null};
  return {invitation:null,blocked:null,warning:"Участники не изменились. Чтобы пригласить персонажа, выбери его в списке."};
}
