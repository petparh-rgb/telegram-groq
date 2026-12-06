import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {planNeutralImport,stageNeutralImport} from "../scripts/import-city-environments.mjs";
const world="11111111-1111-4111-8111-111111111111";
const bytes=Buffer.alloc(32);
Buffer.from([137,80,78,71,13,10,26,10]).copy(bytes);
bytes.write("IHDR",12); bytes.writeUInt32BE(1600,16);bytes.writeUInt32BE(900,20);
const entry={locationId:"parkfountain",sourceFile:"park.png",byteSize:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex"),width:1600,height:900,light:"day",viewpoint:"standing",classification:"public_candidate",approved:false,storageKey:null,characterIds:[]};
const build=(entries,readSource=async()=>bytes)=>planNeutralImport({manifest:{version:1,entries},worldId:world,readSource});
test("preflight verifies exact source and skips reference files",async()=>{
 const p=await build([entry,{...entry,locationId:"home",classification:"private_reference"}]);
 assert.equal(p.length,1);assert.equal(p[0].row.approved,false);assert.equal(p[0].row.location_id,"parkfountain");
 assert.equal(p[0].row.id,(await build([entry]))[0].row.id);
});
test("preflight rejects private, invalid hash, duplicate, traversal and wrong dimensions",async()=>{
 for(const bad of [{...entry,locationId:"home"},{...entry,sha256:"0".repeat(64)},{...entry,sourceFile:"../park.png"},{...entry,width:1601},{...entry,approved:true},{...entry,characterIds:[world]}]) await assert.rejects(build([bad]));
 await assert.rejects(build([entry,entry]));
 await assert.rejects(build([entry],async()=>Buffer.alloc(32)));
});
test("staging checks world, preserves existing approvals and verifies metadata",async()=>{
 const plan=await build([entry]),rows=new Map();let uploads=0,inserts=0;
 const opts={plan,worldExists:async()=>true,findRow:async id=>rows.get(id),insertRow:async row=>{inserts++;rows.set(row.id,{...row});},storage:{uploadScene:async({assetId})=>{uploads++;return {objectKey:"scenes/"+assetId+".png",sha256:entry.sha256};}}};
 await assert.rejects(stageNeutralImport({...opts,worldExists:async()=>false}));assert.equal(uploads,0);
 const first=await stageNeutralImport(opts);assert.equal(first[0].approved,false);assert.equal(inserts,1);
 rows.get(plan[0].row.id).approved=true;
 assert.equal((await stageNeutralImport(opts))[0].approved,true);assert.equal(inserts,1);
 rows.get(plan[0].row.id).location_id="park";
 await assert.rejects(stageNeutralImport(opts));assert.equal(uploads,2);
});
test("mismatched storage checksum never inserts a catalog row",async()=>{
 const plan=await build([entry]);
 let inserts=0;await assert.rejects(stageNeutralImport({plan,worldExists:async()=>true,findRow:async()=>null,insertRow:async()=>{inserts++;},storage:{uploadScene:async()=>({objectKey:plan[0].row.object_key,sha256:"0".repeat(64)})}}));assert.equal(inserts,0);
});
