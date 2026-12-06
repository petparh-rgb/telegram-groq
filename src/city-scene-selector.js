import { getCityLocation } from "./city-navigation.js";

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const objectKey=/^scenes\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png)$/;
const tag=/^[a-z][a-z0-9_-]{0,63}$/;
const timeOfDay=new Set(["day","night","any"]);
const maxAge=5*60_000;
const staticPrivateArtLocations=new Set(["home","homehall","homeliving","homekitchen","homebedroom","homebathroom","homebalcony","gymchanging","gymshower","gymrestroom","restroom","caferestroom","mallrestroom","officemeeting","officerestroom","clubstallone","clubstalltwo","clubstallthree","parkrestroom","waterrestroom"]);
// Static neutral architecture is allowed only for the current authorized world/location, never NPC scenes.
export const permitsNeutralArt=loc=>Boolean(loc&&(!loc.private||staticPrivateArtLocations.has(loc.id)));
const validUuid=value=>typeof value==="string"&&uuid.test(value);
const validTag=value=>typeof value==="string"&&tag.test(value);
const ids=value=>Array.isArray(value)&&value.length<=10&&value.every(validUuid)&&new Set(value).size===value.length;
const sameIds=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x));
const approvedImage=a=>a?.approved===true&&validUuid(a.id)&&typeof a.objectKey==="string"&&objectKey.test(a.objectKey)&&a.objectKey.startsWith("scenes/"+a.id+".")&&typeof a.sha256==="string"&&/^[a-f0-9]{64}$/.test(a.sha256)&&timeOfDay.has(a.light)&&validTag(a.viewpoint);

// The manifest is trusted server-side metadata. Only opaque object keys are
// accepted; callers must store scene assets privately and stream the selected
// image through an authenticated, revalidated endpoint. Never expose manifest
// rows, hidden participants, or object keys to the Mini App.
export function validateSceneAsset(a){
  const location=getCityLocation(a?.locationId);
  if(!approvedImage(a)||!validUuid(a.worldId)||!permitsNeutralArt(location)||(location.private&&a.kind!=="environment")||!ids(a.characterIds))return null;
  if(a.kind==="environment"){
    if(a.characterIds.length||a.action!=="environment"||a.continuityKey!=null)return null;
  }else if(a.kind==="scene"){
    if(!a.characterIds.length||!validTag(a.action)||a.action==="environment"||!validTag(a.continuityKey))return null;
  }else return null;
  return {id:a.id,objectKey:a.objectKey,sha256:a.sha256,worldId:a.worldId,locationId:a.locationId,kind:a.kind,characterIds:[...a.characterIds],
    action:a.action,light:a.light,viewpoint:a.viewpoint,continuityKey:a.continuityKey??null};
}

// A scene observation is NOT a schedule, group plan, location marker or model
// guess. It is an explicit current server-side visibility event, validated
// against the same authoritative position and clock revision.
// The producer is intentionally external: the matcher cannot create evidence.
export function selectCityScene({state,assets,now=Date.now()}){
  const unavailable={status:"unavailable",assetId:null,illustration:null};
  const unknown={status:"unknown",assetId:null,illustration:null};
  const location=getCityLocation(state?.view?.location?.id);
  if(!permitsNeutralArt(location)||state.paused||state.storyActive||state.callActive||state.wizardActive||state.cityTime?.pending)return unavailable;
  if(!validUuid(state.povWorldId)||!Number.isFinite(now)||!Array.isArray(assets))return unknown;
  const arrived=Date.parse(state.view.positionUpdatedAt);
  const viewpoint=state.viewpoint;
  const light=state.light;
  const revision=state.cityTime?.revision??null;
  if(!Number.isFinite(arrived)||arrived>now||!validTag(viewpoint)||!["day","night"].includes(light))return unknown;
  const candidates=assets.map(validateSceneAsset).filter(a=>a&&a.worldId===state.povWorldId&&a.locationId===location.id
    &&a.viewpoint===viewpoint&&(a.kind==="environment"||a.light===light||a.light==="any"));
  // Avoid nondeterministic selection or conflicting metadata for an ID.
  if(new Set(candidates.map(a=>a.id)).size!==candidates.length)return unknown;
  const lightRank=a=>a.light===light?2:a.light==="any"?1:0;
  candidates.sort((a,b)=>lightRank(b)-lightRank(a)||a.id.localeCompare(b.id));
  const neutral=candidates.find(a=>a.kind==="environment");
  const fallback=neutral?{status:"unknown",assetId:neutral.id,illustration:"environment"}:unknown;
  if(location.private)return fallback;
  const e=state.confirmedScene;
  if(!e||e.source!=="max_scene_observation"||e.visibility!=="confirmed"||e.public!==true||e.occluded!==false
    ||e.worldId!==state.povWorldId||e.locationId!==location.id||e.positionUpdatedAt!==state.view.positionUpdatedAt
    ||e.clockRevision!==revision||e.viewpoint!==viewpoint||e.light!==light||!validUuid(e.eventId)
    ||!ids(e.characterIds)||!e.characterIds.length||!validTag(e.action)||!validTag(e.continuityKey))return fallback;
  const at=Date.parse(e.observedAt);
  if(!Number.isFinite(at)||at<arrived||at>now||now-at>maxAge)return fallback;
  const visible=new Map();
  for(const person of state.characters||[]){
    if(validUuid(person?.characterId))visible.set(person.characterId,person);
  }
  for(const id of e.characterIds){
    const person=visible.get(id);
    if(!person)return fallback;
    const latest=person.observedLocation;
    if(latest&&latest.locationId!==location.id&&Date.parse(latest.observedAt)>=at)return fallback;
  }
  const exact=candidates.find(a=>a.kind==="scene"&&sameIds(a.characterIds,e.characterIds)&&a.action===e.action&&a.continuityKey===e.continuityKey);
  return exact?{status:"observed",assetId:exact.id,illustration:"exact"}:{status:"observed",assetId:neutral?.id??null,illustration:neutral?"environment":null};
}
