import test from "node:test";
import assert from "node:assert/strict";
import {isNightClubOpen,nightClubDesire} from "../src/night-club.js";
const at=time=>new Date("2026-12-06T"+time+":00Z");
const adult={id:"person",name:"Персонаж",age:27};
test("club opens at 22 and closes at 06 city time",()=>{
  for(const time of ["22:00","23:59","00:00","05:59"])assert.equal(isNightClubOpen(at(time)),true);
  for(const time of ["06:00","12:00","21:59"])assert.equal(isNightClubOpen(at(time)),false);
  assert.equal(isNightClubOpen(new Date(NaN)),false);
});
test("confirmed adult visitors receive a temporary maximum without changing saved values",()=>{
  for(const manual of [true,false]){
    const base={value:35,manual};
    assert.deepEqual(nightClubDesire(adult,base,{confirmedLocationId:"nightclub",cityNow:at("23:00")}),{value:35,manual,effectiveValue:100,nightClubEffect:true});
    for(const opts of [{confirmedLocationId:"park",cityNow:at("23:00")},{confirmedLocationId:"nightclub",cityNow:at("06:00")},{cityNow:at("23:00")}])
      assert.deepEqual(nightClubDesire(adult,base,opts),{value:35,manual,effectiveValue:35,nightClubEffect:false});
    assert.deepEqual(base,{value:35,manual});
  }
});
test("effect excludes minors, unknown ages and the player",()=>{
  for(const character of [{...adult,age:17},{...adult,age:null},{...adult,name:"Макс"}])
    assert.equal(nightClubDesire(character,{value:40},{confirmedLocationId:"nightclub",cityNow:at("23:00")}).nightClubEffect,false);
});
