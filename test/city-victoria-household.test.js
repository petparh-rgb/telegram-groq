import test from "node:test";
import assert from "node:assert/strict";
import {cityVictoriaHouseholdId as id,cityVictoriaHouseholdWorldId as worldId} from "../src/city-victoria-household.js";
import {cityResidentAddresses} from "../src/city-resident-addresses.js";
import {householdRoomObjective,householdRoute} from "../src/living-world/resident-room-route.js";
import {confirmedSharedHome} from "../src/shared-home-presence.js";

test("Victoria shares the existing household in the assigned world only",()=>{
 const victoria={id,name:"Виктория",age:29,profession:"Юрист"};
 const address=cityResidentAddresses(worldId,victoria);
 assert.deepEqual(address.home,cityResidentAddresses(worldId,{id:"max",name:"Макс"}).home);
 assert.equal(cityResidentAddresses("other-world",victoria).home.locationId,"residential");
 assert.equal(cityResidentAddresses(worldId,{...victoria,id:"another-victoria"}).home.locationId,"residential");
 const cityMs=Date.parse("2027-08-08T03:00:00Z");
 assert.deepEqual(householdRoomObjective({...victoria,cityAddresses:address},{},cityMs),{locationId:"homebedroom",activity:"Возвращается в спальню отдыхать",eveningReturn:true});
 assert.deepEqual(householdRoute("homehall","homebedroom",cityMs,{...victoria,cityAddresses:address}),["homehall","home","homebedroom"]);
 assert.deepEqual(householdRoute("homehall","homebedroom",cityMs,{id:"another-victoria",cityAddresses:address}),[]);
 assert.equal(confirmedSharedHome({world_state:{per_character:{[id]:{private_zone_id:"homebedroom",private_zone_at:new Date(cityMs).toISOString()}}}},victoria,new Date(cityMs)),true);
 assert.equal(confirmedSharedHome({world_state:{per_character:{[id]:{public_location_id:"park"}}}},victoria,new Date(cityMs)),false);
});
