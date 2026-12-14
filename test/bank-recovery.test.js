import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {applyCommercePhoneAction,readCommercePhone} from "../src/living-world/commerce-phone.js";
import {initializeMunicipalBank,readMunicipalBankBudget,readMunicipalBankNews} from "../src/living-world/municipal-bank-sale.js";
import {cityBankRecoveryCapital,readBankRecovery} from "../src/living-world/bank-recovery.js";
import {advancePlayerBusinessIncome,readEconomyAccounts} from "../src/living-world/city-economy.js";
import {readCitySocial} from "../src/city-social.js";

const DAY=86400000,at=20000*DAY,worldId="bank-recovery-test",playerId="max";
const characters=[{id:playerId,name:"Макс",age:33}];
const eventKey="worldlife:"+worldId+":max-owner-wealth:"+playerId,capital=9_999_995_000;
const receipt={id:createHash("sha256").update(JSON.stringify([worldId,playerId,eventKey])).digest("hex").slice(0,32),
 eventKey,kind:"capital",category:"owner_wealth",amount:capital,balanceAfter:10_000_000_000,cityAt:at,realAt:at};
const wallet={actorId:playerId,balance:receipt.balanceAfter,earned:0,spent:0,ownerWealthGrant:capital,
 lastIncomeDay:null,lastRealAt:at,journal:[receipt]};
const original=initializeMunicipalBank({world:{living_world_finance_player_id:playerId,
 living_world_city_economy:{version:1,worldId,accounts:[wallet]}},worldId,roster:characters,cityMs:at});
const action=(world,name,payload,offset,location="homehall",revision=world.living_world_phone_revision??0)=>
 applyCommercePhoneAction({world,worldId,characters,cityMs:at+offset,realMs:at+offset,
  confirmedLocationId:location,request:{action:name,payload,revision}});
const buy=()=>action(original,"buy_business",{listingId:"bank",price:95_000_000},10);
const budget=(world,cityMs)=>readMunicipalBankBudget({world,worldId,cityMs});
const state=(world,cityMs)=>readBankRecovery({world,worldId,cityMs});
const news=(world,cityMs)=>readMunicipalBankNews({world,worldId,cityMs});
const operate=(world,elapsed)=>advancePlayerBusinessIncome({world,worldId,playerId,characters,cityMs:at+elapsed,realMs:at+elapsed});
const earned=(world,elapsed)=>readEconomyAccounts(world.living_world_city_economy,worldId,at+elapsed).find(a=>a.actorId===playerId).earned;

test("the historical bailout explains the deficit; only the acquisition price credits the city",()=>{
 const start=budget(original,at),purchase=buy();
 assert.equal(start.cashBeforeBailout,48_000_000);
 assert.equal(start.bailout,30_000_000);
 assert.equal(start.available,18_000_000);
 assert.equal(start.shortfall,27_000_000);
 assert.equal(purchase.ok,true);
 assert.equal(budget(purchase.world,at+10).available,113_000_000);
 assert.equal(state(purchase.world,at+10).status,"needs_capital");
 assert.equal(earned(operate(purchase.world,10*DAY),10*DAY),0);
 assert.equal(action(purchase.world,"bank_investment",{amount:cityBankRecoveryCapital,
  saleReceiptId:state(purchase.world,at+10).saleReceiptId},11,"bank").reason,"business_home_only");
});
test("recapitalization is a separate authorized debit and no ordinary profit is paid before recovery",()=>{
 const owned=buy().world,q=state(owned,at+10);
 const request={amount:cityBankRecoveryCapital,saleReceiptId:q.saleReceiptId};
 assert.equal(action(owned,"bank_investment",{...request,amount:1},11).reason,"invalid_request");
 assert.equal(action(owned,"bank_investment",{...request,saleReceiptId:"0".repeat(32)},11).reason,"price_or_availability_changed");
 const paid=action(owned,"bank_investment",request,11);
 assert.equal(paid.ok,true);
 assert.equal(budget(paid.world,at+11).available,113_000_000);
 assert.equal(state(paid.world,at+11).status,"recovering");
 assert.equal(state(paid.world,at+7*DAY+11).status,"operational");
 const view=readCommercePhone({world:paid.world,worldId,characters,cityMs:at+11,realMs:at+11,confirmedLocationId:"homehall"});
 assert.equal(view.wallet.balance,9_880_000_000);
 assert.equal(view.wallet.journal.at(-1).kind,"bank_investment");
 assert.equal(action(paid.world,"bank_investment",request,12,"homehall",1).reason,"stale_revision");
 assert.equal(action(paid.world,"bank_investment",request,12).reason,"business_unavailable");
 assert.equal(earned(operate(paid.world,7*DAY),7*DAY),0);
 const profitable=operate(paid.world,9*DAY);
 assert.ok(earned(profitable,9*DAY)>0&&earned(profitable,9*DAY)<110_000);
 assert.equal(operate(profitable,9*DAY),profitable);
 assert.ok(news(paid.world,at+11).some(x=>x.key==="municipal-bank-recapitalized"));
 assert.ok(!news(paid.world,at+11).some(x=>x.key==="municipal-bank-restored"));
 assert.ok(news(profitable,at+9*DAY).some(x=>x.key==="municipal-bank-restored"));
});
test("editorial name is formal; only the fictional campaign asserts the unproven conspiracy",()=>{
 const owned=buy().world,atNews=at+5*DAY;
 const all=news(owned,atNews);
 assert.match(all.find(x=>x.key==="municipal-bank-opposition").text,/вознаграждение не доказаны/u);
 assert.equal(all.find(x=>x.key==="municipal-granov-paid-press").campaignPiece,true);
 const publicNews=readCitySocial({world:owned,worldId,roster:characters,realMs:atNews,cityMs:atNews,news:true});
 assert.ok(publicNews.posts.some(p=>p.title==="Максим купил городской банк"));
 assert.ok(!publicNews.posts.some(p=>/(?<!\p{L})Макс(?!\p{L})/u.test(p.title)));
});
