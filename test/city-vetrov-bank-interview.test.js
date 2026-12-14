import test from "node:test";
import assert from "node:assert/strict";
import {advanceCityInterviews,readCityInterviewNews} from "../src/living-world/city-interviews.js";
import {initializeMunicipalBank} from "../src/living-world/municipal-bank-sale.js";
import {advancePublicInvitations} from "../src/living-world/public-invitations-bridge.js";
const H=3600000,MIN=60000,base=Date.parse("2026-12-10T09:00Z");
const worldId="vetrov-interview";
const mayor={id:"e45b1892-d41c-4fdd-a206-220d289ea1ab",name:"Андрей Ветров",age:54,citySchedule:{profile_key:"city-mayor"}};
const journalist={id:"99b2b099-9d7a-4bf1-84ad-6ae826d25461",name:"Дарья Лебедева",age:34,citySchedule:{profile_key:"city-journalist"}};
const granov={id:"0ca79fba-9f4f-4b1f-b8c3-7ac530d9771d",name:"Виктор Гранов",age:48,citySchedule:{profile_key:"city-independent-challenger"}};
const max={id:"max",name:"Макс",age:35},roster=[mayor,journalist,granov,max];
const initial=initializeMunicipalBank({world:{},worldId,cityMs:base,roster});
const run=(world,t,allowProposals=true,characters=roster)=>advanceCityInterviews({world,worldId,characters,realMs:t,cityMs:t,allowProposals});
const news=(world,t,people=roster)=>readCityInterviewNews({world,worldId,roster:people,cityMs:t});
test("Daria interviews only Vetrov on the bank sale; no press story before a completed confirmed meeting",()=>{
 const announced=run(initial,base+6*H);
 const [entry]=announced.living_world_city_interviews.items;
 assert.equal(entry.topic,"vetrov_bank_sale");
 assert.equal(entry.hostId,journalist.id);
 assert.equal(entry.guestId,mayor.id);
 const [invite]=announced.living_world_public_invitations.items;
 assert.deepEqual([...invite.plan.participant_ids].sort(),[journalist.id,mayor.id].sort());
 const start=Date.parse(invite.plan.starts_at),at=start-2*H;
 assert.deepEqual(news(announced,start),[]);
 const accepted=advancePublicInvitations({ledger:announced.living_world_public_invitations,plans:announced.public_group_plans,characters:roster,now:new Date(at),
   proposals:[],responses:[{invitation_id:entry.planId,actor_id:mayor.id,decision:"accept"}]});
 assert.ok(accepted.valid);
 let w={...announced,living_world_public_invitations:accepted.ledger,public_group_plans:accepted.plans};
 assert.equal(run(w,start,false).living_world_city_interviews.items[0].status,"invited");
 const ids=[mayor.id,journalist.id],observed=new Date(start).toISOString();
 w={...w,per_character:Object.fromEntries(ids.map(id=>[id,{public_location_id:"cafe",public_location_at:observed}])),
   living_world_presence:{version:1,events:[{id:"presence-"+entry.planId,worldId,type:"public_co_presence",cityMs:start,
      recordedAt:observed,locationId:"cafe",participantIds:ids,knownBy:ids}]}};
 for(let i=0;i<4;i++)w=run(w,start+i*MIN,false);
 assert.equal(w.living_world_city_interviews.items[0].status,"completed");
 assert.deepEqual(news(w,start+22*MIN),[]);
 const publication=news(w,start+23*MIN);
 assert.equal(publication.length,1);
 assert.match(publication[0].text,/сорока тысяч клиентов/u);
 assert.match(publication[0].text,/давно дружите с Максимом/u);
 assert.doesNotMatch(publication[0].text,/Макс:|Гранов:/u);
 assert.equal(news(w,start+24*MIN,[{...mayor,citySchedule:{profile_key:"city-former-mayor"}},journalist,{...granov,citySchedule:{profile_key:"city-mayor"}},max]).length,1);
});
test("no bank interview is created without a confirmed bank announcement, or with a replacement mayor",()=>{
 assert.ok(!(run({},base+6*H).living_world_city_interviews?.items??[]).some(e=>e.topic==="vetrov_bank_sale"));
 const people=[{...mayor,citySchedule:{profile_key:"city-former-mayor"}},journalist,{...granov,citySchedule:{profile_key:"city-mayor"}},max];
 assert.ok(!(run(initial,base+6*H,true,people).living_world_city_interviews?.items??[]).some(e=>e.topic==="vetrov_bank_sale"));
});
