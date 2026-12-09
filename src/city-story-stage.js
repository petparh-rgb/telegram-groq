import {CITY_LOCATIONS,getCityLocation} from "./city-navigation.js";
import {permitsNeutralArt} from "./city-scene-selector.js";
import {citySofiaId} from "./city-sofia-wardrobe.js";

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

export async function readCityStoryStage({db,worldId,chatId,storyId,readBackdrop}){
  if(!worldId||!chatId||!storyId||typeof readBackdrop!=="function")return null;
  const scope=async()=>{
    const [stories,members]=await Promise.all([
      db("stories",{id:"eq."+storyId,world_id:"eq."+worldId,chat_id:"eq."+chatId,select:"id,world_id,chat_id,title,scene",limit:"1"}),
      db("story_characters",{story_id:"eq."+storyId,character_id:"eq."+citySofiaId,select:"story_id,character_id",limit:"1"}),
    ]);
    const story=stories?.length===1?stories[0]:null;
    const sofia=members?.length===1?members[0]:null;
    if(story?.id!==storyId||String(story.world_id)!==String(worldId)||String(story.chat_id)!==String(chatId)||sofia?.story_id!==storyId||sofia.character_id!==citySofiaId)return null;
    return resolveCityStoryStage(story);
  };
  const location=await scope();
  if(!location)return null;
  const file=await readBackdrop(String(worldId),location.id);
  if(!file||(await scope())?.id!==location.id)return null;
  return file;
}
