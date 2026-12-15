import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {readNovolendSeason,applyNovolendEpisode,readSeasonNews,formatSeasonActorMemory,seasonField,seasonHours,preserveOwnerStoryLedgers} from "../src/living-world/novolend-season.js";
import {parseCommercePhoneAction,applyCommercePhoneAction,readCommercePhone} from "../src/living-world/commerce-phone.js";

const H=3600000,worldId="season-test",start=1801010000000;
const original={living_world_phone_revision:0,city_sofia_bank_handover:{worldId,pauseBetrayal:true,at:start},
 city_municipal_bank:{keep:true},city_sofia_career:{keep:true},[seasonField]:{worldId,version:1,startedAt:start,history:[]}};
const characters=[{id:"max",name:"Макс",age:35},{id:citySofiaId,name:"София",age:25}];
const scope=(world=original,cityMs=start)=>({world,worldId,cityMs,realMs:cityMs,characters});
const req=(id,choice,revision)=>({action:"city_episode",revision,payload:{episodeId:id,choice}});
test("18 unique episodes play in both directions without previews or automatic choices",()=>{
 for(const answer of ["a","b"]){
  const before=readNovolendSeason(scope(original,start-1));
  assert.equal(before,null);
  let world=original,now=start;
  const seen=new Set(),results=[];
  for(let n=0;n<18;n++){
   const active=readNovolendSeason(scope(world,now));
   assert.equal(active.done,n);assert.equal(active.total,18);
   assert.equal(active.episode.choices.length,2);
   assert.equal(seen.has(active.episode.id),false);seen.add(active.episode.id);
   assert.equal(applyNovolendEpisode(scope(world,now),{episodeId:"future-episode",choice:answer}),null);
   const op=applyCommercePhoneAction({...scope(world,now),request:req(active.episode.id,answer,world.living_world_phone_revision)});
   assert.equal(op.ok,true,op.reason);
   const got=readNovolendSeason(scope(op.world,now));
   assert.equal(got.episode,undefined);assert.equal(got.done,n+1);
   results.push(got.last.text);
   assert.equal(applyNovolendEpisode(scope(op.world,now),{episodeId:active.episode.id,choice:answer}),null);
   for(const k of ["city_sofia_bank_handover","city_municipal_bank","city_sofia_career","living_world_city_economy"])assert.equal(op.world[k],original[k]);
   world=op.world;
   now+=seasonHours*H;
  }
  assert.equal(readNovolendSeason(scope(world,now)).finished,true);
  assert.equal(new Set(results).size,18);
  assert.match(formatSeasonActorMemory({...scope(world,now),actorId:citySofiaId}),/Алина|показ|София/);
  assert.equal(formatSeasonActorMemory({...scope(world,now),actorId:"max"}),"");
  assert.ok(readSeasonNews(scope(world,now)).length>2);
 }
});
test("no catch-up flood or spoiler in the owner view, stale revision rejected",()=>{
 const now=start+30*24*H;
 const card=readCommercePhone(scope(original,now)).citySeason;
 assert.equal(card.done,0);assert.equal(card.last,undefined);
 assert.ok(card.episode.id);
 assert.doesNotMatch(JSON.stringify(card),/просро́ченными разрешениями|бывшая наставница|Пятница до закрытия/);
 const post=applyCommercePhoneAction({...scope(original,now),request:req(card.episode.id,"a",1)});
 assert.equal(post.reason,"stale_revision");
 const selected=applyCommercePhoneAction({...scope(original,now),request:req(card.episode.id,"a",0)});
 assert.equal(selected.ok,true);
 assert.equal(readNovolendSeason(scope(selected.world,now+1)).episode,undefined);
 assert.equal(readSeasonNews(scope(selected.world,now+1)).length,0);
 assert.equal(parseCommercePhoneAction({...req(card.episode.id,"a",0),payload:{episodeId:card.episode.id,choice:"a",amount:1}}),null);
 assert.equal(readNovolendSeason({...scope(original,now),worldId:"wrong"}),null);
});

test("simulator commit preserves the latest real player choice and never restores a paused experiment reset",()=>{
 const ledger={version:1,history:[{episodeId:"uninvited",choice:"a",at:start}]};
 const next={[seasonField]:{history:[]},city_bank_betrayal_experiment:{step:4},keep:true};
 preserveOwnerStoryLedgers(next,{[seasonField]:ledger,living_world_phone_revision:5,city_sofia_bank_handover:{pauseBetrayal:true}});
 assert.equal(next[seasonField],ledger);
 assert.equal(next.living_world_phone_revision,5);
 assert.equal(next.city_sofia_bank_handover.pauseBetrayal,true);
 assert.equal(next.city_bank_betrayal_experiment,undefined);
 assert.ok(next.keep);
});
