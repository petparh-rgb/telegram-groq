import {kiraId} from "./city-executive-assistant.js";
import {cityFriendWardrobe} from "./city-friend-wardrobe.js";
import {citySofiaCanonicalPortrait} from "./city-civic-art.js";
import { readFileSync } from "node:fs";
import { inspectCityImage } from "./city-image-storage.js";

const assetRoot=new URL("../data/city-character-cutouts/",import.meta.url);
const assets=new Map();

// This optional, bundled allowlist is never serialized into the public app
// shell. Requests still need to be authenticated against the resident's world.
let manifest={};
try{
  const candidate=JSON.parse(readFileSync(new URL("manifest.json",assetRoot),"utf8"));
  if(candidate&&typeof candidate==="object"&&!Array.isArray(candidate))manifest=candidate;
}catch{/* A build with no registered cutouts simply uses the vector fallback. */}
const sofiaId="a68131a1-65b5-4fcc-a948-6ac7bc136c70";
const sofiaLooks=new Map();
export const citySofiaAvatarLook="avatar-v1";
export const citySofiaCanonicalAvatarLook="avatar-studio-23";
export const cityCutoutLooks=Object.freeze(["cafe","gym","home","cafe-turn","gym-turn","home-turn"]);

function readCutout(file,{alphaRequired=true}={}){
  if(typeof file!=="string"||!/^[a-z0-9-]+\.(?:webp|png)$/.test(file))return null;
  try{
    const bytes=readFileSync(new URL(file,assetRoot));
    if(!bytes.length||bytes.length>512*1024)return null;
    const type=inspectCityImage(bytes);
    if(type.contentType!=="image/webp"&&type.contentType!=="image/png")return null;
    // PNG: only explicit alpha (or tRNS). WebP: lossless alpha bit or VP8X alpha flag.
    const realAlpha=type.contentType==="image/png"
      ?[4,6].includes(bytes[25])||bytes.includes(Buffer.from("tRNS"))
      :bytes.toString("ascii",12,16)==="VP8X" ? (bytes[20]&0x10)!==0
        : bytes.toString("ascii",12,16)==="VP8L"&&bytes.length>=25&&(bytes[24]&0x10)!==0;
    return realAlpha||!alphaRequired?{bytes,contentType:type.contentType}:null;
  }catch{return null;}
}
for(const [id,file] of Object.entries(manifest).slice(0,100)){
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))continue;
  const asset=readCutout(file);
  if(asset)assets.set(id,asset);
}
for(const look of cityCutoutLooks){
  const asset=readCutout("sofia-"+look+".webp");
  if(asset)sofiaLooks.set(look,asset);
}

const sofiaAvatar=citySofiaCanonicalPortrait();
const kiraAvatar=readCutout("kira-"+citySofiaAvatarLook+".webp",{alphaRequired:false});
export const kiraProfileLook="kira-profile-v1";
const kiraProfile=readCutout(kiraProfileLook+".webp",{alphaRequired:false});
export const isCityPortraitLook=(id,look)=>(id===sofiaId&&look===citySofiaCanonicalAvatarLook)||(look===citySofiaAvatarLook&&(id===sofiaId||id===kiraId))||
  (id===kiraId&&look===kiraProfileLook);

const friendAssets=new Map();
export const isCityFriendLook=(id,look)=>Object.hasOwn(cityFriendWardrobe[id]??{},look);
for(const [id,looks] of Object.entries(cityFriendWardrobe)){
  for(const look of Object.keys(looks)){
    const asset=readCutout(look+".webp");
    if(asset)friendAssets.set(id+":"+look,asset);
  }
}
export const hasCityCharacterCutout=id=>assets.has(id);
export function cityCharacterCutout(id,look){
  if(look===kiraProfileLook)return id===kiraId?kiraProfile:null;
  if(look===citySofiaCanonicalAvatarLook)return id===sofiaId?sofiaAvatar:null;
  if(look===citySofiaAvatarLook)return id===sofiaId?sofiaAvatar:id===kiraId?kiraAvatar:null;
  if(isCityFriendLook(id,look))return friendAssets.get(id+":"+look)??null;
  const variant=id===sofiaId?sofiaLooks.get(look):null;
  if(id===sofiaId&&typeof look==="string"&&look.endsWith("-turn"))return variant??null;
  return variant??assets.get(id)??null;
}
