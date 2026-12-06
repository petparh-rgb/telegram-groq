import {createHash} from "node:crypto";
import {selectCityScene,validateSceneAsset} from "./city-scene-selector.js";

const MAX_BYTES=8*1024*1024;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const extensions={jpg:"image/jpeg",png:"image/png",webp:"image/webp"};
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");

export function inspectCityImage(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length<12||bytes.length>MAX_BYTES)throw new TypeError("Invalid image size");
  const b=Buffer.from(bytes);
  if(b[0]===255&&b[1]===216&&b[2]===255&&b[b.length-2]===255&&b[b.length-1]===217)return {extension:"jpg",contentType:extensions.jpg};
  if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return {extension:"png",contentType:extensions.png};
  if(b.toString("ascii",0,4)==="RIFF"&&b.toString("ascii",8,12)==="WEBP"&&b.readUInt32LE(4)+8===b.length)return {extension:"webp",contentType:extensions.webp};
  throw new TypeError("Unsupported image format");
}

// This adapter only accepts already prepared raster images from a trusted
// operator/import pipeline. Signature checks are NOT a full image decoder.
// It never accepts a remote source URL or credentials from the client.
export function createCityImageStorage({supabaseUrl,apiKey,fetchImpl=fetch}){
  const origin=new URL(supabaseUrl);
  if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash||typeof apiKey!=="string"||!apiKey||typeof fetchImpl!=="function")throw new TypeError("Invalid server storage configuration");
  const auth={apikey:apiKey,Authorization:"Bearer "+apiKey};
  const sceneBucket="city-scene-art",portraitBucket="character-portraits";
  const request=(path,init={})=>fetchImpl(origin.origin+"/storage/v1/"+path,{...init,headers:{...auth,...init.headers},redirect:"error",signal:AbortSignal.timeout(20000)});
  async function checkBucket(bucket,isPublic){
    const res=await request("bucket/"+bucket);
    if(!res.ok)throw new Error("Image bucket unavailable");
    const result=await res.json();
    if(result?.id!==bucket||result.public!==isPublic)throw new Error("Unexpected bucket visibility");
  }
  async function readObject(bucket,key){
    const res=await request("object/authenticated/"+bucket+"/"+key);
    if(res.status===404)return null;
    if(!res.ok)throw new Error("Image read failed");
    const announced=Number(res.headers.get("content-length"));
    if(Number.isFinite(announced)&&announced>MAX_BYTES)throw new Error("Image exceeds limit");
    if(!res.body)throw new Error("Image body missing");
    const reader=res.body.getReader(),chunks=[];let total=0;
    try{
      while(true){
        const {done,value}=await reader.read();if(done)break;
        total+=value.byteLength;if(total>MAX_BYTES){await reader.cancel();throw new Error("Image exceeds limit");}
        chunks.push(Buffer.from(value));
      }
    }finally{reader.releaseLock();}
    const bytes=Buffer.concat(chunks,total);
    const type=inspectCityImage(bytes);
    if(!key.endsWith("."+type.extension))throw new Error("Image format mismatch");
    return {bytes,contentType:type.contentType,sha256:digest(bytes)};
  }
  async function put(bucket,key,bytes,contentType){
    // No overwrite, including retry after an ambiguous response.
    const expected=digest(bytes);
    const existing=await readObject(bucket,key);
    if(existing){if(existing.sha256!==expected)throw new Error("Image key already contains different bytes");return {sha256:expected,reused:true};}
    const res=await request("object/"+bucket+"/"+key,{method:"POST",headers:{"content-type":contentType,"x-upsert":"false","cache-control":"0"},body:bytes});
    if(!res.ok&&res.status!==409&&res.status!==400)throw new Error("Image upload failed");
    const stored=await readObject(bucket,key);
    if(!stored||stored.sha256!==expected)throw new Error("Image upload not confirmed");
    return {sha256:expected,reused:!res.ok};
  }
  async function uploadScene({assetId,bytes}){
    if(typeof assetId!=="string"||!uuid.test(assetId))throw new TypeError("Invalid asset ID");
    const type=inspectCityImage(bytes),key="scenes/"+assetId+"."+type.extension;
    await checkBucket(sceneBucket,false);
    return {assetId,objectKey:key,...await put(sceneBucket,key,bytes,type.contentType)};
  }
  async function uploadPortrait({characterId,assetId,kind,bytes}){
    if(!uuid.test(String(characterId||""))||!uuid.test(String(assetId||""))||!["avatar","portrait"].includes(kind))throw new TypeError("Invalid portrait identity");
    const type=inspectCityImage(bytes),key="profiles/"+characterId+"/"+kind+"/"+assetId+"."+type.extension;
    await checkBucket(portraitBucket,true);
    return {characterId,assetId,kind,objectKey:key,url:origin.origin+"/storage/v1/object/public/"+portraitBucket+"/"+key,...await put(portraitBucket,key,bytes,type.contentType)};
  }
  async function readScene(asset){
    const valid=validateSceneAsset(asset);if(!valid)throw new TypeError("Invalid approved scene");
    await checkBucket(sceneBucket,false);
    const file=await readObject(sceneBucket,valid.objectKey);
    if(file&&file.sha256!==valid.sha256)throw new Error("Scene checksum mismatch");
    return file;
  }
  return {uploadScene,uploadPortrait,readScene};
}

// A future authenticated endpoint must resolve fresh state and a scoped
// manifest before reading, and revalidate again after I/O. This function
// deliberately returns no private object key or raw manifest to the client.
export async function readCurrentCityScene({loadVisualState,storage,requestedAssetId,initialState,now=()=>Date.now()}){
  if(typeof loadVisualState!=="function"||typeof storage?.readScene!=="function"||!uuid.test(String(requestedAssetId||"")))return null;
  const first=initialState??await loadVisualState(),selected=selectCityScene({...first,now:now()});
  if(selected.assetId!==requestedAssetId)return null;
  const asset=first.assets.find(a=>a.id===requestedAssetId);
  if(!asset)return null;
  const file=await storage.readScene(asset);
  if(!file)return null;
  const second=await loadVisualState(),current=selectCityScene({...second,now:now()});
  const currentAsset=second.assets.find(a=>a.id===requestedAssetId);
  if(current.assetId!==requestedAssetId||current.illustration!==selected.illustration||current.status!==selected.status
     ||first.state.povWorldId!==second.state.povWorldId||first.state.view.positionUpdatedAt!==second.state.view.positionUpdatedAt
     ||first.state.cityTime?.revision!==second.state.cityTime?.revision||!currentAsset||currentAsset.objectKey!==asset.objectKey||currentAsset.sha256!==asset.sha256)return null;
  return {bytes:file.bytes,contentType:file.contentType};
}
