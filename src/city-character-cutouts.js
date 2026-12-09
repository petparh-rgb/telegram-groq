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
for(const [id,file] of Object.entries(manifest).slice(0,100)){
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)||
     typeof file!=="string"||!/^[a-z0-9-]+\.(?:webp|png)$/.test(file))continue;
  try{
    const bytes=readFileSync(new URL(file,assetRoot));
    if(!bytes.length||bytes.length>512*1024)continue;
    const type=inspectCityImage(bytes);
    if(type.contentType!=="image/webp"&&type.contentType!=="image/png")continue;
    // PNG: only explicit alpha (or tRNS). WebP: lossless alpha bit or VP8X alpha flag.
    const realAlpha=type.contentType==="image/png"
      ?[4,6].includes(bytes[25])||bytes.includes(Buffer.from("tRNS"))
      :bytes.toString("ascii",12,16)==="VP8X" ? (bytes[20]&0x10)!==0
        : bytes.toString("ascii",12,16)==="VP8L"&&bytes.length>=25&&(bytes[24]&0x10)!==0;
    if(realAlpha)assets.set(id,{bytes,contentType:type.contentType});
  }catch{/* Corrupt or missing files never replace the transparent fallback. */}
}

export const hasCityCharacterCutout=id=>assets.has(id);
export const cityCharacterCutout=id=>assets.get(id)??null;
