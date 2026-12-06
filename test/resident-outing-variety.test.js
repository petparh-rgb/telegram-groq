import test from "node:test";
import assert from "node:assert/strict";
import {getCityRoutine,personalOuting,getCityZoneRoutine} from "../src/city-routines.js";
import {getCityLocation} from "../src/city-navigation.js";
const names=["София","Роман","Алина","Анна","Артём","Виктория","Влад","Дарья","Дмитрий","Илья","Сюзи","Марк","Денис","Никита","Елена","Сергей","Мария","Павел","Кристина","Андрей","Ольга"];
test("all named residents have diverse optional outings, with stable blocks and rest",()=>{
 for(const name of names){
  const c={id:name,name,age:30}, places=new Set();let rest=0;
  for(let day=1;day<=30;day++){
   const time=new Date(Date.UTC(2026,11,day,19,10)), outing=personalOuting(c,time);
   assert.deepEqual(outing,personalOuting(c,new Date(time.getTime()+20*60000)));
   if(outing){assert.ok(!getCityLocation(outing.locationId).private);places.add(outing.locationId);}
   else rest++;
  }
  assert.ok(places.size>=2,name);assert.ok(rest>0,name);
 }
});
test("registered shift beats optional outings",()=>{
 const c={id:"mark",name:"Марк",age:30,citySchedule:{schedule_days:[1,2,3,4,5],schedule_start:19,schedule_end:22,schedule_location:"center",schedule_activity:"Работа"}};
 const time=new Date("2026-12-07T20:00:00Z");
 assert.equal(getCityRoutine(c,time).activity,"Работа");
 assert.equal(getCityZoneRoutine(c,time).parentLocationId,"center");
 assert.equal(personalOuting({...c,age:17},time),null);
 assert.equal(getCityRoutine({id:"unknown",name:"Незнакомый",age:30},time),null);
});