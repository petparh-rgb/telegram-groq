import test from "node:test";
import assert from "node:assert/strict";
import {advanceMaxCapitalization,maxCapitalizationDue,readEconomyAccounts,readPlayerWallet,
 applyPlayerTransfer} from "../src/living-world/city-economy.js";
import {capitalizationAnniversary,MAX_MONTHLY_RETURN} from "../src/living-world/max-capitalization.js";
import {cityMiniScript} from "../src/city-mini-page.js";

const worldId="city-fixture",playerId="max-fixture",residentId="sofia-fixture";
const start=Date.UTC(2027,0,31,17),real=1800000000000;
const config={version:1,worldId,playerId,annualBps:15000,startCityMs:start};
const characters=[{id:playerId,name:"Макс",age:34},{id:residentId,name:"София",age:27}];
const account=(actorId,balance)=>({actorId,balance,earned:balance-5000,spent:0,lastIncomeDay:null,lastRealAt:null,journal:[]});
function fixture(balance=10_000_000_000){
 // A valid wallet with a rolled-over historical journal is represented by
 // one latest transaction and a seeded cumulative balance.
 const a=account(playerId,balance);
 const month0=applyPlayerTransfer({previous:{version:1,worldId,accounts:[account(playerId,5000),account(residentId,5000)]},
  worldId,characters,playerId,recipientId:residentId,amount:1,cityMs:start,realMs:real,sequence:1});
 assert.ok(month0.ok);
 const max=month0.state.accounts.find(a=>a.actorId===playerId);
 max.earned=a.earned+1;
 max.balance=balance;
 max.journal[0].balanceAfter=balance;
 return {living_world_finance_player_id:playerId,living_world_max_capitalization:{...config},
   living_world_city_economy:month0.state};
}
const tick=(world,cityMs,realMs=real+1000,who=playerId)=>advanceMaxCapitalization({world,worldId,playerId:who,cityMs,realMs});
const wallet=(world,realMs=real+1000)=>readPlayerWallet({previous:world.living_world_city_economy,characters,worldId,playerId,realMs});

test("calendar anniversaries recover the original day after February, including leap years",()=>{
 assert.equal(capitalizationAnniversary(start,1),Date.UTC(2027,1,28,17));
 assert.equal(capitalizationAnniversary(start,2),Date.UTC(2027,2,31,17));
 assert.equal(capitalizationAnniversary(Date.UTC(2028,0,31),1),Date.UTC(2028,1,29));
});
test("no immediate or backdated interest; month accrues once at the configured date",()=>{
 const world=fixture(),due=capitalizationAnniversary(start,1);
 assert.equal(tick(world,start),world);
 assert.equal(tick(world,due-1),world);
 assert.equal(maxCapitalizationDue({world,worldId,cityMs:due}),true);
 const next=tick(world,due),interest=Math.round(10_000_000_000*MAX_MONTHLY_RETURN);
 assert.equal(wallet(next).balance,10_000_000_000+interest);
 assert.equal(wallet(next).journal.at(-1).cityAt,due);
 assert.equal(wallet(next).journal.at(-1).kind,"interest");
 assert.equal(tick(next,due,real+2000),next);
 assert.equal(tick(next,start,real+2000),next);
 assert.equal(next.living_world_city_economy.accounts.find(a=>a.actorId===residentId).balance,5001);
 assert.match(cityMiniScript,/interest:"Проценты на остаток"/u);
});
test("twelve missed payments compound to a 150% return and remain valid ledger entries",()=>{
 const world=fixture(), year=tick(world,capitalizationAnniversary(start,12));
 const w=wallet(year);
 assert.ok(Math.abs(w.balance-25_000_000_000)<=10,w.balance);
 assert.deepEqual(w.journal.filter(t=>t.kind==="interest").map(t=>t.month),Array.from({length:12},(_,i)=>i+1));
 assert.equal(new Set(w.journal.map(t=>t.realAt)).size,w.journal.length);
 const bad=structuredClone(year.living_world_city_economy);
 bad.accounts.find(a=>a.actorId===playerId).journal.at(-1).month=11;
 assert.equal(readEconomyAccounts(bad,worldId,real+1000),null);
});
test("skip during scene pause; wrong owner and unconfigured worlds cannot accrue",()=>{
 const world=fixture(),city=capitalizationAnniversary(start,1);
 for(const copy of [{...world,city_clock:{paused:true}},{...world,city_clock:{manualPause:true}},
   {...world,living_world_max_capitalization:undefined},{...world,living_world_finance_player_id:residentId}]){
  assert.equal(tick(copy,city),copy);
 }
 assert.equal(tick(world,city,real+1000,residentId),world);
});
test("ceiling retained, previous purchases/transfers remain usable after accrual",()=>{
 const world=fixture(999_999_999_000), city=capitalizationAnniversary(start,3);
 const capped=tick(world,city);
 assert.equal(wallet(capped).balance,1_000_000_000_000);
 assert.equal(wallet(capped).journal.filter(t=>t.kind==="interest").length,1);
 assert.equal(tick(capped,city,real+2000),capped);
 const transfer=applyPlayerTransfer({previous:capped.living_world_city_economy,worldId,characters,playerId,recipientId:residentId,amount:15,
    cityMs:city,realMs:real+2000,sequence:2});
 assert.ok(transfer.ok);
 assert.ok(readEconomyAccounts(transfer.state,worldId,real+2000));
});

test("owner ceiling top-up coexists with the existing journal and applies exactly once",async()=>{
 const {createHash}=await import("node:crypto");
 const world=fixture(), ledger=world.living_world_city_economy;
 const a=ledger.accounts.find(x=>x.actorId===playerId);
 const old=structuredClone(a.journal[0]);
 const eventKey="worldlife:"+worldId+":max-owner-ceiling:"+playerId;
 const id=createHash("sha256").update(JSON.stringify([worldId,playerId,eventKey])).digest("hex").slice(0,32);
 const target=1_000_000_000_000, delta=target-a.balance;
 a.ownerCeilingGrant=delta;a.balance=target;a.lastRealAt=real+100;
 a.journal.push({id,eventKey,kind:"capital",category:"owner_ceiling",amount:delta,balanceAfter:target,realAt:real+100,cityAt:start});
 const checked=wallet(world);
 assert.equal(checked.balance,target);
 assert.deepEqual(checked.journal[0],old);
 const capped=tick(world,capitalizationAnniversary(start,1));
 assert.equal(wallet(capped).balance,target);
 const duplicated=structuredClone(ledger);
 const duplicate=duplicated.accounts.find(x=>x.actorId===playerId);
 duplicate.journal.push({...duplicate.journal.at(-1),realAt:real+200});
 duplicate.lastRealAt=real+200;
 assert.equal(readEconomyAccounts(duplicated,worldId,real+1000),null);
});
