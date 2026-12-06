// Operator-only importer. No automatic download, approval, or production run.
import {createHash} from "node:crypto";
import {readFile,realpath} from "node:fs/promises";
import {basename,dirname,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {getCityLocation} from "../src/city-navigation.js";
import {createCityImageStorage,inspectCityImage} from "../src/city-image-storage.js";

const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function assetId(world,entry) {
  const b=createHash("sha256").update(JSON.stringify([world,entry.locationId,entry.light,entry.sha256])).digest().subarray(0,16);
  b[6]=(b[6]&15)|128; b[8]=(b[8]&63)|128;
  const h=b.toString("hex");
  return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join("-");
}
export async function planNeutralImport({manifest,worldId,readSource,locationFor=getCityLocation}) {
  if(!uuid.test(String(worldId||""))||manifest?.version!==1||!Array.isArray(manifest.entries)||manifest.entries.length>200||typeof readSource!=="function") throw new Error("Invalid manifest or world");
  const plan=[],seen=new Set();
  for(const entry of manifest.entries) {
    if(entry?.classification!=="public_candidate") continue;
    const loc=locationFor(entry.locationId);
    if(!loc||loc.private||entry.approved!==false||entry.storageKey!==null||!Array.isArray(entry.characterIds)||entry.characterIds.length||
      !["day","night","any"].includes(entry.light)||entry.viewpoint!=="standing"||!/^[a-f0-9]{64}$/.test(entry.sha256)||
      typeof entry.sourceFile!=="string"||basename(entry.sourceFile)!==entry.sourceFile||/[\\/\x00-\x1f]/.test(entry.sourceFile)||
      !entry.sourceFile.toLowerCase().endsWith(".png")||!Number.isInteger(entry.byteSize)||entry.byteSize<24||entry.byteSize>8*1024*1024||
      !Number.isInteger(entry.width)||!Number.isInteger(entry.height)||Math.abs(entry.width/entry.height-16/9)>0.03) throw new Error("Invalid public candidate");
    const slot=entry.locationId+":"+entry.light;
    if(seen.has(slot)) throw new Error("Duplicate location/light");
    seen.add(slot);
    const bytes=Buffer.from(await readSource(entry.sourceFile));
    if(bytes.length!==entry.byteSize||inspectCityImage(bytes).extension!=="png"||sha256(bytes)!==entry.sha256||
      bytes.toString("ascii",12,16)!=="IHDR"||bytes.readUInt32BE(16)!==entry.width||bytes.readUInt32BE(20)!==entry.height) throw new Error("Source verification failed: "+entry.locationId);
    const id=assetId(worldId.toLowerCase(),entry);
    plan.push({bytes,row:{id,world_id:worldId.toLowerCase(),object_key:"scenes/"+id+".png",sha256:entry.sha256,
      location_id:entry.locationId,kind:"environment",character_ids:[],action:"environment",light:entry.light,
      viewpoint:"standing",continuity_key:null,approved:false}});
  }
  if(!plan.length) throw new Error("No public candidates");
  return plan;
}
const fields=["id","world_id","object_key","sha256","location_id","kind","character_ids","action","light","viewpoint","continuity_key"];
function matches(stored,expected) {
  return stored&&fields.every(k=>JSON.stringify(stored[k])===JSON.stringify(expected[k]))&&typeof stored.approved==="boolean";
}
// Only unapproved new records; matching existing records are preserved,
// including previously approved records. The operator separately approves them.
export async function stageNeutralImport({plan,storage,findRow,insertRow,worldExists}) {
  if(!Array.isArray(plan)||!plan.length||!await worldExists(plan[0].row.world_id)) throw new Error("World not found");
  const world=plan[0].row.world_id;
  for(const {row,bytes} of plan) {
    if(row.world_id!==world||row.approved!==false||row.kind!=="environment"||row.action!=="environment"||
      row.character_ids.length||row.continuity_key!==null||row.object_key!=="scenes/"+row.id+".png"||
      !getCityLocation(row.location_id)||getCityLocation(row.location_id).private||sha256(bytes)!==row.sha256) throw new Error("Unsafe import plan");
    const old=await findRow(row.id);
    if(old&&!matches(old,row)) throw new Error("Existing catalog conflict");
  }
  const results=[];
  for(const {row,bytes} of plan) {
    const uploaded=await storage.uploadScene({assetId:row.id,bytes});
    if(uploaded.objectKey!==row.object_key||uploaded.sha256!==row.sha256) throw new Error("Storage verification failed");
    if(!await findRow(row.id)) await insertRow(row);
    const stored=await findRow(row.id);
    if(!matches(stored,row)) throw new Error("Catalog readback failed");
    results.push({locationId:row.location_id,id:row.id,approved:stored.approved});
  }
  return results;
}
async function main(args) {
  const [manifestPath,sourceDir,worldId,...flags]=args;
  if(!manifestPath||!sourceDir||!worldId||flags.length>1||(flags.length&&flags[0]!=="--apply")) throw new Error("Usage: node scripts/import-city-environments.mjs MANIFEST SOURCE_DIR WORLD_UUID [--apply]");
  const root=await realpath(sourceDir);
  const manifest=JSON.parse(await readFile(manifestPath,"utf8"));
  const plan=await planNeutralImport({manifest,worldId,readSource:async name=>{
    const file=await realpath(join(root,name));
    if(dirname(file)!==root) throw new Error("Source outside directory");
    return readFile(file);
  }});
  if(!flags.length) {console.log(JSON.stringify({mode:"dry-run",count:plan.length,locations:plan.map(x=>x.row.location_id)},null,2));return;}
  const origin=new URL(process.env.SUPABASE_URL||"");
  const key=process.env.SUPABASE_SECRET_KEY;
  if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash||!key) throw new Error("Missing server configuration");
  const storage=createCityImageStorage({supabaseUrl:origin.origin,apiKey:key});
  async function rest(table,params,init={}) {
    const url=new URL("/rest/v1/"+table,origin);
    for(const [k,v] of Object.entries(params)) url.searchParams.set(k,v);
    const res=await fetch(url,{...init,redirect:"error",signal:AbortSignal.timeout(20000),headers:{apikey:key,Authorization:"Bearer "+key,...init.headers}});
    if(!res.ok) throw new Error("Catalog API request failed ("+res.status+")");
    const body=await res.text();
    return body?JSON.parse(body):null;
  }
  const findRow=async id=>(await rest("city_visual_assets",{id:"eq."+id,select:"*",limit:"1"}))[0]||null;
  const results=await stageNeutralImport({plan,storage,findRow,
    worldExists:async id=>(await rest("bot_worlds",{id:"eq."+id,select:"id",limit:"1"})).length===1,
    insertRow:row=>rest("city_visual_assets",{on_conflict:"id"},{method:"POST",headers:{"Content-Type":"application/json",Prefer:"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify(row)})});
  console.log(JSON.stringify({mode:"staged",count:results.length,results},null,2));
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url) main(process.argv.slice(2)).catch(err=>{console.error("Import stopped:",err.message);process.exitCode=1;});
