import test from "node:test";
import assert from "node:assert/strict";
import {applyCommercePhoneAction as action,readCommercePhone} from "../src/living-world/commerce-phone.js";
import {advancePlayerGifts} from "../src/living-world/car-gift-flow.js";
import {advanceCityVacations,formatOwnVacationContext,residentIsVacationing,vacationDueForResident,hasVacationWork} from "../src/living-world/vacation-flow.js";
import {CITY_COAST_VOUCHER,CITY_VACATION_DAY} from "../src/living-world/vacation-config.js";
import {createCityClock,skipCityClock,setCityClockPaused,cityTimeAt} from "../src/city-clock.js";
import {buildCityMeeting,localPrivateMeetingPresence} from "../src/city-meetings.js";
import {readConfirmedPrivatePosition} from "../src/city-private-position.js";
import {sharedHomePresence} from "../src/shared-home-presence.js";
import {projectWorldLocation} from "../src/city-world-location.js";
import {advanceLivePublicMovement} from "../src/living-world/live-executor.js";
import {projectSofiaCityStatus} from "../src/sofia-city-status.js";
import {changeCityPlayerInvitation} from "../src/city-player-invitations.js";

const day=CITY_VACATION_DAY,min=60000,t=Date.parse("2026-12-10T12:00:00Z");
const worldId="vacation-fixture";
const sofia={id:"a68131a1-65b5-4fcc-a948-6ac7bc136c70",name:"София",age:28};
const artem={id:"0129819b-5b1b-4509-bca6-8b4fc08f99ca",name:"Артём",age:31};
const characters=[sofia,artem];
const pos=(id,t)=>({private_zone_id:id,private_zone_at:new Date(t).toISOString()});
const initial=()=>({per_character:{[sofia.id]:pos("homekitchen",t),[artem.id]:{public_location_id:"center",public_location_at:new Date(t).toISOString()}}});
function args(world,realMs,cityMs=realMs){return {world,worldId,characters,realMs,cityMs,confirmedLocationId:"mallshops"};}
function send(world,m,kind,payload,c){return action({...args(world,m,c),request:{action:kind,payload,revision:world.living_world_phone_revision??0}});}
function offerTo(who=sofia.id,world=initial()){
 const buy=send(world,t,"buy",{storeId:"mallshops",lines:[{sku:CITY_COAST_VOUCHER,quantity:1}]});
 assert.equal(buy.ok,true);
 const it=buy.world.living_world_city_inventory.items[0];
 const offer=send(buy.world,t+1,"item",{kind:"offer_gift",itemId:it.id,recipientId:who});
 assert.equal(offer.ok,true);
 return offer.world;
}
function step(world,realMs,cityMs=realMs,extra={}){return advanceCityVacations({...args(world,realMs,cityMs),...extra});}
function own(world,actorId,realMs,cityMs=realMs){return formatOwnVacationContext({...args(world,realMs,cityMs),actorId});}
const progress=w=>w.living_world_vacations?.records;
const status=(w,realMs,cityMs=realMs)=>readCommercePhone(args(w,realMs,cityMs)).vacations;
const simulate=(w,m,c=m)=>advanceLivePublicMovement({world:w,roster:characters,worldId,realMs:m,cityMs:c,lastSimulatedAt:new Date(t).toISOString(),expandedZones:true,privateEgress:true});

test("voucher purchases use city money, max cannot redeem or accept for a resident, acceptance does not start directly",()=>{
 const world=initial();
 const multiple=send(world,t,"buy",{storeId:"mallshops",lines:[{sku:CITY_COAST_VOUCHER,quantity:2}]});
 assert.equal(multiple.ok,false);
 const pending=offerTo();
 assert.equal(readCommercePhone(args(pending,t+1)).wallet.balance,1500);
 assert.equal(advancePlayerGifts(args(pending,t+2*min)),pending);
 const item=pending.living_world_city_inventory.items[0];
 assert.equal(send(pending,t+2*min,"item",{kind:"consume",itemId:item.id,quantity:1}).reason,"voucher_for_gift_only");
 assert.equal(step(pending,t+2*min,t+2*min,{occupiedIds:[sofia.id]}),pending);
 assert.equal(step(pending,t+2*min,t+2*min,{blocked:true}),pending);
 const waiting=step(pending,t+2*min);
 assert.equal(waiting.living_world_city_inventory.items[0].ownerId,sofia.id);
 assert.equal(progress(waiting)[0].status,"accepted");
 assert.deepEqual(status(waiting,t+2*min),[{giftId:progress(waiting)[0].id,characterId:sofia.id,status:"accepted"}]);
 assert.equal(residentIsVacationing(waiting,sofia.id),false);
 assert.equal(step(waiting,t+2*min),waiting);
 assert.equal(own(waiting,sofia.id,t+2*min),"");
});
test("confirmed absence blocks the actual map, routine, meetings and position; exact home return only after 24 city hours",()=>{
 let w=step(offerTo(),t+2*min);
 const depart=t+3*min;
 w=step(w,depart);
 const id=progress(w)[0].id,due=depart+day;
 assert.equal(residentIsVacationing(w,sofia.id),true);
 assert.equal(vacationDueForResident(w,worldId,sofia.id,depart,depart),due);
 assert.deepEqual(status(w,depart),[{giftId:id,characterId:sofia.id,status:"away",dueCityAt:due}]);
 assert.equal(w.living_world_city_inventory.items[0].usage.consumed,1);
 assert.equal(sharedHomePresence({world_state:w},sofia,new Date(depart)),null);
 assert.equal(projectWorldLocation({world_state:w},sofia.id,new Date(depart)),null);
 assert.equal(readConfirmedPrivatePosition(w.per_character[sofia.id],new Date(depart)),null);
 const projected=projectSofiaCityStatus({row:{world_state:w},roster:characters,currentId:"homekitchen",cityNow:new Date(depart),now:new Date(depart)});
 assert.equal(projected.status,"away");
 assert.equal(projected.dueCityAt,due);
 assert.equal(simulate(w,depart+4*min).world.living_world_execution?.journeys[sofia.id],undefined);
 const invite=changeCityPlayerInvitation({action:{action:"invite",characterId:sofia.id,locationId:"cafe"},world:w,roster:characters,cityMs:depart});
 assert.equal(invite.ok,false);
 assert.equal(own(w,sofia.id,depart),"");
 assert.equal(step(w,due-1),w);
 assert.equal(step(w,due,due,{blocked:true}),w);
 w=step(w,due);
 assert.equal(residentIsVacationing(w,sofia.id),false);
 assert.equal(progress(w)[0].returnedCityAt,due);
 assert.equal(readConfirmedPrivatePosition(w.per_character[sofia.id],new Date(due)).locationId,"homeliving");
 assert.equal(simulate(w,due+1).world.living_world_execution?.journeys[sofia.id],undefined);
 const presence=localPrivateMeetingPresence({character:sofia,person:w.per_character[sofia.id],locationId:"homeliving",now:new Date(due)});
 assert.equal(presence?.presenceSource,"local_confirmed");
 assert.ok(buildCityMeeting({character:sofia,locationId:"homeliving",expectedLocationId:"homeliving",now:new Date(due),confirmedSharedHome:true,presence}));
 const memory=own(w,sofia.id,due);
 assert.match(memory,/Побережье/);
 assert.match(memory,/не разговор с Максом/);
 assert.equal(own(w,artem.id,due),"");
 assert.equal(formatOwnVacationContext({...args(w,due),worldId:"wrong-world",actorId:sofia.id}),"");
 assert.equal(step(w,due+30*min),w);
 assert.equal(hasVacationWork(w),false);
 assert.equal(w.living_world_city_inventory.gifts.length,1);
 assert.ok(!Object.hasOwn(w,"messages"));
});
test("processing waits through pause and unacknowledged skips; skips count only after city checkpoint",()=>{
 let w=step(offerTo(),t+2*min);
 const clock=createCityClock(t,t+2*min);
 w={...w,city_clock:clock};
 const start=t+3*min;
 w=step(w,start,cityTimeAt(clock,start).getTime());
 const due=progress(w)[0].dueCityAt;
 const paused=setCityClockPaused(clock,start+10,true);
 const frozen={...w,city_clock:paused};
 assert.equal(step(frozen,start+2*day,cityTimeAt(paused,start+2*day).getTime()),frozen);
 const hour1=skipCityClock(clock,start+min,12,0);
 const shifted=skipCityClock(hour1,start+2*min,12,1);
 const pending={...w,city_clock:shifted};
 const now=start+2*min,city=cityTimeAt(shifted,now).getTime();
 assert.ok(city>=due);
 assert.equal(step(pending,now,city),pending);
 assert.equal(status(pending,now,city)[0].status,"away");
 const processed=step({...pending,city_clock_processed_revision:2},now,city);
 assert.equal(progress(processed)[0].status,"returned");
});
test("another resident returns to their own confirmed public origin, not Max's home",()=>{
 let w=step(offerTo(artem.id),t+2*min);
 w=step(w,t+3*min);
 assert.equal(progress(w)[0].returnId,"center");
 w=step(w,t+3*min+day);
 assert.equal(w.per_character[artem.id].public_location_id,"center");
 assert.equal(w.per_character[artem.id].private_zone_id,null);
 assert.match(own(w,artem.id,t+3*min+day),/Побережье/);
 assert.equal(own(w,sofia.id,t+3*min+day),"");
});
