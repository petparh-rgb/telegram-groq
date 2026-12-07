import test from "node:test";
import assert from "node:assert/strict";
import {enableMaxImba,readPlayerWallet} from "../src/living-world/city-economy.js";
import {advanceFamilyRequests} from "../src/living-world/family-requests.js";
import {configureFamilyBank,advanceFamilyBank,readFamilyBank} from "../src/living-world/family-bank.js";
import {advanceFinancialMemory,readFinancialPsychology,financialProfile,promiseFamilyPayment} from "../src/living-world/financial-psychology.js";
import {readOwnerCommerce} from "../src/living-world/city-inventory.js";
const H=3600000,DAY=24*H,t=Date.parse("2026-12-07T12:00:00Z");
const worldId="w",characters=[{id:"p",name:"Макс",age:30},{id:"s",name:"София",age:27,financial_profile:{financial_independence:85}},{id:"a",name:"Алина",age:26}];
const base={worldId,characters,playerId:"p",cityMs:t,realMs:t};
const funded=()=>enableMaxImba({...base,sequence:1}).state;
function request(at=t,n=0){
 const runKey="worldlife:w:story:run",event_description="София захотела заказать одежду "+n;
 return advanceFamilyRequests({...base,cityMs:at,realMs:at,realStart:t,runKey,eventCityAt:ms=>ms,proposals:[{actor_id:"s",store_id:"online_market",lines:[{sku:"clothing",quantity:1}],event_description}],savedRows:[{world_id, event_type:"offscreen",event_key:runKey+":event:"+n,description:event_description,participant_ids:["s"],known_by:["s"],occurred_at:new Date(at).toISOString()}]});
}
const world_id=worldId;
test("family mandate requires Max authorization, caps spending and cannot reset daily counters",()=>{
 const previous=funded(),requests=request();
 const configured=configureFamilyBank({...base,expectedRevision:0,enabled:true,dailyLimit:2000,monthlyAllowance:1000});
 assert.equal(configured.ok,true);
 assert.equal(configureFamilyBank({...base,playerId:"s",expectedRevision:0,enabled:true,dailyLimit:100}).ok,false);
 const args={...base,previous,requests,cityMs:t+H,realMs:t+H};
 assert.equal(advanceFamilyBank(args).changed,false);
 const paid=advanceFamilyBank({...args,mandate:configured.state});
 assert.equal(paid.changed,true);assert.equal(paid.mandate.spentToday,1950);
 assert.equal(paid.requests.items[0].status,"paid");
 assert.equal(readOwnerCommerce({previous:paid.commerce,worldId,actorId:"s",cityMs:t+H,realMs:t+H}).orders.length,1);
 assert.equal(readFamilyBank({...args,actorId:"s",previous:paid.mandate}).remainingToday,50);
 assert.equal(readFamilyBank({...args,actorId:"a",previous:paid.mandate}),null);
 const revised=configureFamilyBank({...base,previous:paid.mandate,cityMs:t+H,realMs:t+H+1,expectedRevision:1,enabled:true,dailyLimit:2500,monthlyAllowance:1000});
 assert.equal(revised.state.spentToday,1950);
});
test("monthly allowance debits authorized payer once, and never backfills missed periods",()=>{
 const mandate=configureFamilyBank({...base,expectedRevision:0,enabled:true,monthlyAllowance:2000}).state;
 const at=t+90*DAY;
 const r=advanceFamilyBank({...base,mandate,previous:funded(),cityMs:at,realMs:at});
 assert.equal(r.changed,true);assert.equal(r.mandate.nextAllowanceAt,at+30*DAY);
 assert.equal(readPlayerWallet({...base,previous:r.state,realMs:at}).balance,100003000);
 assert.equal(advanceFamilyBank({...base,mandate:r.mandate,previous:r.state,cityMs:at,realMs:at+1}).changed,false);
});
test("financial memories come from completed transactions and explicit fulfilled promises; scope is private",()=>{
 const requests=request(),previous=funded();
 const promises=promiseFamilyPayment({...base,requests,requestId:requests.items[0].id}).state;
 const mandate=configureFamilyBank({...base,expectedRevision:0,enabled:true,dailyLimit:2000}).state;
 const args={...base,cityMs:t+H,realMs:t+H};
 const r=advanceFamilyBank({...args,mandate,previous,requests});
 const mem=advanceFinancialMemory({...args,economy:r.state,commerce:r.commerce,requests:r.requests,promises});
 assert.deepEqual(mem.items.map(x=>x.kind).sort(),["paid_request","promise_fulfilled"]);
 assert.deepEqual(advanceFinancialMemory({...args,previous:mem,economy:r.state,commerce:r.commerce,requests:r.requests,promises}),mem);
 const hints=readFinancialPsychology({...args,previous:mem,requests:r.requests,promises});
 assert.equal(hints.s.profile.financial_independence,85);
 assert.equal(hints.s.memories.length,2);assert.equal(hints.a.memories.length,0);
 assert.equal(hints.s.promises[0].status,"fulfilled");
 assert.deepEqual(financialProfile(characters[2],worldId),financialProfile(characters[2],worldId));
 assert.equal(readFinancialPsychology({...args,previous:mem,requests:r.requests,promises,occupiedIds:["s"]}).s,undefined);
});
