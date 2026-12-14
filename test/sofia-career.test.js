import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {cityPlaceIdentity,getCityLocation,validateCityMove} from "../src/city-navigation.js";
import {getCityZoneRoutine} from "../src/city-routines.js";
import {cityResidentAddresses} from "../src/city-resident-addresses.js";
import {enableMaxImba,readPlayerWallet} from "../src/living-world/city-economy.js";
import {financeRoster} from "../src/living-world/finance-player.js";
import {readCitySocial} from "../src/city-social.js";
import {advanceSofiaFoundation,careerHomeStory,careerPhoneOffer,finalizeSofiaCareer,
 prepareSofiaCareerDream,purchaseCareerListing,readSofiaCareer,sofiaCareerProfession,maxAgencyProposal} from "../src/living-world/sofia-career.js";
const day=86400000;
const worldId="fixture-world",storyId="64a0c240-2860-48f4-96df-4fac04683832",later="c18fb569-1079-446f-bd20-d38ceb54900f";
const realMs=Date.parse("2026-12-10T12:00:00Z");
const sofia={id:citySofiaId,name:"София",age:30,profession:"Модель и блогер"};
const roster=[sofia],finance=financeRoster(roster,worldId);
const funded=enableMaxImba({...finance,worldId,realMs,cityMs:realMs,sequence:1});
assert.ok(funded.ok);
const original={living_world_city_economy:funded.state,per_character:{[sofia.id]:{note:"old memory"}},city_clock:{paused:true}};
const dream=(world,id=storyId,turnId="122")=>prepareSofiaCareerDream({world,worldId,storyId:id,turnId,spoken:"София, о чём ты мечтаешь?"});
const propose=(world,spoken="Хочешь, я куплю тебе это агентство?",id=storyId,turnId="123")=>prepareSofiaCareerDream({world,worldId,storyId:id,turnId,spoken});
const quote=(world,id=storyId,turnId="123")=>id===storyId?propose(dream(world).world):dream(world,id,turnId);
const buy=(world,id=storyId,turnId="123",listingId="model-agency",at=realMs+2000)=>purchaseCareerListing({world,worldId,storyId:id,turnId,listingId,roster,realMs:at,cityMs:at});
const finish=(world,id=storyId,at=realMs+4000)=>finalizeSofiaCareer({world,worldId,storyId:id,realMs:at,cityMs:at});
const balance=(world,at=realMs+10000)=>readPlayerWallet({previous:world.living_world_city_economy,...finance,worldId,realMs:at}).balance;
test("Sofia shares a dream, Max proposes, and ownership follows one explicitly paid scene",()=>{
 const scene={title:"Разговор дома — София",scene:"Локация: Кухня. Обычный разговор дома в одной комнате."};
 assert.ok(careerHomeStory(scene,roster,getCityLocation("homekitchen")));
 assert.equal(careerHomeStory(scene,[sofia,{id:"other"}],getCityLocation("homekitchen")),false);
 assert.equal(careerHomeStory(scene,roster,getCityLocation("cafe")),false);
 assert.equal(buy(original).ok,false);
 const shared=dream(original);
 assert.match(shared.line,/мечтаю о своём модельном агентстве/iu);
 assert.doesNotMatch(shared.line,/купишь|поможешь|кредит|\?/iu);
 assert.equal(careerPhoneOffer({world:shared.world,worldId,storyId}),null);
 assert.equal(buy(shared.world).ok,false);
 assert.equal(propose(original),null);
 assert.equal(propose(shared.world,"Да, я верю в тебя"),null);
 assert.equal(propose(shared.world,"Я не куплю тебе агентство"),null);
 assert.equal(propose(shared.world,"Может, кто-нибудь купит тебе агентство?"),null);
 const offer=propose(shared.world);
 assert.match(offer.line,/мне очень приятно/iu);
 assert.equal(careerPhoneOffer({world:offer.world,worldId,storyId}).price,18_000_000);
 assert.ok(!careerPhoneOffer({world:offer.world,worldId:"different",storyId}));
 assert.equal(balance(offer.world),balance(original));
 assert.equal(buy(offer.world,storyId,"124").ok,false);
 assert.equal(buy(offer.world,later).ok,false);
 const paid=buy(offer.world);
 assert.ok(paid.ok);
 assert.equal(balance(paid.world),balance(original)-18_000_000);
 assert.equal(paid.world.city_clock,original.city_clock);
 assert.equal(paid.world.per_character,original.per_character);
 assert.equal(readSofiaCareer(paid.world,worldId).agency,undefined);
 assert.ok(careerPhoneOffer({world:paid.world,worldId,storyId}).paid);
 assert.equal(buy(paid.world).world,paid.world);
 assert.equal(finish(paid.world,later),paid.world);
 const closed=finish(paid.world);
 assert.equal(readSofiaCareer(closed,worldId).agency.ownerId,citySofiaId);
 assert.equal(balance(closed),balance(paid.world));
 assert.equal(finish(closed),closed);
 assert.equal(buy(closed).ok,false);
 assert.equal(dream(closed),null,"no fund launch in the agency scene");
});
test("fund is a second paid scene and recurring background grants spend only its own budget",()=>{
 const agency=finish(buy(quote(original).world).world);
 const fundOffer=quote(agency,later,"234");
 const paid=buy(fundOffer.world,later,"234","sofia-foundation",realMs+5000);
 assert.ok(paid.ok);
 assert.equal(readSofiaCareer(paid.world,worldId).foundation,undefined);
 const closed=finish(paid.world,later,realMs+6000);
 const start=readSofiaCareer(closed,worldId).foundation;
 assert.equal(start.budget,5_000_000);
 assert.equal(advanceSofiaFoundation({world:closed,worldId,cityMs:start.nextAt-1}),closed);
 const first=advanceSofiaFoundation({world:closed,worldId,cityMs:start.nextAt});
 assert.equal(readSofiaCareer(first,worldId).foundation.grants.length,1);
 assert.equal(advanceSofiaFoundation({world:first,worldId,cityMs:start.nextAt}),first);
 const end=advanceSofiaFoundation({world:first,worldId,cityMs:start.nextAt+90*day});
 assert.equal(readSofiaCareer(end,worldId).foundation.budget,0);
 assert.equal(readSofiaCareer(end,worldId).foundation.grants.length,10);
 assert.equal(balance(end),balance(original)-23_000_000);
 const posts=readCitySocial({world:first,worldId,roster,realMs,cityMs:start.nextAt,news:true}).posts;
 assert.ok(posts.some(x=>x.title.includes("Кружки после школы")));
 assert.ok(posts.some(x=>x.title.includes("возглавила")));
 assert.ok(!readCitySocial({world:paid.world,worldId,roster,realMs,cityMs:start.nextAt,news:true}).posts.some(x=>x.title.includes("открыла фонд")));
});
test("the agency can be visited and becomes Sofia’s actual work location only when handed over",()=>{
 assert.ok(validateCityMove("office","modelagency",new Date(realMs)));
 assert.ok(validateCityMove("modelagency","modelagencystudio",new Date(realMs)));
 assert.equal(cityPlaceIdentity("modelagencystudio").buildingId,"modelagency");
 const at=new Date("2026-12-11T14:00:00Z");
 assert.notEqual(getCityZoneRoutine(sofia,at)?.locationId,"modelagencystudio");
 const world=finish(buy(quote(original).world).world);
 const owner=sofiaCareerProfession(readSofiaCareer(world,worldId),sofia);
 assert.equal(getCityZoneRoutine(owner,at)?.locationId,"modelagencystudio");
 assert.equal(cityResidentAddresses(worldId,owner).work.locationId,"modelagencystudio");
});


test("several ordinary phrasings are recognized, but discussion is not an offer",()=>{
 for(const yes of ["Я куплю тебе агентство.","Давай я тебе его куплю.","Я могу купить тебе агентство.",
   "А хочешь, я куплю его для тебя?","Купить тебе агентство?","Давай купим тебе агентство","Ну давай, я куплю тебе «Линию»"])
   assert.equal(maxAgencyProposal(yes),true,yes);
 for(const no of ["Не куплю тебе агентство.","Хочешь, она купит тебе агентство?","Если куплю тебе агентство...",
   "Ты купишь его сама?","Я сказал: «Куплю тебе агентство».","Хочешь, я не куплю тебе агентство?"])
   assert.equal(maxAgencyProposal(no),false,no);
});
test("an earlier quote opened by Sofia never becomes a new authorization",()=>{
 const old={...original,city_sofia_career:{version:1,worldId,offer:{storyId,turnId:"123",listingId:"model-agency"}}};
 assert.equal(careerPhoneOffer({world:old,worldId,storyId}),null);
 assert.equal(buy(old).ok,false);
 assert.ok(propose(dream(old).world));
});
