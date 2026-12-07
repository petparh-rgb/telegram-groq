import test from "node:test";
import assert from "node:assert/strict";
import {advanceSocialExperience,buildFamiliarityWeights} from "../src/living-world/resident-social-experience.js";
const now=Date.parse("2026-12-07T10:00:00Z"),day=86400000;
const characters=[{id:"a",name:"Анна",age:30},{id:"b",name:"Иван",age:32},{id:"c",name:"Павел",age:33}];
const row=(suffix,extra={})=>({world_id:"w",event_type:"offscreen",event_key:"lw-public-dialogue:w:"+suffix.repeat(32),occurred_at:new Date(now-day).toISOString(),participant_ids:["a","b"],known_by:["a","b"],description:"Не копировать текст",...extra});
const args={characters,worldId:"w",realMs:now};
test("familiarity learns only exact participant-scoped saved public dialogue IDs and deduplicates replay",()=>{
 const a=row("a"),b=row("b");
 const experience=advanceSocialExperience({...args,savedRows:[a,b,a,row("c",{world_id:"other"}),row("d",{known_by:["a","b","c"]}),row("e",{event_key:"ordinary-event"})]});
 assert.equal(experience.items.length,2);
 assert.deepEqual(advanceSocialExperience({...args,previous:experience,savedRows:[a]}),experience);
 assert.equal(buildFamiliarityWeights({...args,experience}).get('["a","b"]'),.08);
 assert.doesNotMatch(JSON.stringify(experience),/Не копировать/);
 assert.equal(advanceSocialExperience({...args,savedRows:[a],occupiedIds:["a"]}).items.length,0);
});
test("prior experience expires, conflicts are suppressed, and familiarity is bounded",()=>{
 const rows=["a","b","c","d","e"].map(x=>row(x));
 const experience=advanceSocialExperience({...args,savedRows:rows});
 assert.equal(buildFamiliarityWeights({...args,experience}).get('["a","b"]'),.12);
 assert.equal(buildFamiliarityWeights({...args,realMs:now+31*day,experience}).size,0);
 assert.equal(buildFamiliarityWeights({...args,worldId:"other",experience}).size,0);
 const conflict=advanceSocialExperience({...args,savedRows:[row("a"),row("a",{participant_ids:["a","c"],known_by:["a","c"]})]});
 assert.equal(conflict.items.length,0);
});
