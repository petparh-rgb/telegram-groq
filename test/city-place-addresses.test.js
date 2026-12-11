import test from "node:test";
import assert from "node:assert/strict";
import {CITY_LOCATIONS,cityPlaceIdentity,getCityLocation,validateCityMove} from "../src/city-navigation.js";
import {cityResidentAddresses} from "../src/city-resident-addresses.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {getCityZoneRoutine} from "../src/city-routines.js";

test("every existing node has a stable unique ID and no dangling links or parent",()=>{
 const ids=new Set(CITY_LOCATIONS.map(x=>x.id));
 assert.equal(ids.size,CITY_LOCATIONS.length);
 for(const l of CITY_LOCATIONS){
  assert.match(l.id,/^[a-z][a-z0-9]+$/u);
  assert.ok(l.links.every(id=>ids.has(id)),l.id);
  const a=cityPlaceIdentity(l.id);
  assert.equal(a.locationId,l.id);
  for(const id of [a.parentLocationId,a.buildingId,a.roomId,a.areaId])if(id)assert.ok(ids.has(id),id);
  if(a.roomId){assert.notEqual(a.roomId,a.buildingId);assert.ok(a.parentLocationId);}
 }
 assert.equal(cityPlaceIdentity("homebathroom").buildingId,"home");
 assert.equal(cityPlaceIdentity("clubstallone").buildingId,"nightclub");
 assert.equal(cityPlaceIdentity("stripclubstall").buildingId,"stripclub");
 assert.equal(cityPlaceIdentity("reception").buildingId,"gym");
 assert.equal(cityPlaceIdentity("parkalley").roomId,null);
 assert.equal(getCityLocation("clubstallone").private,true);
 assert.ok(!validateCityMove("stripclubrestroom","stripclubstall",new Date("2026-12-11T22:15:00Z")));
});

test("residents receive distinct units and work IDs without confusing names or proving presence",()=>{
 const regular={id:"resident-a",name:"Влад",profession:"Юрист",age:32};
 const city=cityResidentAddresses("world-one",regular), duplicate=cityResidentAddresses("world-one",{...regular,id:"resident-b"});
 assert.equal(city.home.locationId,"residential");
 assert.equal(city.home.roomIds.length,5);
 assert.equal(city.work.locationId,"officework");
 assert.equal(city.work.roomId,"officework");
 assert.notEqual(city.home.unitId,duplicate.home.unitId);
 assert.notEqual(city.work.id,duplicate.work.id);
 assert.deepEqual(city,cityResidentAddresses("world-one",{...regular,name:"Другое имя"}));
 assert.notEqual(city.home.unitId,cityResidentAddresses("world-two",regular).home.unitId);
 assert.equal(getCityLocation(city.home.roomIds[0]),null,"a private apartment is not a public access grant");
 const routine=getCityZoneRoutine({...regular,cityAddresses:city},new Date("2026-12-11T12:15:00Z"));
 assert.equal(routine.locationId,"officework");
 assert.equal(routine.workplaceId,city.work.id);
});

test("Sofia and Max share a household; job profiles retain separate rooms",()=>{
 const max=cityResidentAddresses("world",{id:"max",name:"Макс"});
 const sofia=cityResidentAddresses("world",{id:citySofiaId,name:"София",profession:"Модель и блогер"});
 assert.deepEqual(max.home,sofia.home);
 assert.notEqual(max.work.id,sofia.work.id);
 const mayor=cityResidentAddresses("world",{id:"mayor",citySchedule:{profile_key:"city-mayor"}});
 const deputy=cityResidentAddresses("world",{id:"deputy",citySchedule:{profile_key:"city-deputy-mayor"}});
 assert.equal(mayor.work.buildingId,"cityhall");
 assert.equal(deputy.work.buildingId,"cityhall");
 assert.notEqual(mayor.work.roomId,deputy.work.roomId);
});

test("the prestigious neighborhood is canon and does not add map nodes or apartment access",async()=>{
 const {formatCityNeighborhood}=await import("../src/city-resident-addresses.js");
 const people=[
   {id:citySofiaId,name:"София",profession:"Модель"},
   {id:"m",name:"Андрей Ветров",citySchedule:{profile_key:"city-mayor"}},
   {id:"d",name:"Вера Ланская",citySchedule:{profile_key:"city-deputy-mayor"}},
   {id:"b",name:"Константин Мельников",citySchedule:{profile_key:"city-banker"}},
   {id:"a",name:"Матвей Орлов",citySchedule:{profile_key:"city-bank-adviser"}},
 ];
 const [sofia,mayor,deputy,banker,adviser]=people.map(p=>cityResidentAddresses("world",p));
 assert.equal(sofia.home.unitId,"home");
 assert.equal(sofia.home.districtId,mayor.home.districtId);
 assert.equal(sofia.home.districtId,deputy.home.districtId);
 assert.equal(sofia.home.districtId,banker.home.districtId);
 assert.notEqual(adviser.home.districtId,sofia.home.districtId);
 assert.equal(new Set([sofia,mayor,deputy,banker].map(p=>p.home.unitId)).size,4);
 assert.equal(getCityLocation(sofia.home.districtId),null);
 assert.equal(getCityLocation(mayor.home.unitId),null);
 assert.equal(mayor.home.locationId,"residential");
 assert.match(formatCityNeighborhood("world",citySofiaId,people),/Андрей Ветров.*Константин Мельников/u);
 assert.doesNotMatch(formatCityNeighborhood("world",citySofiaId,people),/Матвей Орлов/u);
 assert.equal(formatCityNeighborhood("world","a",people),"");
});
