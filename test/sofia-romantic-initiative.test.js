import test from "node:test";
import assert from "node:assert/strict";
import {chooseSofiaRomanticOpening} from "../src/sofia-romantic-initiative.js";

const now = Date.parse("2026-12-08T10:00:00Z");
const sofia = {id:"s",name:"София",age:29,initiative:8};
const character = (id,name = id,age = 29) => ({id,name,age});
const link = (a,b,n) => ({character_id:a,target_character_id:b,sexual_attraction:n,history:"невидимые сведения"});
const links = (id,n) => [link("s",id,n),link(id,"s",n)];
function run(changes = {}) {
  return chooseSofiaRomanticOpening({characters:[sofia,character("a"),character("b"),character("c"),character("kid","Герой",17),character("max","Макс")],
    relationships:[...links("a",90),...links("b",82),link("s","c",100),...links("kid",100),...links("max",100)],
    occupiedIds:[], cooldowns:{}, history:[], now, cooldownMs:6 * 3_600_000,...changes});
}
test("a private opening prefers mutual attraction and exposes only two IDs", () => {
  assert.deepEqual(run(),{initiator_id:"s",other_id:"a"});
  assert.equal(run({relationships:[link("s","a",95),link("b","s",95)]}),null);
  assert.equal(run({characters:[{...sofia,initiative:3},character("a")]}),null);
  assert.equal(run({characters:[sofia,{...sofia,id:"copy"},character("a")]}),null);
});
test("no hint for occupied Sofia or a parallel episode, and recent partners rotate", () => {
  assert.equal(run({occupiedIds:["s"]}),null);
  assert.deepEqual(run({occupiedIds:["a"]}),{initiator_id:"s",other_id:"b"});
  assert.equal(run({history:[{endedAt:null}]}),null);
  assert.deepEqual(run({cooldowns:{"a:s":new Date(now-60_000).toISOString()}}),{initiator_id:"s",other_id:"b"});
  assert.deepEqual(run({history:[{sofiaId:"s",recordedAt:new Date(now-60_000).toISOString(),endedAt:"done",participants:[{id:"a"}]}]}),
    {initiator_id:"s",other_id:"b"});
});

test("the authentic adult driver gets priority when the interest is strong in both directions, without guaranteed outcome",()=>{
 const sofia={id:"sofia",name:"София",age:31,initiative:9};
 const driver={id:"driver",name:"Михаил Корнев",age:36,citySchedule:{profile_key:"sofia-personal-driver"}};
 const other={id:"other",name:"Артём",age:34};
 const relationships=[{character_id:sofia.id,target_character_id:driver.id,sexual_attraction:96},
  {character_id:driver.id,target_character_id:sofia.id,sexual_attraction:94},
  {character_id:sofia.id,target_character_id:other.id,sexual_attraction:100},
  {character_id:other.id,target_character_id:sofia.id,sexual_attraction:100}];
 const input={characters:[sofia,driver,other],relationships,occupiedIds:[],now:Date.parse("2026-12-11T12:00:00Z"),cooldownMs:1000,preferDriver:true};
 assert.equal(chooseSofiaRomanticOpening(input)?.other_id,"driver");
 assert.equal(chooseSofiaRomanticOpening({...input,preferDriver:false})?.other_id,"other");
 assert.equal(chooseSofiaRomanticOpening({...input,occupiedIds:[driver.id]})?.other_id,"other");
 assert.equal(chooseSofiaRomanticOpening({...input,relationships:relationships.filter(r=>r.character_id!==driver.id)})?.other_id,"other");
 assert.equal(chooseSofiaRomanticOpening({...input,characters:[sofia,{...driver,age:17},other]})?.other_id,"other");
});
