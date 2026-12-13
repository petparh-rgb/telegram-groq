import { isSharedHomeLocation } from "./city-navigation.js";
import { confirmedSharedHome, readDialoguePlace } from "./shared-home-presence.js";

export function createPhoneHomePresence({db,resolveWorldId,now=()=>new Date()}){
  return async (chatId,character,story)=>{
    const id=String(character?.id||"");
    if(chatId==null||String(character?.name||"").trim().toLocaleLowerCase("ru-RU")!=="софия"||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu.test(id))return false;
    const worldId=await resolveWorldId(chatId);
    if(!worldId||story?.world_id&&String(story.world_id)!==String(worldId))return false;
    const read={world_id:"eq."+String(worldId),limit:"2"};
    const positions=await db("bot_city_positions",{...read,select:"world_id,location_id,updated_at"});
    if(!Array.isArray(positions)||positions.length!==1||String(positions[0]?.world_id)!==String(worldId)||
      !isSharedHomeLocation(positions[0]?.location_id))return false;
    const states=await db("bot_world_states",{...read,select:"world_id,clock:world_state->city_clock,person:world_state->per_character->"+id});
    if(!Array.isArray(states)||states.length!==1||String(states[0]?.world_id)!==String(worldId))return false;
    const at=now();
    const recorded=Date.parse(positions[0].updated_at||"");
    if(!Number.isFinite(recorded)||recorded>at.getTime())return false;
    return confirmedSharedHome({world_state:{city_clock:states[0].clock,per_character:{[id]:states[0].person}}},character,at);
  };
}

// A call can outlive a move, a story and the memory snapshot taken when
// the line opened. Read only the current speaker in the active world.
export function createPhoneLocation({db,resolveWorldId,now=Date.now}) {
  return async (chatId,character,story)=>{
    const id=String(character?.id||"");
    if (chatId==null || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu.test(id)) return null;
    const worldId=await resolveWorldId(chatId);
    if (!worldId || (story?.world_id && String(story.world_id)!==String(worldId))) return null;
    const rows=await db("bot_world_states",{
      world_id:"eq."+String(worldId),limit:"2",
      select:["world_id","clock:world_state->city_clock","processed:world_state->city_clock_processed_revision",
        "operational:world_state->city_clock_operational_revision","person:world_state->per_character->"+id,
        "journey:world_state->living_world_execution->journeys->"+id].join(","),
    });
    if (!Array.isArray(rows) || rows.length!==1 || String(rows[0]?.world_id)!==String(worldId)) return null;
    const {clock,processed,operational,person,journey}=rows[0];
    return readDialoguePlace({
      city_clock:clock,city_clock_processed_revision:processed,city_clock_operational_revision:operational,
      per_character:{[id]:person},living_world_execution:{journeys:{[id]:journey}},
    },character,now());
  };
}
