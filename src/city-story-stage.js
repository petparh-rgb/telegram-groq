import {isShowerAngle,readPostShowerSceneAvailability} from "./city-shower-scene.js";
import {CITY_LOCATIONS,getCityLocation} from "./city-navigation.js";
import {permitsNeutralArt} from "./city-scene-selector.js";
import {readCityStoryComposition,cityCompositionRoom,cityCompositionCast,bedroomActionCompositions} from "./city-story-compositions.js";

import {readBedroomMomentCue} from "./city-bedroom-kiss.js";

async function readVerifiedPosition(db,worldId){
  const rows=await db("bot_city_positions",{world_id:"eq."+worldId,select:"world_id,location_id,updated_at",limit:"2"});
  return Array.isArray(rows)&&rows.length===1&&String(rows[0].world_id)===String(worldId)?rows[0]:null;
}

const readVerifiedRoom=async(db,worldId)=>(await readVerifiedPosition(db,worldId))?.location_id??null;

export async function readCityBedroomMoment({db,worldId,storyId,participantIds}){
 try{return await readBedroomMomentCue({db,worldId,storyId,participantIds,position:await readVerifiedPosition(db,worldId)});}
 catch{return false;}
}

export function resolveCityStoryStage(story, verifiedLocationId=null) {
  if(typeof story?.scene!=="string")return null;
  const scene=story.scene.trim(), unfolded=scene.toLocaleLowerCase("ru-RU");
  // Story text identifies the set, not anyone's live position. Only accept an
  // exact known location at the start; never pick a place from arbitrary dialogue.
  const labelled=/^локация:\s*/iu.exec(scene);
  if(labelled){
    const value=unfolded.slice(labelled[0].length);
    if(/^общий дом макса и софии(?:[.\n]|$)/u.test(value))return getCityLocation("homehall");
    const matches=CITY_LOCATIONS.filter(loc=>permitsNeutralArt(loc)).sort((a,b)=>b.name.length-a.name.length).filter(loc=>{
      const name=loc.name.toLocaleLowerCase("ru-RU");
      return value===name||value.startsWith(name+".")||value.startsWith(name+"\n");
    });
    if(!matches.length)return null;
    const exact=matches.filter(loc=>loc.name.length===matches[0].name.length);
    const location=exact.length===1?exact[0]:exact.find(loc=>loc.id===verifiedLocationId);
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
  let opening=resolveCityStoryStage(story);
  if(!opening&&active&&/^Встреча(?: в городе)? — /u.test(story.title||"")){
    try{opening=resolveCityStoryStage(story,await readVerifiedRoom(db,worldId));}catch{return null;}
  }
  if(!active||story.title!=="Разговор дома — София"||opening?.parent!=="home")return opening;
  try {
    const position=await readVerifiedPosition(db,worldId),id=position?.location_id;
    if(id==="home")return opening;
    const room=getCityLocation(id);
    return room?.parent==="home"&&permitsNeutralArt(room)?{...room,positionSince:position.updated_at}:null;
  }catch{return null;}
}

export async function readCityStoryStage({db,worldId,chatId,storyId,readBackdrop,readActiveId,expectedLocationId,requestedComposition}){
  if(!worldId||!chatId||!storyId||typeof readBackdrop!=="function")return null;
  const scope=async()=>{
    const stories=await db("stories",{id:"eq."+storyId,world_id:"eq."+worldId,chat_id:"eq."+chatId,select:"id,world_id,chat_id,title,scene",limit:"1"});
    const story=stories?.length===1?stories[0]:null;
    if(story?.id!==storyId||String(story.world_id)!==String(worldId)||String(story.chat_id)!==String(chatId))return null;
    const active=typeof readActiveId==="function"&&String(await readActiveId()||"")===storyId;
    const location=await readCityStoryLocation({db,worldId,chatId,story,active});
    return {location,active};
  };
  const first=await scope(),location=first?.location;
  if(!location||(expectedLocationId!==undefined&&expectedLocationId!==location.id))return null;

  // A prepared image requires an exact cast in this active, verified room.
  // Request headers cannot authorize it; re-check the cast after image I/O.
  const expectedCast=cityCompositionCast(requestedComposition),roomId=cityCompositionRoom(requestedComposition);
  const mayCompose=async state=>{
    if(!expectedCast||!state?.active||state.location?.id!==roomId)return false;
    try{
      const [position,links]=await Promise.all([
        readVerifiedPosition(db,worldId),
        db("story_characters",{story_id:"eq."+storyId,select:"story_id,character_id",limit:String(expectedCast.length+1)})
      ]);
      return position?.location_id===roomId&&Array.isArray(links)&&links.length===expectedCast.length&&
        links.every(link=>link.story_id===storyId)&&
        expectedCast.every(id=>links.some(link=>link.character_id===id))&&
        (!isShowerAngle(requestedComposition)||await readPostShowerSceneAvailability({db,worldId}))&&
        (!Object.hasOwn(bedroomActionCompositions,requestedComposition)||requestedComposition===await readBedroomMomentCue({
          db,worldId,storyId,position,participantIds:links.map(link=>link.character_id)}));
    }catch{return false;}
  };
  if(await mayCompose(first)){
    const composed=await readCityStoryComposition(db,String(worldId),requestedComposition);
    if(composed&&await mayCompose(await scope()))return composed;
  }
  const file=await readBackdrop(String(worldId),location.id);
  if(!file||(await scope())?.location?.id!==location.id)return null;
  return file;
}
