import test from "node:test";
import assert from "node:assert/strict";
import {advanceEconomy,readEconomyHints,CITY_PRICE_LIST} from "../src/living-world/city-economy.js";
const DAY=86400000,t=Date.parse("2026-12-07T12:00:00Z");
const characters=[{id:"a",name:"Алина",age:26},{id:"b",name:"София",age:27},{id:"d",name:"Макс",age:30}];
const base={worldId:"w",characters,cityMs:t,realMs:t,realStart:t-DAY,runKey:"worldlife:w:s:checkpoint",eventCityAt:at=>at};
function input(kind,category,at=t,n=0,location_id="mall",actor_id="a"){
 const event_description="Намерение или выполненная работа "+n;
 return {proposals:[{actor_id,kind,category,location_id,event_description}],savedRows:[{world_id:"w",event_type:"offscreen",event_key:base.runKey+":event:"+n,description:event_description,participant_ids:[actor_id],known_by:[actor_id],occurred_at:new Date(at).toISOString()}]};
}
const wallet=s=>s.accounts.find(a=>a.actorId==="a");
test("purchase debits fixed catalog price once; accounts and balances are independent",()=>{
 const args={...base,...input("purchase","shopping")};
 const s=advanceEconomy(args);
 assert.equal(wallet(s).balance,5000-CITY_PRICE_LIST.shopping);
 assert.equal(wallet(s).spent,900);assert.equal(wallet(s).journal.length,1);
 assert.equal(s.accounts.find(a=>a.actorId==="b").balance,5000);
 assert.equal(s.accounts.some(a=>a.actorId==="d"),false);
 assert.deepEqual(advanceEconomy({...args,previous:s}),s);
 const hints=readEconomyHints({...base,previous:s});
 assert.equal(hints.wallets.find(a=>a.actor_id==="a").recent[0].balance_after,4100);
});
test("no overdraft, wrong venue, duplicate or unconfirmed charge",()=>{
 let s;
 for(let i=0;i<6;i++){
  const at=t+i*60000;
  s=advanceEconomy({...base,cityMs:at,realMs:at,previous:s,...input("purchase","shopping",at,i)});
 }
 assert.equal(wallet(s).balance,500);assert.equal(wallet(s).spent,4500);
 assert.equal(wallet(s).journal.length,5);
 const at=t+7*60000;
 const args={...base,cityMs:at,realMs:at,previous:s,...input("purchase","coffee",at,7,"cafe")};
 assert.deepEqual(advanceEconomy({...args,savedRows:[]}),s);
 assert.deepEqual(advanceEconomy({...args,occupiedIds:["a"]}),s);
 assert.deepEqual(advanceEconomy({...args,proposals:[{...args.proposals[0],location_id:"park"}]}),s);
 assert.deepEqual(advanceEconomy({...args,proposals:[args.proposals[0],args.proposals[0]]}),s);
 assert.equal(wallet(advanceEconomy(args)).balance,300);
});
test("work income requires a saved event during a work slot and pays once per city day",()=>{
 const args={...base,...input("income","work")},s=advanceEconomy(args);
 assert.equal(wallet(s).balance,6500);assert.equal(wallet(s).earned,1500);
 const at=t+HOUR();
 assert.deepEqual(advanceEconomy({...base,previous:s,cityMs:at,realMs:at,...input("income","work",at,1)}),s);
 const off=t+7*HOUR();
 assert.deepEqual(advanceEconomy({...base,previous:s,cityMs:off,realMs:off,...input("income","work",off,2)}),s);
 const next=t+DAY;
 assert.equal(wallet(advanceEconomy({...base,previous:s,cityMs:next,realMs:next,realStart:t,...input("income","work",next,3)})).balance,8000);
});
function HOUR(){return 3600000;}
test("invalid saved ledger fails closed and user-authored balances are not edited",()=>{
 const s=advanceEconomy({...base,...input("purchase","shopping")});
 const bad=structuredClone(s);wallet(bad).balance++;
 assert.deepEqual(advanceEconomy({...base,previous:bad}),bad);
 assert.deepEqual(readEconomyHints({...base,previous:bad}).wallets,[]);
});
