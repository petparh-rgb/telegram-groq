import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {advanceSofiaFoundation} from "../src/living-world/sofia-career.js";
import {advanceSofiaCareerMemory,formatSofiaCareerMemory,readSofiaAgencyMilestoneNews,readSofiaCareerReputation,replyFromSofiaCareerMemory,
 rememberSofiaBusinessRole,sofiaCareerMemoryDue} from "../src/living-world/sofia-career-memory.js";
import {readCityText,sendCityText} from "../src/city-text-inbox.js";
import {createCityTextDialogue} from "../src/city-text-dialogue.js";

const H=3600000,DAY=24*H,cityMs=Date.parse("2026-12-10T14:00:00Z");
const worldId="city-career-memory-test",roster=[{id:citySofiaId,name:"София",age:28}];
const storyId="64a0c240-2860-48f4-96df-4fac04683832";
const original={city_sofia_career:{worldId,version:1,dream:{storyId,turnId:"9"},
 agency:{ownerId:citySofiaId,openedAt:cityMs-3*H,storyId}}};
const at=(world,at=cityMs)=>({world,worldId,realMs:at,cityMs:at,roster});
const career=(world,atMs=cityMs,id=citySofiaId)=>formatSofiaCareerMemory({...at(world,atMs),actorId:id});
const recall=(world,question,atMs=cityMs,id=citySofiaId)=>replyFromSofiaCareerMemory({...at(world,atMs),actorId:id,question});
const approach=(world,t)=>{
 const point=new Date(t-H).toISOString();
 return {...world,per_character:{[citySofiaId]:{public_location_id:"modelagencystudio",public_location_at:point}},
  living_world_execution:{journal:[{type:"arrive",id:"lw-1",worldId,actorId:citySofiaId,locationId:"modelagencystudio",recordedAt:point,cityMs:t-H}]}};
};
test("ownership remains in Sofia's world-scoped memory even with no messages or diary",()=>{
 assert.match(career(original),/Макс оформил его на меня/);
 assert.match(career(original),/сам предложил/);
 assert.equal(career(original,cityMs,"other"),"");
 assert.equal(career({...original,city_sofia_career:{...original.city_sofia_career,worldId:"different"}}),"");
 assert.match(recall(original,"Кто тебе подарил агентство?"),/теперь моя/);
 assert.equal(recall(original,"Хочешь, я куплю тебе это агентство?"),null);
 assert.match(recall({},"Как твоё агентство?"),/ещё мечтаю/);
 assert.deepEqual(readSofiaCareerReputation(at(original)),{recognition:0,respect:0});
});
test("payment and final ownership are separate facts in Sofia's recall",()=>{
 const pending={city_sofia_career:{worldId,version:1,dream:{storyId,turnId:"9"},
  pending:{ownerId:citySofiaId,listingId:"model-agency",cityAt:cityMs,receiptId:"stable"}}};
 assert.match(recall(pending,"Как дела с агентством?"),/уже оплачено.*оформят/u);
 assert.match(career(pending),/После нашей сцены/);
 assert.equal(readSofiaCareerReputation(at(pending)).recognition,0);
 assert.equal(advanceSofiaCareerMemory(at(pending)),pending);
});
test("studio achievements require Sofia's real current arrival, not a calendar entry or a replay",()=>{
 const confirmed=approach(original,cityMs);
 const missing={...confirmed,living_world_execution:{journal:[]}};
 const old={...confirmed,per_character:{[citySofiaId]:{...confirmed.per_character[citySofiaId],living_world_historical_public_at:confirmed.per_character[citySofiaId].public_location_at}}};
 for(const w of [original,missing,old,{...confirmed,city_clock:{paused:true}}])
   assert.equal(readSofiaAgencyMilestoneNews(at(advanceSofiaCareerMemory(at(w)))).length,0);
 const worked=advanceSofiaCareerMemory(at(confirmed));
 const news=readSofiaAgencyMilestoneNews(at(worked));
 assert.equal(news.length,1);assert.match(news[0].title,/портфолио/);
 assert.deepEqual(readSofiaCareerReputation(at(worked)),{recognition:8,respect:4});
 assert.match(recall(worked,"Как там твоё портфолио?"),/собрала первое/);
 assert.match(recall(worked,"Есть ли новости про лукбук?"),/ещё не закончила/);
 assert.equal(advanceSofiaCareerMemory(at(worked)),worked);
});
test("funded grants raise reputation without inventing their completion and are shared once in the private phone",()=>{
 const start=cityMs-3*DAY;
 const open={city_sofia_career:{...original.city_sofia_career,agency:{...original.city_sofia_career.agency,openedAt:start-DAY},
  foundation:{ownerId:citySofiaId,openedAt:start,budget:5_000_000,nextAt:start+2*DAY,grants:[]}}};
 const funded=advanceSofiaFoundation(at(open));
 assert.equal(funded.city_sofia_career.foundation.grants.length,1);
 assert.equal(sofiaCareerMemoryDue(at(funded)),true);
 const notified=advanceSofiaCareerMemory(at(funded));
 assert.deepEqual(readSofiaCareerReputation(at(notified)),{recognition:3,respect:6});
 const msg=readCityText(at(notified)).threads[0].messages[0];
 assert.equal(msg.mine,false);
 assert.match(msg.text,/Кружки после школы/);
 assert.match(career(notified),/Результат проекта пока не подтверждён.*поделилась/u);
 assert.equal(advanceSofiaCareerMemory(at(notified)),notified);
 assert.equal(advanceSofiaCareerMemory(at({...funded,city_clock:{manualPause:true}})).city_text_inbox,undefined);
 assert.ok(!career(notified).includes("отделение получило оборудование"));
});
test("proactive messages never supersede a player's pending text and role changes stay grounded",()=>{
 const payload={recipient:citySofiaId,nonce:"64a0c240-2860-48f4-96df-4fac04683832",message:"Как дела?"};
 const pending=sendCityText({...at(original,cityMs-H),payload,reply:false}).world;
 assert.equal(advanceSofiaCareerMemory(at(pending)),pending);
 const old=rememberSofiaBusinessRole({...at(original),listingId:"cafe",kind:"assign",revision:3});
 const ended=rememberSofiaBusinessRole({...at(old,cityMs+H),listingId:"cafe",kind:"end",revision:4});
 assert.match(career(ended,cityMs+2*H),/больше не управляю/);
 assert.doesNotMatch(career(ended,cityMs+2*H),/владею.*Кафе/);
});
test("direct career recall in the phone inbox survives provider outage",async()=>{
 const chat=createCityTextDialogue({complete:async()=>{throw Error("provider offline");}});
 const reply=await chat({...at(original),payload:{recipient:citySofiaId,message:"Расскажи, как твоё агентство?"}});
 assert.match(reply?.text,/«Линия» теперь моя/);
 assert.ok(reply.contextKey.includes("МОЯ ПАМЯТЬ О КАРЬЕРЕ"));
});

test("Sofia knows Max gave her the agency but cannot show it before her own verified visit",()=>{
 const question="Ты уже была в агентстве?";
 assert.match(recall(original,question),/Ты же сам подарил.*ещё не успела.*съездим вместе/u);
 assert.match(recall(original,"Покажешь агентство?"),/ещё не успела/u);
 assert.match(career(original),/не предлагай показать/u);
 const fake=approach(original,cityMs);
 fake.living_world_execution.journal[0].worldId="other";
 assert.match(recall(fake,question),/ещё не успела/u);
 const visited=approach(original,cityMs);
 assert.doesNotMatch(career(visited),/не предлагай показать/u);
 const recorded=advanceSofiaCareerMemory(at(visited));
 assert.equal(recorded.city_sofia_career_memory.firstAgencyVisit.arrivalId,"lw-1");
 const after={...recorded,living_world_execution:{journal:[]}};
 assert.doesNotMatch(career(after),/не предлагай показать/u);
});
