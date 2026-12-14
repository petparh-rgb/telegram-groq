import test from "node:test";
import assert from "node:assert/strict";
import {createCityClock} from "../src/city-clock.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {advanceSofiaConfidence,classifySofiaConfidence,formatSofiaConfidenceMemory,readSofiaCallConfidence,rememberSofiaConfidence} from "../src/living-world/sofia-confidences.js";
import {markSofiaPhoneUpdateHeard,pickSofiaHomeUpdate,selectSofiaPhoneUpdates} from "../src/living-world/sofia-phone-updates.js";

const H=3600000,at=200*H,worldId="world-A";
const base={worldId,actorId:citySofiaId};
const world={city_clock:createCityClock(at,at),untouched:{money:7}};
const write=(subject=world,opts={})=>rememberSofiaConfidence({...base,world:subject,cityMs:at,sourceId:"turn-1",channel:"home",kind:"hurt",...opts});
const tick=(subject,after=18)=>advanceSofiaConfidence({...base,world:subject,cityMs:at+after*H});
const user=content=>({speaker_type:"user",content});
const reply=(content,character_id=citySofiaId)=>({speaker_type:"character",content,character_id});

test("only explicit spoken feelings or a request to stop qualify",()=>{
 assert.equal(classifySofiaConfidence("София, меня это задело. Не ожидал."),"hurt");
 assert.equal(classifySofiaConfidence("Я переживаю из-за банка."),"worried");
 assert.equal(classifySofiaConfidence("Я очень рад за Ветрова."),"glad");
 assert.equal(classifySofiaConfidence("Мне стало легче."),"relieved");
 assert.equal(classifySofiaConfidence("*Я устал*"),null);
 assert.equal(classifySofiaConfidence("**Меня это задело.**"),null);
 assert.equal(classifySofiaConfidence("Ты думаешь, меня это задело?"),null);
 assert.equal(classifySofiaConfidence("«Я переживаю», сказала Дарья."),null);
 assert.equal(classifySofiaConfidence("Если я переживаю, ты заметишь?"),null);
 assert.equal(classifySofiaConfidence("Я не переживаю."),null);
 assert.equal(classifySofiaConfidence("Я переживаю, но не хочу об этом говорить."),"declined");
});
test("private call requires Sofia's actual reply and honors a later refusal",()=>{
 assert.equal(readSofiaCallConfidence([user("Меня это задело.")]),null);
 assert.equal(readSofiaCallConfidence([user("Я устал."),reply("Понимаю.","another")]),null);
 assert.equal(readSofiaCallConfidence([user("Я устал."),reply("Давай отдохнём.")]),"tired");
 assert.equal(readSofiaCallConfidence([user("Я устал."),reply("Давай отдохнём."),user("Давай сменим тему.")]),"declined");
});
test("memory is actor and world scoped and does not embed raw statements",()=>{
 const saved=write(world,{raw:"Личный текст"});
 assert.equal(write(saved),saved);
 assert.equal(write(world,{actorId:"another"}),world);
 assert.equal(saved.untouched,world.untouched);
 assert.equal(saved.city_clock,world.city_clock);
 assert.ok(!JSON.stringify(saved).includes("Личный текст"));
 const params={...base,world:saved,cityMs:at+H};
 assert.match(formatSofiaConfidenceMemory(params),/задело/u);
 assert.equal(formatSofiaConfidenceMemory({...params,actorId:"other"}),"");
 assert.equal(formatSofiaConfidenceMemory({...params,worldId:"different"}),"");
});
test("one next-day follow-up with confirmed same-room delivery or the normal phone queue",()=>{
 const saved=write();
 assert.equal(tick(saved,17),saved);
 assert.equal(tick(saved,73),saved);
 const pending=tick(saved);
 assert.equal(tick(pending,19),pending);
 const scope={...base,world:pending,cityMs:at+18*H};
 const byPhone=selectSofiaPhoneUpdates(scope);
 assert.equal(byPhone.length,1);
 const locationId="homehall";
 const visitor={characterId:citySofiaId,locationId,presenceSource:"local_confirmed"};
 assert.equal(pickSofiaHomeUpdate({...scope,isHome:true,locationId,visitor:{...visitor,locationId:"kitchen"}}),null);
 const home=pickSofiaHomeUpdate({...scope,isHome:true,locationId,visitor});
 assert.equal(home.id,byPhone[0].id);
 const heard=markSofiaPhoneUpdateHeard({...scope,context:home.context,channel:"home",
   transcript:[{speaker_type:"character",content:home.opening}]});
 assert.deepEqual(selectSofiaPhoneUpdates({...scope,world:heard}),[]);
});
test("decline or supersession cancels the invitation; replay cannot cancel a later confidence",()=>{
 const pending=tick(write());
 const stopped=write(pending,{kind:"declined",sourceId:"stop",cityMs:at+19*H});
 assert.deepEqual(selectSofiaPhoneUpdates({...base,world:stopped,cityMs:at+20*H}),[]);
 assert.match(formatSofiaConfidenceMemory({...base,world:stopped,cityMs:at+20*H}),/Не поднимай/u);
 const newer=write(stopped,{kind:"glad",sourceId:"new",cityMs:at+22*H});
 assert.equal(write(newer,{kind:"declined",sourceId:"stop",cityMs:at+23*H}),newer);
 assert.equal(tick(newer,41),newer);
 assert.notEqual(tick(newer,67),newer);
});
test("pause, clock transition, vacation and invalid cross-world state never enqueue",()=>{
 for(const patch of [{city_clock:{...world.city_clock,paused:true,manualPause:true}},
   {city_clock:{...world.city_clock,revision:1}},{pending_incoming_call:true},
   {per_character:{[citySofiaId]:{living_world_vacation_id:"away"}}}]){
  const saved=write({...world,...patch});
  assert.equal(tick(saved),saved);
 }
 const saved=write();
 assert.equal(advanceSofiaConfidence({...base,world:saved,worldId:"other",cityMs:at+18*H}),saved);
});
