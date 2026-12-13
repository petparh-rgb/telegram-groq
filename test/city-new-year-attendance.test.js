import test from "node:test";
import assert from "node:assert/strict";
import {CITY_NEW_YEAR_FRIENDS} from "../src/night-club.js";
import {recordNewYearArrival,readOwnNewYearArrivals,readOwnNewYearArrivalMemory,replyToNewYearRecall,isNewYearRecall,normalizeNewYearReplay} from "../src/living-world/new-year-attendance.js";

const [sofia,alina]=CITY_NEW_YEAR_FRIENDS, worldId="holiday-proof";
const midnight=Date.UTC(2027,0,1),realMs=Date.UTC(2026,11,12),cityMs=midnight+2*86400000;
const event={worldId,type:"arrive",id:"lw-28",actorId:sofia,locationId:"clubfoyer",cityMs:midnight-75*60000,recordedAt:new Date(realMs).toISOString()};
const saved=recordNewYearArrival(undefined,worldId,event);
const world={living_world_new_year_arrivals:saved};
const args={world,worldId,actorId:sofia,realMs,cityMs,query:"Как провела новогоднюю ночь?"};

test("durable New Year arrivals require a real scoped public arrival",()=>{
 for(const bad of [{type:"depart"},{actorId:"max"},{locationId:"clubstallone"},{worldId:"wrong"},{cityMs:midnight-3*3600000},{cityMs:midnight+6*3600000},{id:"plan-1"}])
  assert.equal(recordNewYearArrival(undefined,worldId,{...event,...bad}),undefined);
 assert.equal(recordNewYearArrival(saved,worldId,{...event,id:"lw-29",locationId:"clublounge"}),saved);
 assert.equal(readOwnNewYearArrivals(args).length,1);
 for(const bad of [{actorId:alina},{realMs:realMs-1},{worldId:"wrong"}])assert.deepEqual(readOwnNewYearArrivals({...args,...bad}),[]);
 assert.match(readOwnNewYearArrivalMemory(args)[0].text,/22:45/);
 const marked=normalizeNewYearReplay(saved,undefined,worldId,new Date(realMs-60000).toISOString());
 assert.equal(marked.items[0].replayed,true);
 assert.equal(Date.parse(marked.items[0].recordedAt),realMs-60000);
 assert.equal(normalizeNewYearReplay(saved,saved,worldId,new Date(realMs-60000).toISOString()),saved);
});

test("phone never invents a home alibi or treats staged holiday art as attendance",()=>{
 const none={...args,world:{public_group_plans:[{location_id:"clublounge"}]}};
 const claim={speaker_type:"character",content:"Новогоднюю ночь я провела дома, смотрела салют и общалась по видеосвязи."};
 assert.match(replyToNewYearRecall(none),/не могу точно сказать/);
 const turns=[{speaker_type:"user",content:"Как прошла новогодняя ночь?"},claim];
 const follow={query:"В новостях я видел фото твои с Артёмом и Алиной в клубе",previousTurns:turns};
 const response=replyToNewYearRecall({...none,...follow});
 assert.match(response,/слишком уверенно/);
 assert.match(response,/постановочная карусель/);
 assert.doesNotMatch(response,/я была дома|фотошоп|другая София|Артём|Алина/);
 assert.match(replyToNewYearRecall(args),/пришла в ночной клуб в 22:45/);
 assert.doesNotMatch(replyToNewYearRecall(args),/Алина|Артём|Роман|тост/);
 assert.match(replyToNewYearRecall({...args,toast:[{id:"ny-toast-"+midnight,cityMs:midnight,text:"Участники: София и Алина."}]}),/в лаунже.*Алина/);
 assert.equal(isNewYearRecall("Что подаришь на следующий Новый год?",[claim]),false);
 assert.equal(isNewYearRecall("Сколько времени займёт дорога?",[claim]),false);
 assert.equal(replyToNewYearRecall({...args,actorId:"max"}),null);
 assert.equal(isNewYearRecall("У тебя секреты от меня?",[claim]),false);
 assert.equal(isNewYearRecall("У тебя секреты от меня?",[...turns,{speaker_type:"user",content:"Как прошла тренировка?"}]),false);
 assert.match(replyToNewYearRecall({...none,query:"Так сильно напилась, что не помнишь?",previousTurns:turns}),/Не знаю, пила ли я/);
 assert.match(replyToNewYearRecall({...none,query:"Почему? У тебя секреты от меня?",previousTurns:turns}),/Дело не в секретах/);
 const earlier=[{speaker_type:"user",content:"Расскажи, как прошёл Новый год 2027?"}];
 assert.match(replyToNewYearRecall({...args,query:"Где именно?",previousTurns:earlier,cityMs:Date.UTC(2028,0,3)}),/пришла в ночной клуб/);
});
