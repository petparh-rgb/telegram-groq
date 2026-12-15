import test from "node:test";
import assert from "node:assert/strict";
import {cityBankRecoveryCapital,cityBankRecoveryDay as day,cityBankAbsenceFee,readBankRecovery} from "../src/living-world/bank-recovery.js";
import {readCityBusinesses,businessSettlementDue} from "../src/living-world/city-business-ownership.js";
const worldId="absence-test",playerId="max",purchase="1".repeat(32),start=Date.UTC(2027,0,1);
const loss={kind:"migration_reschedule_fee",tripId:"3".repeat(32),saleReceiptId:purchase,amount:cityBankAbsenceFee,at:start+day};
const bank={since:start,through:start/day,gross:0,costs:0,paid:0,balance:0,lastProfit:0,receiptId:purchase};
const make=(item=loss)=>({living_world_finance_player_id:playerId,city_owned_businesses:{worldId,ownerId:playerId,sequence:0,entries:{bank}},
 city_municipal_bank:{worldId,version:1,sale:{at:start,receiptId:purchase,buyerId:playerId},recovery:{at:start,amount:cityBankRecoveryCapital,
 receiptId:"2".repeat(32),saleReceiptId:purchase},absenceLoss:item}});
const view=(world,cityMs)=>readBankRecovery({world,worldId,cityMs});
test("manager absence fee draws only on bank reserves and delays income",()=>{
 const world=make();
 assert.equal(view(world,start).absenceLoss,undefined);
 const before=view(world,start+7*day);
 assert.equal(before.status,"recovering");
 assert.equal(before.readyAt,start+8*day);
 assert.equal(before.invested,25_000_000);
 assert.equal(before.recoveryReserve,24_350_000);
 assert.equal(before.absenceLoss,650_000);
 assert.equal(view(world,start+8*day).status,"operational");
 assert.equal(businessSettlementDue({world,worldId,cityMs:start+9*day}),false);
 const card=readCityBusinesses({world,worldId,playerId,cityMs:start+7*day}).find(e=>e.id==="bank");
 assert.equal(card.dailyProfit,0);
 assert.match(card.details,/Внеплановый расход банка/);
 assert.equal(world.living_world_city_economy,undefined);
 assert.equal(world.city_owned_businesses.entries.bank.balance,0);
});
test("invalid or late expenses do not retroactively close an operational bank",()=>{
 for(const item of [{...loss,saleReceiptId:"0".repeat(32)},{...loss,amount:999999},{...loss,at:start+7*day}]){
  const q=view(make(item),start+8*day);
  assert.equal(q.absenceLoss,undefined);
  assert.equal(q.readyAt,start+7*day);
  assert.equal(q.status,"operational");
 }
});
