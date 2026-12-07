import test from "node:test";
import assert from "node:assert/strict";
import {eligibleSceneTravelStory,sceneTravelNeighbors} from "../src/city-scene-travel.js";
const id="12345678-1234-1234-1234-123456789abc";
const base={story:{id,chat_id:"123",world_id:"w",adult_mode:false},chatId:123,worldId:"w",activeId:id,storyState:{active:true,occupiedIds:["a"]},currentId:"cafe"};
test("travel proposal is scoped to an ordinary active story and its actual owner",()=>{
 assert.equal(eligibleSceneTravelStory(base),id);
 for(const patch of [{blocked:true},{chatId:456},{worldId:"other"},{currentId:"home"},{activeId:"wrong"},{story:{...base.story,adult_mode:true}},{storyState:{active:true,uncertain:true,occupiedIds:["a"]}},{storyState:{active:true,occupiedIds:[]}}])
  assert.equal(eligibleSceneTravelStory({...base,...patch}),null);
});
test("proposal targets are only accessible adjacent public locations",()=>{
 const noon=new Date("2026-12-07T12:00:00Z");
 assert.ok(sceneTravelNeighbors("residential",noon).includes("center"));
 assert.ok(!sceneTravelNeighbors("residential",noon).includes("home"));
 assert.ok(!sceneTravelNeighbors("center",noon).includes("nightclub"));
 assert.ok(sceneTravelNeighbors("center",new Date("2026-12-07T23:00:00Z")).includes("nightclub"));
 assert.ok(!sceneTravelNeighbors("cafe",noon).includes("mall"));
 assert.deepEqual(sceneTravelNeighbors("home",noon),[]);
});
