import test from "node:test";
import assert from "node:assert/strict";
import {advanceDesire,applyDesireEdit,readDesire,desireEdit} from "../src/character-desire.js";
const c={id:"a",name:"София",age:27};
test("manual desire persists and automatic change is bounded",()=>{
 const prev={a:{value:40,manual:false}};
 assert.deepEqual(advanceDesire(prev,prev,{a:90},[c]).a,{value:50,manual:false});
 const manual={a:{value:100,manual:true}};
 assert.deepEqual(advanceDesire(prev,manual,{a:0},[c]),manual);
 assert.deepEqual(advanceDesire(prev,prev,{a:90},[c],["a"]),prev);
 assert.deepEqual(advanceDesire(prev,prev,{a:90},[{...c,age:17}]),prev);
 assert.deepEqual(advanceDesire(prev,prev,{a:101},[c]),prev);
 assert.deepEqual(applyDesireEdit(prev.a,{expectedValue:40,expectedManual:false,mode:"manual",value:0}),{value:0,manual:true});
 assert.equal(applyDesireEdit(prev.a,{expectedValue:41,expectedManual:false,mode:"manual",value:0}),null);
 assert.deepEqual(readDesire({value:200,manual:true}),{value:null,manual:true});
 assert.equal(desireEdit({id:"a",mode:"manual",value:100,expectedValue:null,expectedManual:false}),null);
});
