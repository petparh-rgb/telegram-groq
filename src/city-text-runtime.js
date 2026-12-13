import {resolveMaxInterviewText} from "./living-world/max-interview-desk.js";
import {readCityMoneyRequests} from "./living-world/city-chat-money.js";
import {isDeepStrictEqual} from "node:util";
import {isCityActionMessage,projectInvitationMessages,resolveCityTextAction} from "./city-text-actions.js";
import {cityTextDialogueInput} from "./city-text-dialogue.js";
import {cityTimeAt,readCityClock} from "./city-clock.js";
import {inspectCityTextTurn,isCityTextLocationQuestion,readCityText,sendCityText} from "./city-text-inbox.js";

export function createCityTextRuntime({db,loadRoster,resolveWorldId,withChatLock,isAuthorized,invalidateWorldContext,loadActionContext,generateDialogue,financeEnabled=()=>false,now=Date.now}){
 const pendingProse=new Map();
 const view=(current,world,replyDelayed=false)=>{
   const data=readCityText({...current,world});
   return data?{...data,...(current.financeEnabled?{moneyRequests:readCityMoneyRequests({...current,world})}:{}),
    ...(replyDelayed?{replyDelayed:true}:{})}:null;
 };
 const snapshot=async worldId=>{
   const rows=await db("bot_world_states",{world_id:"eq."+worldId,select:"world_id,world_state,updated_at",limit:"1"});
   return Array.isArray(rows)&&rows.length===1&&String(rows[0].world_id)===worldId&&rows[0].world_state&&rows[0].updated_at?rows[0]:null;
 };
 return async function cityText(chatId,payload){
  if(!isAuthorized(chatId))return null;
  const worldId=String(await resolveWorldId(chatId)||"");
  if(!worldId)return null;
  const roster=await loadRoster(worldId);
  const scope=row=>{
   const realMs=now(),current={world:row.world_state,worldId,roster,realMs,financeEnabled:financeEnabled(),cityMs:cityTimeAt(readCityClock(row.world_state.city_clock),realMs).getTime()};
   return {...current,world:projectInvitationMessages(current)};
  };
  if(!payload){
   const row=await snapshot(worldId);
   if(!row||String(await resolveWorldId(chatId)||"")!==worldId)return null;
   const current=scope(row);
   return view(current,current.world);
  }
  let prose=null;
  const locationQuestion=isCityTextLocationQuestion(payload.message);
  if(generateDialogue&&!locationQuestion){
   const row=await snapshot(worldId);
   if(!row||!isAuthorized(chatId)||String(await resolveWorldId(chatId)||"")!==worldId)return null;
   const before=scope(row),status=inspectCityTextTurn({...before,payload});
   if(status==="invalid")return null;
   // This is a pure preflight; official actions are rerun under the write lock.
   if(status==="pending"||(status==="new"&&!resolveMaxInterviewText({...before,payload})&&!resolveCityTextAction({...before,payload,canAct:false,requireReplyTarget:true}))){
    const key=JSON.stringify([chatId,worldId,payload.recipient,payload.nonce,payload.message]);
    let job=pendingProse.get(key);
    if(!job&&pendingProse.size<8){
     job=Promise.resolve().then(()=>generateDialogue({...before,chatId,payload,retry:status==="pending"})).catch(()=>null);
     pendingProse.set(key,job);
     void job.then(()=>{if(pendingProse.get(key)===job)pendingProse.delete(key);});
    }
    if(job)prose=await job;
   }
  }
  return withChatLock("world-state:"+worldId,async()=>{
   if(!isAuthorized(chatId)||String(await resolveWorldId(chatId)||"")!==worldId)return null;
   const row=await snapshot(worldId);
   if(!row)return null;
   const current=scope(row),status=inspectCityTextTurn({...current,payload});
   if(status==="invalid")return null;
   if(status==="complete"||status==="superseded")return view(current,current.world);
   const context=status==="new"&&isCityActionMessage(payload.message)&&loadActionContext?await loadActionContext(chatId).catch(()=>({canAct:false})):{};
   const official=status==="new"?(resolveMaxInterviewText({...current,payload})??resolveCityTextAction({...current,...context,payload,requireReplyTarget:true})):null;
   const retry=status==="pending";
   const recentKey=prose&&cityTextDialogueInput({...current,payload,retry})?.contextKey;
   const usable=prose&&prose.contextKey===recentKey?prose:null;
   const reply=official??usable;
   const delay=Boolean(generateDialogue&&!locationQuestion&&!reply);
   const sent=sendCityText({...current,payload,reply:!delay,fillMissingReply:retry&&Boolean(usable),resolveReply:()=>reply});
   if(!sent)return null;
   if(!sent.duplicate){
    const checkedAt=Date.parse(row.updated_at);
    if(!Number.isFinite(checkedAt))return null;
    const updated=await db("bot_world_states",{world_id:"eq."+worldId,updated_at:"eq."+row.updated_at},"PATCH",{
      world_state:sent.world,updated_at:new Date(Math.max(now(),checkedAt+1)).toISOString(),
    });
    if(!Array.isArray(updated)||updated.length!==1||
       updated[0].world_state?.city_text_inbox?.rows?.at(-1)?.id!==sent.world.city_text_inbox.rows.at(-1)?.id)return null;
    for(const field of ["living_world_project_funding","living_world_security_assignment","living_world_finance_player_id","living_world_city_economy","living_world_phone_revision","living_world_chat_money_requests","city_player_invitations","city_resident_favors","living_world_max_interview"]){
     if(!isDeepStrictEqual(updated[0].world_state?.[field],sent.world[field]))return null;
    }
    invalidateWorldContext?.(worldId);
   }
   return view(current,sent.world,delay);
  });
 };
}
