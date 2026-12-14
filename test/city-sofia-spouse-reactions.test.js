import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createCityClock} from "../src/city-clock.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {initializeMunicipalBank,advanceMunicipalBank} from "../src/living-world/municipal-bank-sale.js";
import {beginCivicWork,civicDefinitions,moveCivicWork} from "../src/living-world/civic-projects.js";
import {advanceSofiaSpouseReaction,formatSofiaSpouseReactionMemory} from "../src/living-world/sofia-spouse-reactions.js";
import {markSofiaPhoneUpdateHeard,pickSofiaHomeUpdate,selectSofiaPhoneUpdates} from "../src/living-world/sofia-phone-updates.js";

const H=3600000,at=Date.parse("2026-12-10T12:00Z");
const sofia={id:citySofiaId,name:"София",age:28};
const mayor={id:"e45b1892-d41c-4fdd-a206-220d289ea1ab",name:"Андрей Ветров",age:50,citySchedule:{profile_key:"city-mayor"}};
const granov={id:"0ca79fba-9f4f-4b1f-b8c3-7ac530d9771d",name:"Виктор Гранов",age:48,citySchedule:{profile_key:"city-independent-challenger"}};
const roster=[sofia,mayor,granov];
const worldId="sofia-family";
const clock=createCityClock(at);
const scope=(world,cityMs,extra={})=>({world,worldId,cityMs,roster,...extra});
const hex=(...bits)=>createHash("sha256").update(JSON.stringify(bits)).digest("hex").slice(0,32);

test("Sofia celebrates a completed funded project, not the receipt or the plan",()=>{
 const def=civicDefinitions.civic_school,w={city_clock:clock};
 const began=beginCivicWork(def,def.amount,at);
 const row={id:hex(worldId,"project-funding","civic_school","canonical"),requesterId:def.id,projectKey:"civic_school",scopeId:"canonical",
  amount:def.amount,status:"funded",receiptId:"a".repeat(32),createdAt:at-Math.round(H/2),expiresAt:at+H,decidedAt:at,civic:began};
 const before={...w,living_world_project_funding:{version:1,worldId,items:[row]}};
 assert.strictEqual(advanceSofiaSpouseReaction(scope(before,at+H)),before);
 const after={...before,living_world_project_funding:{version:1,worldId,items:[{...row,civic:moveCivicWork(def,began,began.nextAt)}]}};
 const react=advanceSofiaSpouseReaction(scope(after,began.nextAt+H));
 assert.match(selectSofiaPhoneUpdates(scope(react,began.nextAt+H))[0].context,/Школа.*довели до конца/u);
 const memory=formatSofiaSpouseReactionMemory(scope(react,began.nextAt+H,{actorId:sofia.id}));
 assert.match(memory,/радовалась за Макса.*ещё не поднимала/u);
 assert.equal(formatSofiaSpouseReactionMemory(scope(react,began.nextAt+H,{actorId:mayor.id})),"");
});
test("A saved election result yields a personal opening once, at home or by call, never a fake conversation",()=>{
 const initial=initializeMunicipalBank(scope({city_clock:clock},at));
 const voteAt=initial.city_municipal_bank.electionAt;
 const voted=advanceMunicipalBank(scope(initial,voteAt));
 const paused={...voted,city_clock:{...clock,paused:true,manualPause:true}};
 assert.strictEqual(advanceSofiaSpouseReaction(scope(paused,voteAt)),paused);
 assert.strictEqual(advanceSofiaSpouseReaction(scope(initial,voteAt-1)),initial);
 const one=advanceSofiaSpouseReaction(scope(voted,voteAt+H));
 assert.equal(one.city_text_inbox,undefined);
 const alone=pickSofiaHomeUpdate({...scope(one,voteAt+H),isHome:true,locationId:"homehall",visitor:{characterId:sofia.id,locationId:"homeliving",presenceSource:"local_confirmed"}});
 assert.equal(alone,null);
 const near=pickSofiaHomeUpdate({...scope(one,voteAt+H),isHome:true,locationId:"homehall",visitor:{characterId:sofia.id,locationId:"homehall",presenceSource:"local_confirmed"}});
 assert.ok(near?.context);
 const wrong=markSofiaPhoneUpdateHeard({...scope(one,voteAt+H),actorId:sofia.id,context:near.context,channel:"home",transcript:[{speaker_type:"user",content:near.opening}]});
 assert.strictEqual(wrong,one);
 const heard=markSofiaPhoneUpdateHeard({...scope(one,voteAt+H),actorId:sofia.id,context:near.context,channel:"home",transcript:[{speaker_type:"character",content:near.opening}]});
 assert.deepEqual(selectSofiaPhoneUpdates(scope(heard,voteAt+H)),[]);
 assert.match(formatSofiaSpouseReactionMemory(scope(heard,voteAt+2*H,{actorId:sofia.id})),/уже подняла это дома/u);
 assert.strictEqual(advanceSofiaSpouseReaction(scope(heard,voteAt+14*H)),heard);
});
