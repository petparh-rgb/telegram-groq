// New-story initialization only. Never invoke this from a transcript read,
// resume, or background tick: those cannot establish creation provenance.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function initializeNewParticipation({enabled=false,db,chatId,worldId,storyId,characterIds}={}){
 if(!enabled)return {ok:false,reason:"disabled"};
 if(typeof db!=="function"||!String(chatId??"").trim()||!uuid.test(String(worldId||""))||!uuid.test(String(storyId||""))||!Array.isArray(characterIds)||characterIds.length<1||characterIds.length>10||new Set(characterIds).size!==characterIds.length||!characterIds.every(id=>typeof id==="string"&&uuid.test(id)))return {ok:false,reason:"invalid_scope"};
 try{
  const raw=await db("rpc/bootstrap_new_story_participation",{},"POST",{p_chat_id:String(chatId),p_world_id:worldId,p_story_id:storyId,p_expected_ids:characterIds});
  const result=Array.isArray(raw)&&raw.length===1?raw[0]:raw;
  if(result?.ok===true&&result.participants===characterIds.length)return {ok:true};
  return {ok:false,reason:result?.ok===false?"rejected":"unconfirmed"};
 }catch{return {ok:false,reason:"unconfirmed"};}
}
