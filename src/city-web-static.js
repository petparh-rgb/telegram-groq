import { createHash } from "node:crypto";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";

export function staticCityBody(content, contentType) {
  const identity=Buffer.from(content);
  return {
    contentType,
    fingerprint:createHash("sha256").update(identity).digest("hex").slice(0,32),
    variants:{
      identity,
      br:brotliCompressSync(identity,{params:{[constants.BROTLI_PARAM_QUALITY]:5}}),
      gzip:gzipSync(identity,{level:6}),
    },
  };
}

function selectEncoding(header){
  if(typeof header!=="string"||!header.trim())return "identity";
  const qualities=new Map();
  for(const entry of header.split(",")){
    const match=/^\s*([\w*-]+)\s*(?:;\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?\s*$/i.exec(entry);
    if(!match)continue;
    const token=match[1].toLowerCase(),q=Number(match[2]??1);
    qualities.set(token,Math.max(qualities.get(token)??0,q));
  }
  const wildcard=qualities.get("*");
  const quality=key=>qualities.get(key)??(key==="identity"?(wildcard===0?0:1):(wildcard??0));
  return ["br","gzip","identity"].reduce((best,key)=>quality(key)>(best?quality(best):0)?key:best,null);
}

export function sendStaticCityBody(request,response,body,headers,cacheControl="no-store"){
  const variant=selectEncoding(request.headers["accept-encoding"]);
  const base={...headers,"cache-control":cacheControl,vary:"Accept-Encoding"};
  if(!variant){
    response.writeHead(406,{...base,"cache-control":"no-store"});response.end();return;
  }
  const bytes=body.variants[variant];
  response.writeHead(200,{...base,"content-type":body.contentType,"content-length":bytes.length,
    ...(variant==="identity"?{}:{"content-encoding":variant})});
  response.end(request.method==="HEAD"?undefined:bytes);
}
