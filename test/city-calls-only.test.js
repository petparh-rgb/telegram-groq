import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {enqueueSofiaPhoneUpdate,markSofiaPhoneUpdateHeard,pickSofiaHomeUpdate,readSofiaPhoneUpdate,selectSofiaPhoneUpdates} from "../src/living-world/sofia-phone-updates.js";
import {advanceSofiaCareerMemory} from "../src/living-world/sofia-career-memory.js";

const worldId="calls-only-world",cityMs=Date.parse("2026-12-10T12:00Z");
const base={worldId,cityMs},sofia={id:citySofiaId,name:"София",age:28};
const text="Макс, я волнуюсь за тебя. Ты как?";
const entry=(world={})=>enqueueSofiaPhoneUpdate({...base,world,key:"municipal:bank-concern",text});
test("private call update comes from a stable, actor-scoped source with one opening",()=>{
 const world=entry(),queued=selectSofiaPhoneUpdates({...base,world});
 assert.equal(queued.length,1);assert.equal(entry(world),world);
 const {id,context}=queued[0];
 assert.equal(readSofiaPhoneUpdate(context,citySofiaId).opening,text);
 assert.equal(readSofiaPhoneUpdate(context,"other"),null);
 assert.equal(readSofiaPhoneUpdate("[phone_callback]"+context,citySofiaId).id,id);
 assert.equal(selectSofiaPhoneUpdates({...base,world:{...world,city_clock:{paused:true}}}).length,0);
 assert.equal(selectSofiaPhoneUpdates({...base,world,cityMs:cityMs+2*86400000}).length,0);
 assert.strictEqual(markSofiaPhoneUpdateHeard({...base,world,context,actorId:citySofiaId,transcript:[]}),world);
 const done=markSofiaPhoneUpdateHeard({...base,world,context,actorId:citySofiaId,
  transcript:[{speaker_type:"character",content:text}]});
 assert.equal(selectSofiaPhoneUpdates({...base,world:done}).length,0);
});
test("in-person initiative requires the actual same confirmed home room and supersedes ringing",()=>{
 const world=entry({city_municipal_bank:{worldId,wifeConcern:{noticedAt:cityMs}}});
 const args={...base,world,isHome:true,locationId:"homehall",visitor:{characterId:citySofiaId,locationId:"homehall",presenceSource:"local_confirmed",present:true}};
 assert.ok(pickSofiaHomeUpdate(args));
 assert.equal(pickSofiaHomeUpdate({...args,isHome:false}),null);
 assert.equal(pickSofiaHomeUpdate({...args,visitor:{...args.visitor,locationId:"homekitchen"}}),null);
 assert.equal(pickSofiaHomeUpdate({...args,visitor:{...args.visitor,presenceSource:"schedule"}}),null);
 const home=pickSofiaHomeUpdate(args);
 assert.match(home.eventKey,/^[a-f0-9]{64}$/u);
 const delivered=markSofiaPhoneUpdateHeard({...base,world,actorId:citySofiaId,context:home.context,channel:"home",
  transcript:[{speaker_type:"character",content:home.opening}]});
 assert.equal(delivered.city_municipal_bank.wifeConcern.heardChannel,"home");
 assert.equal(pickSofiaHomeUpdate({...args,world:delivered}),null);
 assert.equal(selectSofiaPhoneUpdates({...base,world:delivered}).length,0);
});
test("Sofia's career news queues a phone call rather than a chat when the City is in calls-only mode",()=>{
 const world={city_sofia_career:{worldId,version:1,agency:{ownerId:citySofiaId,openedAt:cityMs-7200000}}};
 const done=advanceSofiaCareerMemory({...base,world,realMs:cityMs,roster:[sofia],callsOnly:true});
 assert.equal(done.city_text_inbox,undefined);
 assert.ok(selectSofiaPhoneUpdates({...base,world:done})[0]?.context.includes("«Линия»"));
 assert.deepEqual(done.city_sofia_career_memory.shared,[]);
});

test("foreign caller narration cannot enter or leave Sofia's queued call updates",()=>{
 const wrong="Артём звонит Максу: «Привет, как дела?»";
 const empty={};
 assert.strictEqual(enqueueSofiaPhoneUpdate({...base,world:empty,key:"municipal:bank-concern",text:wrong}),empty);
 const world=entry(),queued=selectSofiaPhoneUpdates({...base,world});
 const invalid=structuredClone(world);
 invalid.city_sofia_phone_updates.items[0].text=wrong;
 assert.deepEqual(selectSofiaPhoneUpdates({...base,world:invalid}),[]);
 const context=queued[0].context.replace(text,wrong);
 assert.equal(readSofiaPhoneUpdate(context,citySofiaId),null);
 assert.equal(readSofiaPhoneUpdate("[phone_callback]"+context,citySofiaId),null);
 assert.equal(readSofiaPhoneUpdate(queued[0].context,citySofiaId).opening,text);
 const normal="Артём звонил мне вчера, я расскажу тебе о работе.";
 assert.ok(enqueueSofiaPhoneUpdate({...base,world:empty,key:"municipal:bank-concern",text:normal}).city_sofia_phone_updates);
});
