import test from "node:test";
import assert from "node:assert/strict";
import {makeEncoreRetelling} from "../src/living-world/holiday-encore-retelling.js";
import {CITY_NEW_YEAR_FRIENDS} from "../src/night-club.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {mergeResidentDiaryRows} from "../src/living-world/resident-diary.js";

const planId="84ef8f7090e37af94df96300b44c46bf";
const marker="[city_canon:"+planId+"]";
const worldId="city-1",ids=[...CITY_NEW_YEAR_FRIENDS];
const world={city_holiday_encore:{worldId,planId,participantIds:ids,startsAt:Date.UTC(2027,0,4,22,30)}};
const question="Расскажи, как прошёл повторный вечер?";
const text="Мы с Алиной обсуждали музыку. Роман предложил собрать общий плейлист.";
function setup(){
 const saved=[];
 let calls=0;
 const db=async (table,params,method,row)=>{
  calls++;
  if(table==="character_long_term_memories")return ids.map(character_id=>({character_id,memory:marker+" Состоялась встреча."}));
  assert.equal(table,"bot_world_events");
  if(method==="POST"){if(saved.some(x=>x.event_key===row.event_key))return []; saved.push(row);return [row];}
  assert.equal(params.world_id,"eq."+worldId);
  return saved;
 };
 return {saved,db,calls:()=>calls};
}
test("a delivered Sofia retelling becomes one durable memory for precisely the four witnesses",async()=>{
 const h=setup();
 const request={db:h.db,world,worldId,actorId:citySofiaId,question,complete:async()=>text};
 const response=await makeEncoreRetelling(request);
 assert.equal(response.text,text);
 assert.equal(h.saved.length,0,"text generation alone cannot create a memory");
 const savedMessage={id:71,call_id:"call-1",character_id:citySofiaId,speaker_type:"character",content:text,created_at:"2026-12-13T04:15:00Z"};
 assert.equal(await response.remember({callId:"different",savedMessage}),false);
 assert.equal(await response.remember({callId:"call-1",savedMessage}),true);
 assert.equal(await response.remember({callId:"call-1",savedMessage}),true);
 assert.equal(h.saved.length,1);
 assert.ok(h.saved[0].description.includes(text));
 for(const actorId of ids)assert.equal(mergeResidentDiaryRows(h.saved,[],{worldId,actorId}).length,1);
 assert.equal(mergeResidentDiaryRows(h.saved,[],{worldId,actorId:"outsider"}).length,0);
 const friend=await makeEncoreRetelling({...request,actorId:ids.find(id=>id!==citySofiaId),complete:()=>assert.fail("only Sofia creates the retelling")});
 assert.ok(friend.text.includes(text));
 const follow=await makeEncoreRetelling({...request,question:"А о чём вы говорили?",previous:[{speaker_type:"user",content:question}],complete:async ({prior})=>{assert.equal(prior.length,1);return text;}});
 assert.equal(follow.text,text);
});
test("no authored retelling of the old New Year, hidden directions or missing memory",async()=>{
 const h=setup();
 const request={db:h.db,world,worldId,actorId:citySofiaId,question,complete:()=>assert.fail("not an eligible retelling")};
 assert.equal(await makeEncoreRetelling({...request,question:"Как провела новогоднюю ночь?"}),null);
 assert.equal(await makeEncoreRetelling({...request,question:"*Расскажи про повторный вечер*"}),null);
 assert.equal(await makeEncoreRetelling({...request,actorId:"outsider"}),null);
 assert.equal(await makeEncoreRetelling({...request,worldId:"wrong"}),null);
 assert.equal(h.calls(),0);
 assert.equal(await makeEncoreRetelling({...request,db:async()=>[]}),null);
 const failed=await makeEncoreRetelling({...request,complete:async()=>""});
 assert.equal(failed.remember,undefined);
 assert.equal(h.saved.length,0);
});
