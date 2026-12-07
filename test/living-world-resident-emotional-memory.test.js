import test from "node:test";
import assert from "node:assert/strict";
import {advanceEmotionalMemory,buildEmotionalPreferenceWeights,buildRepairOpportunity} from "../src/living-world/resident-emotional-memory.js";
const now=Date.parse("2026-12-07T10:00:00Z"),day=86400000;
const characters=[{id:"a",name:"Анна",age:30},{id:"b",name:"Иван",age:32},{id:"c",name:"Павел",age:33}];
const row={world_id:"w",source_story_id:"s",event_type:"offscreen",event_key:"lw-public-dialogue:w:"+"a".repeat(32),occurred_at:new Date(now-day).toISOString(),participant_ids:["a","b"],known_by:["a","b"],description:"Не копировать текст"};
const proposal={plan_id:"a".repeat(32),impressions:[{actor_id:"a",target_id:"b",impression:"negative"},{actor_id:"b",target_id:"a",impression:"positive"},{actor_id:"a",target_id:"c",impression:"positive"}]};
const args={characters,worldId:"w",realMs:now,proposals:[proposal],dialogueRows:[row],savedRows:[row]};
test("opposite directional impressions are retained only for an exactly saved dialogue",()=>{
 const memory=advanceEmotionalMemory(args);
 assert.equal(memory.items.length,2);
 assert.equal(memory.items[0].impression,"negative");assert.equal(memory.items[1].impression,"positive");
 assert.equal(buildEmotionalPreferenceWeights({...args,memory}).get('["a","b"]'),0);
 assert.doesNotMatch(JSON.stringify(memory),/Не копировать/);
 assert.deepEqual(advanceEmotionalMemory({...args,previous:memory}),memory);
 for(const patch of [{savedRows:[]},{savedRows:[{...row,description:"Different"}]},{savedRows:[{...row,known_by:["a","b","c"]}]},{occupiedIds:["a"]},{proposals:[proposal,proposal]}])assert.equal(advanceEmotionalMemory({...args,...patch}).items.length,0);
});
test("negative impressions decay and remain bounded, repeated directional proposals are rejected",()=>{
 const p={...proposal,impressions:[proposal.impressions[0]]};
 const memory=advanceEmotionalMemory({...args,proposals:[p]});
 assert.equal(buildEmotionalPreferenceWeights({...args,memory}).get('["a","b"]'),-.06);
 assert.equal(buildEmotionalPreferenceWeights({...args,memory,realMs:now+8*day}).get('["a","b"]'),-.03);
 assert.equal(buildEmotionalPreferenceWeights({...args,memory,realMs:now+31*day}).size,0);
 assert.equal(buildEmotionalPreferenceWeights({...args,memory,worldId:"other"}).size,0);
 assert.equal(advanceEmotionalMemory({...args,proposals:[{...p,impressions:[p.impressions[0],p.impressions[0]]}]}).items.length,0);
});

test("repair opportunities require an earlier negative impression, mutual viable relationships and no prior invitation",()=>{
 const memory=advanceEmotionalMemory({...args,proposals:[{...proposal,impressions:[proposal.impressions[0]]}]});
 const relationshipRows=[{character_id:"a",target_character_id:"b",trust:60,tension:40},{character_id:"b",target_character_id:"a",trust:50,tension:30}];
 const input={...args,memory,cityMs:now,relationshipRows,invitations:{status:"not_recorded",items:[]}};
 assert.deepEqual(buildRepairOpportunity(input),{host_id:"a",guest_id:"b"});
 for(const patch of [{occupiedIds:["a"]},{relationshipRows:[]},{relationshipRows:[relationshipRows[0],{...relationshipRows[1],tension:90}]},{realMs:now-1},{realMs:now+15*day},{invitations:{status:"unavailable",items:[]}},{invitations:{status:"snapshot_available",items:[{hostId:"b",guestId:"a",decision:"declined"}]}},{plans:[{participant_ids:["a","b"],ends_at:new Date(now+day).toISOString()}]}])assert.equal(buildRepairOpportunity({...input,...patch}),null);
 const both=advanceEmotionalMemory(args);assert.equal(buildRepairOpportunity({...input,memory:both}),null);
 assert.doesNotMatch(JSON.stringify(buildRepairOpportunity(input)),/trust|tension|negative/);
});
