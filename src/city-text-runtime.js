import {isKira,kiraTextTopic} from "./city-executive-assistant.js";
import {isDeepStrictEqual} from "node:util";
import {isCityActionMessage,projectInvitationMessages,resolveCityTextAction} from "./city-text-actions.js";
import {cityTimeAt,readCityClock} from "./city-clock.js";
import {readCityText,sendCityText} from "./city-text-inbox.js";

export function createCityTextRuntime({db,loadRoster,resolveWorldId,withChatLock,isAuthorized,invalidateWorldContext,loadActionContext,loadAssistantCalls,financeEnabled=()=>false,now=Date.now}){
 const snapshot=async worldId=>{
   const rows=await db("bot_world_states",{world_id:"eq."+worldId,select:"world_id,world_state,updated_at",limit:"1"});
   return Array.isArray(rows)&&rows.length===1&&String(rows[0].world_id)===worldId&&rows[0].world_state&&rows[0].updated_at?rows[0]:null;
 };
 return async function cityText(chatId,payload){
  if(!isAuthorized(chatId))return null;
  const worldId=String(await resolveWorldId(chatId)||"");
  if(!worldId)return null;
  const roster=await loadRoster(worldId);
  const scope=row=>{const realMs=now();return {world:row.world_state,worldId,roster,realMs,financeEnabled:financeEnabled(),cityMs:cityTimeAt(readCityClock(row.world_state.city_clock),realMs).getTime()};};
  if(!payload){
   const row=await snapshot(worldId);
   if(!row||String(await resolveWorldId(chatId)||"")!==worldId)return null;
   const current=scope(row);
   return readCityText({...current,world:projectInvitationMessages(current)});
  }
  return withChatLock("world-state:"+worldId,async()=>{
   if(!isAuthorized(chatId)||String(await resolveWorldId(chatId)||"")!==worldId)return null;
   const row=await snapshot(worldId);
   if(!row)return null;
   const current=scope(row);
   current.world=projectInvitationMessages(current);
   const context=isCityActionMessage(payload.message)&&loadActionContext?await loadActionContext(chatId).catch(()=>({canAct:false})):{};
   const assistantCalls=isKira(roster,payload.recipient)&&kiraTextTopic(payload.message)==="calls"&&loadAssistantCalls
    ?await loadAssistantCalls(chatId).catch(()=>null):null;
   const sent=sendCityText({...current,payload,resolveReply:parsed=>resolveCityTextAction({...current,...context,assistantCalls,payload:parsed})});
   if(!sent)return null;
   if(!sent.duplicate){
    const checkedAt=Date.parse(row.updated_at);
    if(!Number.isFinite(checkedAt))return null;
    const updated=await db("bot_world_states",{world_id:"eq."+worldId,updated_at:"eq."+row.updated_at},"PATCH",{
      world_state:sent.world,updated_at:new Date(Math.max(now(),checkedAt+1)).toISOString(),
    });
    if(!Array.isArray(updated)||updated.length!==1||
       updated[0].world_state?.city_text_inbox?.rows?.at(-1)?.id!==sent.world.city_text_inbox.rows.at(-1)?.id)return null;
    for(const field of ["living_world_project_funding","living_world_security_assignment","living_world_finance_player_id","living_world_city_economy","living_world_phone_revision","city_player_invitations","city_resident_favors"]){
     if(!isDeepStrictEqual(updated[0].world_state?.[field],sent.world[field]))return null;
    }
    invalidateWorldContext?.(worldId);
   }
   return readCityText({...current,world:sent.world});
  });
 };
}
