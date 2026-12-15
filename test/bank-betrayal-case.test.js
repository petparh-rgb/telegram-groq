import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {applyBankBetrayalCase,bankCaseSofiaSeparation,readBankBetrayalCase,readBankBetrayalNews,formatBankCaseSofiaContext} from "../src/living-world/bank-betrayal-case.js";
import {applyCommercePhoneAction,parseCommercePhoneAction,readCommercePhone} from "../src/living-world/commerce-phone.js";
const cityMs=1801022200000,worldId="bank-case-test";
const playerId="70000000-0000-4000-8000-000000000001";
const lieutId="70000000-0000-4000-8000-000000000002";
const sale="1".repeat(32), recovery="2".repeat(32);
const characters=[{id:playerId,name:"Макс",age:33},{id:citySofiaId,name:"София",age:23},{id:lieutId,name:"Алексей",age:35,citySchedule:{profile_key:"city-contractor"}}];
const original={living_world_phone_revision:0,per_character:{[citySofiaId]:{loc:"home"}},city_sofia_career:{owned:true},clockMarker:{keep:true},
 city_municipal_bank:{version:1,worldId,sale:{buyerId:playerId,receiptId:sale,at:1},recovery:{saleReceiptId:sale,receiptId:recovery,amount:25e6,at:2}},
 city_owned_businesses:{worldId,ownerId:playerId,entries:{bank:{receiptId:sale}}},
 living_world_group_vacation:{worldId,status:"returned",returnedCityAt:cityMs-10}};
const scope=(world=original,confirmedLocationId="waterfront")=>({world,worldId,characters,playerId,cityMs,realMs:Date.now(),confirmedLocationId});
const flow=(steps,world=original)=>steps.reduce((w,s)=>{
 const next=applyBankBetrayalCase(scope(w),s);assert.ok(next,s);return next;
},world);
const open=["start","legend","answer"];
for(const route of ["talk","audit","wait"])for(const bid of ["bundle","split"])test(route+" / "+bid+" respects reveal, rollback and finances",()=>{
 const waiting=flow([...open,route]);assert.equal(readBankBetrayalCase(scope(waiting)).finding,undefined);
 assert.equal(readBankBetrayalNews(scope(waiting)).length,1);
 assert.equal(applyBankBetrayalCase(scope(waiting),bid),null);
 const unmasked=flow(["reveal"],waiting);assert.equal(readBankBetrayalCase(scope(unmasked)).finding,"Алексей");
 assert.equal(bankCaseSofiaSeparation(unmasked,worldId,cityMs),null);
 const done=flow(["separate",bid],unmasked);
 assert.equal(bankCaseSofiaSeparation(done,worldId,cityMs).status,"separated");
 assert.match(formatBankCaseSofiaContext({...scope(done),actorId:citySofiaId}),/расстались/);
 assert.equal(readBankBetrayalNews(scope(done)).length,2);
 assert.strictEqual(done.city_owned_businesses,original.city_owned_businesses);
 assert.strictEqual(done.city_municipal_bank,original.city_municipal_bank);
 assert.deepEqual(flow(["reset"],done),original);
});
test("her support arrives before the choice; romance needs his choice after separation and a real player location",()=>{
 const pending=flow([...open,"audit","reveal","separate","split","invite"]);
 assert.equal(readBankBetrayalCase(scope(pending)).support.age,25);
 assert.equal(applyBankBetrayalCase(scope(pending,"homehall"),"meet"),null);
 assert.equal(applyBankBetrayalCase(scope(pending),"romance"),null);
 const moment=flow(["meet"],pending);
 assert.equal(readBankBetrayalCase(scope(moment)).support.relationship,undefined);
 assert.equal(readBankBetrayalCase(scope(flow(["romance"],moment))).support.relationship,"romance");
 assert.equal(readBankBetrayalCase(scope(flow(["friends"],moment))).support.relationship,"friends");
 assert.equal(formatBankCaseSofiaContext({...scope(moment),actorId:lieutId}),"");
});
test("only authenticated commerce revision may progress; still-away trip cannot start",()=>{
 const action={action:"bank_betrayal_case",revision:0,payload:{kind:"start"}};
 assert.equal(parseCommercePhoneAction({...action,payload:{kind:"start",boss:lieutId}}),null);
 assert.equal(applyCommercePhoneAction({...scope(),request:{...action,revision:1}}).reason,"stale_revision");
 const committed=applyCommercePhoneAction({...scope(),request:action});
 assert.equal(committed.ok,true);assert.equal(committed.revision,1);
 assert.equal(readCommercePhone(scope(committed.world)).bankBetrayalCase.title,"Материалы Дарьи");
 const away={...original,living_world_group_vacation:{worldId,status:"away"}};
 assert.match(readBankBetrayalCase(scope(away)).text,/после возвращения/);
 assert.equal(applyBankBetrayalCase(scope(away),"start"),null);
});
test("Sofia's normal profile and shared-home status restore after reset",async()=>{
 const {projectCityProfile,sanitizeCityProfile}=await import("../src/city-profile.js");
 const {confirmedSharedHome}=await import("../src/shared-home-presence.js");
 const world=flow([...open,"audit","reveal","separate"]);
 const now=new Date(cityMs+100),profile=characters[1];
 world.per_character={[citySofiaId]:{shared_home_at:now.toISOString()}};
 const row={world_id:worldId,world_state:world};
 assert.equal(sanitizeCityProfile(projectCityProfile(profile,{},row,now)).familyStatus,"separated");
 assert.equal(confirmedSharedHome(row,profile,now),false);
 const restored={...row,world_state:flow(["reset"],world)};
 assert.equal(projectCityProfile(profile,{},restored,now).familyStatus,undefined);
 assert.equal(confirmedSharedHome(restored,profile,now),true);
});

test("a paused experiment cannot advance or project a separation, and the handover stays in Sofia’s career memory",async()=>{
 const {formatSofiaCareerMemory}=await import("../src/living-world/sofia-career-memory.js");
 const {readSofiaBankAppointmentNews}=await import("../src/living-world/city-business-staff.js");
 assert.equal(bankCaseSofiaSeparation({},undefined,cityMs),null);
 const previouslyStarted=flow([...open,"audit","reveal","separate"]);
 const handover={...previouslyStarted,city_sofia_bank_handover:{worldId,at:cityMs,originalAppointmentAt:cityMs-60e3,pauseBetrayal:true}};
 assert.match(readBankBetrayalCase(scope(handover)).text,/на паузе/);
 assert.equal(applyBankBetrayalCase(scope(handover),"bundle"),null);
 assert.equal(applyBankBetrayalCase(scope(handover),"start"),null);
 assert.equal(bankCaseSofiaSeparation(handover,worldId,cityMs),null);
 assert.deepEqual(readBankBetrayalNews(scope(handover)),[]);
 assert.match(formatSofiaCareerMemory({...scope(handover),actorId:citySofiaId}),/не наказание и не ссора/);
 assert.equal(readSofiaBankAppointmentNews(scope(handover)).at(-1).title,"София передала управление городским банком");
});
