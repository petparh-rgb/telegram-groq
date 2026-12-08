import test from "node:test";
import assert from "node:assert/strict";
import { loadCharacterBatch, createWeightedTtlCache } from "../src/bounded-resources.js";

test("one scoped read loads 50 profiles in original order",async()=>{
 const ids=Array.from({length:50},(_,i)=>"p"+i),calls=[];
 const rows=await loadCharacterBatch(async(table,query)=>{
  calls.push([table,query]);
  return [...ids].reverse().map(id=>({id,name:id}));
 },ids);
 assert.equal(calls.length,1);assert.equal(calls[0][1].id,"in.("+ids.join(",")+")");assert.deepEqual(rows.map(row=>row.id),ids);
});
test("large roster uses bounded chunks and skips missing rows",async()=>{
 const ids=Array.from({length:101},(_,i)=>"p"+i),sizes=[];
 const rows=await loadCharacterBatch(async(_,query)=>{
  const chunk=query.id.slice(4,-1).split(",");sizes.push(chunk.length);
  return chunk.filter(id=>id!=="p2").map(id=>({id}));
 },ids);
 assert.deepEqual(sizes,[50,50,1]);assert.equal(rows.length,100);
});
test("batch rejects unrequested and duplicate profiles",async()=>{
 await assert.rejects(loadCharacterBatch(async()=>[{id:"other"}],["p"]));
 await assert.rejects(loadCharacterBatch(async()=>[{id:"p"},{id:"p"}],["p"]));
 await assert.rejects(loadCharacterBatch(async()=>[],["p),other"]));
});
test("empty batch does not touch database",async()=>{
 assert.deepEqual(await loadCharacterBatch(async()=>{throw Error("unexpected query")},[]),[]);
});
test("cache obeys byte budget, LRU and TTL",()=>{
 let now=0;const cache=createWeightedTtlCache({maxEntries:3,maxBytes:10,now:()=>now});
 cache.set("a","A",4,10);cache.set("b","B",4,20);assert.equal(cache.get("a"),"A");
 cache.set("c","C",4,20);assert.equal(cache.get("b"),null);assert.deepEqual(cache.stats(),{entries:2,bytes:8});
 now=11;assert.equal(cache.get("a"),null);assert.deepEqual(cache.stats(),{entries:1,bytes:4});
 assert.equal(cache.set("huge","H",11,20),false);assert.equal(cache.get("huge"),null);
});
test("negative entries count toward entry limit and replacement releases bytes",()=>{
 const cache=createWeightedTtlCache({maxEntries:2,maxBytes:10,now:()=>0});
 cache.set("a",{frame:null},0,10);cache.set("b",{frame:null},0,10);cache.set("c","C",8,10);
 assert.equal(cache.get("a"),null);assert.deepEqual(cache.stats(),{entries:2,bytes:8});
 cache.set("c","small",2,10);assert.deepEqual(cache.stats(),{entries:2,bytes:2});
});

test("large roster loads at most three chunks in parallel and preserves order",async()=>{
 const ids=Array.from({length:201},(_,i)=>"p"+i);
 let active=0,peak=0,calls=0;
 const rows=await loadCharacterBatch(async(_,query)=>{
  active++;peak=Math.max(peak,active);calls++;
  try{
   await new Promise(resolve=>setImmediate(resolve));
   return query.id.slice(4,-1).split(",").reverse().map(id=>({id}));
  }finally{active--;}
 },ids);
 assert.equal(peak,3);assert.equal(calls,5);
 assert.deepEqual(rows.map(row=>row.id),ids);
});
