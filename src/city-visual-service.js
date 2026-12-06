import { getCityLocation } from "./city-navigation.js";
import { validateSceneAsset,selectCityScene,permitsNeutralArt } from "./city-scene-selector.js";
import { readCurrentCityScene } from "./city-image-storage.js";

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const maxAssets=200;
export async function loadApprovedSceneAssets(db,state){
  const worldId=state?.povWorldId,location=getCityLocation(state?.view?.location?.id);
  if(!uuid.test(String(worldId||""))||!permitsNeutralArt(location)||state.paused||state.storyActive||state.callActive||state.wizardActive||state.cityTime?.pending)return [];
  const rows=await db("city_visual_assets",{world_id:"eq."+worldId,location_id:"eq."+location.id,approved:"eq.true",
    select:"id,world_id,object_key,sha256,location_id,kind,character_ids,action,light,viewpoint,continuity_key,approved",
    order:"id.asc",limit:String(maxAssets+1)});
  if(!Array.isArray(rows)||rows.length>maxAssets)throw new Error("Incomplete scene catalog");
  const roster=new Set((state.characters||[]).map(p=>p.characterId)),seen=new Set(),assets=[];
  for(const row of rows){
    if(row?.world_id!==worldId||row.location_id!==location.id||row.approved!==true||seen.has(row.id))throw new Error("Unscoped or duplicate scene metadata");
    seen.add(row.id);
    const asset=validateSceneAsset({id:row.id,worldId:row.world_id,objectKey:row.object_key,sha256:row.sha256,locationId:row.location_id,
      kind:row.kind,characterIds:row.character_ids,action:row.action,light:row.light,viewpoint:row.viewpoint,continuityKey:row.continuity_key,approved:row.approved});
    if(asset&&asset.characterIds.every(id=>roster.has(id)))assets.push({...asset,approved:true});
  }
  return assets;
}

// The caller must authenticate Telegram init data, resolve the authorized
// world and provide an authoritative observation source. No client-supplied
// participants, viewpoint or event data enter selection.
export function createCityVisualService({db,loadState,storage,groupFrames,now=()=>Date.now()}){
  if(typeof db!=="function"||typeof loadState!=="function"||typeof storage?.readScene!=="function")throw new TypeError("Invalid visual service dependencies");
  const loadVisualState=async userId=>{
    const state=await loadState(userId);
    return {state,assets:await loadApprovedSceneAssets(db,state)};
  };
  return {
    project:async userId=>{
      const loaded=await loadVisualState(userId),at=now(),result=selectCityScene({...loaded,now:at});
      const locationId=loaded.state?.view?.location?.id;
      const clockRevision=loaded.state?.cityTime?.revision??null;
      // Expire the client frame quickly, even when the map is not refreshed.
      const evidenceAt=Date.parse(loaded.state?.confirmedScene?.observedAt);
      const ttlMs=result.illustration==="exact"?Math.max(0,Math.min(15000,evidenceAt+300000-at)):120000;
      const group=groupFrames?.current(loaded.state,loaded.assets);
      if(result.illustration!=="exact"&&group?.frame)return {status:"unknown",assetId:group.frame.id,illustration:"group",locationId,clockRevision,ttlMs:15000};
      const asset=loaded.assets.find(a=>a.id===result.assetId);
      const lightingFallback=result.illustration==="environment"&&asset&&asset.light!=="any"&&asset.light!==loaded.state.light;
      return {...result,locationId,clockRevision,ttlMs:group?.pending?Math.min(ttlMs,10000):ttlMs,lightingFallback:Boolean(lightingFallback)};
    },
    image:async(userId,assetId)=>{
      const loaded=await loadVisualState(userId);
      const group=groupFrames?.current(loaded.state,loaded.assets)?.frame;
      if(group?.id===assetId){
        const latest=await loadVisualState(userId);
        const current=groupFrames?.current(latest.state,latest.assets)?.frame;
        if(current?.id!==assetId||loaded.state.povWorldId!==latest.state.povWorldId||
          loaded.state.view?.positionUpdatedAt!==latest.state.view?.positionUpdatedAt||
          loaded.state.cityTime?.revision!==latest.state.cityTime?.revision||
          loaded.state.light!==latest.state.light||latest.state.paused)return null;
        return {bytes:current.bytes,contentType:current.contentType};
      }
      return readCurrentCityScene({loadVisualState:()=>loadVisualState(userId),storage,requestedAssetId:assetId,now,
        initialState:loaded});
    },
  };
}
