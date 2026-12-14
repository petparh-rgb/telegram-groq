import test from "node:test";
import assert from "node:assert/strict";
import {createCityClock} from "../src/city-clock.js";
import {applyGranovBusinessOffer,readGranovBusinessOffer} from "../src/living-world/granov-patron.js";
import {readMunicipalBankNews,formatMunicipalBankContext,initializeMunicipalBank} from "../src/living-world/municipal-bank-sale.js";
import {applyCommercePhoneAction,readCommercePhone} from "../src/living-world/commerce-phone.js";
import {readCitySocial} from "../src/city-social.js";

const H=3600000,D=24*H,at=21000*D,worldId="granov-patron-test";
const mayor={id:"e45b1892-d41c-4fdd-a206-220d289ea1ab",name:"Андрей Ветров",age:50,citySchedule:{profile_key:"city-mayor"}};
const granov={id:"0ca79fba-9f4f-4b1f-b8c3-7ac530d9771d",name:"Виктор Гранов",age:48};
const max={id:"max",name:"Макс",age:34};
const characters=[mayor,granov,max],roster=characters;
const initial=initializeMunicipalBank({world:{city_clock:createCityClock(at,at)},worldId,roster,cityMs:at});
const world={...initial,city_municipal_bank:{...initial.city_municipal_bank,rolloutAt:at}};
const eligible=at+D+4*H,office="businesscenteroffice";
const opts=(world,cityMs)=>({world,worldId,cityMs,realMs:cityMs,characters,roster});
const act=(world,cityMs,kind,confirmedLocationId=office,revision=world.living_world_phone_revision??0)=>applyCommercePhoneAction({
 ...opts(world,cityMs),confirmedLocationId,request:{action:"granov_bank_offer",payload:{kind},revision}
});
const visit=(w=world,t=eligible)=>act(w,t,"meet").world;
const news=(w,t)=>readMunicipalBankNews(opts(w,t));
test("only an authenticated in-office action records the actual visit; no purchase, debt or spending",()=>{
 assert.equal(readGranovBusinessOffer(opts(world,eligible-1)),null);
 const view=readCommercePhone({...opts(world,eligible),confirmedLocationId:office});
 assert.equal(view.bankInvitation.stage,"invited");
 assert.doesNotMatch(JSON.stringify(view.bankInvitation),/мафи|ставленник|fictional-mafia/u);
 assert.equal(act(world,eligible,"meet","homehall").reason,"bank_offer_office_only");
 assert.equal(act(world,eligible,"documents").ok,false);
 assert.equal(applyGranovBusinessOffer({...opts(world,eligible),kind:"meet",locationId:"other"}),null);
 const m=act(world,eligible,"meet");
 assert.ok(m.ok);
 assert.equal(act(m.world,eligible+1,"meet").ok,false);
 assert.equal(act(m.world,eligible+1,"decline",office,0).reason,"stale_revision");
 const no=act(m.world,eligible+1,"decline");
 assert.ok(no.ok);
 assert.equal(readGranovBusinessOffer(opts(no.world,eligible+1)).stage,"decline");
 assert.equal(no.world.living_world_city_economy,world.living_world_city_economy);
 assert.equal(no.world.city_owned_businesses,world.city_owned_businesses);
 assert.equal(no.world.city_clock,world.city_clock);
 assert.equal(no.world.city_municipal_bank.sale,null);
});
test("no visit means no story; a rumor requires elapsed city time and a confirmed meeting",()=>{
 const later=at+9*D,m=visit();
 assert.ok(!news(world,later).some(x=>x.key.startsWith("granov-business")));
 assert.ok(!news(m,at+3*D-1).some(x=>x.key.startsWith("granov-business")));
 const rumor=news(m,at+3*D).find(x=>x.key==="granov-business-visit-rumor");
 assert.ok(rumor?.campaignPiece);
 assert.match(rumor.text,/не подтверждает ни договора, ни перевода/u);
 assert.doesNotMatch(formatMunicipalBankContext(opts(m,at+3*D)),/Вадима Ренцова/u);
});
test("Daria can verify the shared firm only if requested papers exist; she cannot reveal the hidden patron",()=>{
 const m=visit(),d=act(m,eligible+1,"documents").world,t=at+6*D;
 assert.ok(!news(m,t).some(x=>x.key==="granov-business-parallel-disclosure"));
 assert.ok(!news(d,t-1).some(x=>x.key==="granov-business-parallel-disclosure"));
 const independent=news(d,t).find(x=>x.key==="granov-business-parallel-disclosure");
 assert.equal(independent.publication,"Городской вестник");
 assert.match(independent.text,/Третий причал/);
 assert.match(independent.text,/не доказывает/u);
 const feed=readCitySocial({...opts(d,t),news:true});
 assert.doesNotMatch(JSON.stringify(feed),/мафи|ставленник|fictional-mafia/u);
 assert.doesNotMatch(formatMunicipalBankContext(opts(d,t)),/мафи|ставленник/u);
 assert.equal(readGranovBusinessOffer({...opts(d,t),worldId:"wrong"}),null);
});

test("the pressure campaign uses public silence but withholds the hidden motive and identities",async()=>{
 const {readGranovPressPressure}=await import("../src/living-world/granov-patron.js");
 const {publishBankPublicResponse}=await import("../src/living-world/bank-story-rollout.js");
 const pressureAt=at+6*D;
 assert.equal(readGranovPressPressure(opts(world,pressureAt-1)),null);
 const pressure=readGranovPressPressure(opts(world,pressureAt));
 assert.ok(pressure.heat>0);
 assert.match(pressure.news[0].text,/состояние.*охрану.*не подтверждают/u);
 assert.equal(pressure.news[0].campaignPiece,true);
 const publicNews=news(world,pressureAt+2*D).filter(x=>x.key.startsWith("granov-press"));
 assert.equal(publicNews.length,2);
 assert.doesNotMatch(JSON.stringify(publicNews),/мафи|ставленник|организатор|глава сети/u);
 assert.doesNotMatch(formatMunicipalBankContext(opts(world,pressureAt)),/частную охрану признаками/u);
 const early=publishBankPublicResponse({...opts(world,pressureAt-1),kind:"pending"});
 assert.equal(readGranovPressPressure(opts(early,pressureAt)),null);
 const later=publishBankPublicResponse({...opts(world,pressureAt+H),kind:"pending"});
 assert.equal(readGranovPressPressure(opts(later,pressureAt+3*D)).heat,0);
 assert.ok(news(later,pressureAt+3*D).some(x=>x.key==="granov-press-private-influence"));
});
