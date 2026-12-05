import test from "node:test";
import assert from "node:assert/strict";
import { selectStoryResponders } from "../src/story-turn.js";
const cast = ["Анна","Влад","Илья","София","Дарья"].map((name,i)=>({name,id:String(i+1)}));
test("initiative rotates among all non-fixed speakers including the third planned participant",()=>{
 const seen=new Set();
 for(let i=0;i<100;i++){
  const result=selectStoryResponders("ОТВЕЧАЮТ: 1 2 3",cast,"",3,i);
  assert.equal(result.length,3);
  assert.equal(new Set(result).size,3);
  assert.equal(result[0].id,"1");
  seen.add(result[2].id);
 }
 assert.deepEqual([...seen].sort(),["3","4","5"]);
});
test("direct addressees retain priority",()=>{
 const result=selectStoryResponders("ОТВЕЧАЮТ: 1 2 3",cast,"София, Дарья",3,1);
 assert.deepEqual(result.slice(0,2).map(c=>c.id),["4","5"]);
});
