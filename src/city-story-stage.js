import {CITY_LOCATIONS,getCityLocation} from "./city-navigation.js";
import {permitsNeutralArt} from "./city-scene-selector.js";

export function resolveCityStoryStage(story) {
  if(typeof story?.scene!=="string")return null;
  const scene=story.scene.trim(), unfolded=scene.toLocaleLowerCase("ru-RU");
  // Story text identifies the set, not anyone's live position. Only accept an
  // exact known location at the start; never pick a place from arbitrary dialogue.
  const labelled=/^локация:\s*/iu.exec(scene);
  if(labelled){
    const value=unfolded.slice(labelled[0].length);
    if(/^общий дом макса и софии(?:[.\n]|$)/u.test(value))return getCityLocation("homehall");
    const location=CITY_LOCATIONS.filter(loc=>permitsNeutralArt(loc)).sort((a,b)=>b.name.length-a.name.length).find(loc=>{
      const name=loc.name.toLocaleLowerCase("ru-RU");
      return value===name||value.startsWith(name+".")||value.startsWith(name+"\n");
    });
    if(location)return location.id==="home"?getCityLocation("homehall"):location;
  }
  if(story.title==="Разговор дома — София"&&/^(?:макс и софия дома|макс дома)(?:[.\n]|$)/u.test(unfolded))return getCityLocation("homehall");
  return null;
}

// A generated home conversation used to label only the building in its
// opening text, even when Max opened the story from a specific room.
// Only the player's confirmed position in this world chooses a live room.
// A free-text mention, schedule, or Sofia's unrelated position is not evidence.
export async function readCityStoryLocation({db,worldId,chatId,story,active=false}){
  if(!worldId||!chatId||String(story?.world_id)!==String(worldId)||String(story?.chat_id)!==String(chatId))return null;
  const opening=resolveCityStoryStage(story);
  if(!active||story.title!=="Разговор дома — София"||opening?.parent!=="home")return opening;
  try {
    const rows=await db("bot_city_positions",{world_id:"eq."+worldId,select:"world_id,location_id",limit:"2"});
    if(!Array.isArray(rows)||rows.length!==1||String(rows[0].world_id)!==String(worldId))return null;
    const id=rows[0].location_id;
    if(id==="home")return opening;
    const room=getCityLocation(id);
    return room?.parent==="home"&&permitsNeutralArt(room)?room:null;
  }catch{return null;}
}

export async function readCityStoryStage({db,worldId,chatId,storyId,readBackdrop,readActiveId,expectedLocationId}){
  if(!worldId||!chatId||!storyId||typeof readBackdrop!=="function")return null;
  const scope=async()=>{
    const stories=await db("stories",{id:"eq."+storyId,world_id:"eq."+worldId,chat_id:"eq."+chatId,select:"id,world_id,chat_id,title,scene",limit:"1"});
    const story=stories?.length===1?stories[0]:null;
    if(story?.id!==storyId||String(story.world_id)!==String(worldId)||String(story.chat_id)!==String(chatId))return null;
    const active=typeof readActiveId==="function"&&String(await readActiveId()||"")===storyId;
    return readCityStoryLocation({db,worldId,chatId,story,active});
  };
  const location=await scope();
  if(!location||(expectedLocationId!==undefined&&expectedLocationId!==location.id))return null;
  const file=await readBackdrop(String(worldId),location.id);
  if(!file||(await scope())?.id!==location.id)return null;
  return file;
}
