import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {cityMiniHtml, cityMiniScript} from "../src/city-mini-page.js";
import {cityVictoriaHouseholdId} from "../src/city-victoria-household.js";
import {CITY_LOCATIONS} from "../src/city-navigation.js";

test("city loads with zero or multiple household residents", async()=>{
  const elements=new Map();
  class Element {
    constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.dataset={};this.events={};this.textContent="";this.hidden=false;this.disabled=false;}
    setAttribute(k,v){this.attrs[k]=String(v);}
    getAttribute(k){return this.attrs[k]??null;}
    removeAttribute(k){delete this.attrs[k];delete this[k];}
    showModal(){this.open=true;}
    close(){this.open=false;this.events.close?.();}
    append(...nodes){this.children.push(...nodes);}
    replaceChildren(...nodes){this.children=nodes;}
    addEventListener(name,fn){this.events[name]=fn;}
    getBoundingClientRect(){return {top:0,bottom:0,width:390,height:844};}
  }
  for(const [,id] of cityMiniHtml.matchAll(/\bid="([^"]+)"/g))elements.set(id,new Element(id));
  const document={getElementById:id=>elements.get(id),createElement:tag=>new Element(tag),createElementNS:(_,tag)=>new Element(tag),addEventListener(){}};
  const residents=[
    {characterId:"12345678-1234-1234-1234-123456789abc",name:"Житель 1",sharedHomePresence:"confirmed",locationId:"home",activity:"Дома"},
    {characterId:cityVictoriaHouseholdId,name:"Виктория",sharedHomePresence:"confirmed",locationId:"home",activity:"Дома"},
  ];
  let characters=[], paused=false, pending=false;
  const meets=[];
  const data=()=>({currentId:"home",clock:"12:00",paused,cityTime:{pending,rate:12,revision:1},locations:CITY_LOCATIONS,visitors:[],characters});
  const fetch=async(path,options)=>{if(path==="/city-meet"){meets.push(options.headers);return {ok:false,status:409,json:async()=>({opened:false,message:"Тест встречи"})};}return {ok:true,status:200,json:async()=>path==="/city-phone"?{contacts:[],live:[],recent:[]}:data(),blob:async()=>({type:"image/webp",size:18})};};
  const window={Telegram:{WebApp:{initData:"signed",ready(){},expand(){}}},setInterval(){return 1;},clearInterval(){}};
  vm.runInNewContext(cityMiniScript,{window,document,fetch,setTimeout:()=>1,clearTimeout(){},URL:{createObjectURL:()=>"blob:fixture",revokeObjectURL(){}}});
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  await flush();
  assert.match(elements.get("status").textContent,/12:00/);
  const visitors=elements.get("visitors");
  assert.ok(visitors.children.some(el=>/Нет подтверждённых|Сейчас нет доступных/.test(el.textContent)));
  characters=residents;
  elements.get("refresh").events.click();
  await flush();
  assert.match(elements.get("status").textContent,/12:00/);
  assert.equal(visitors.children.filter(el=>el.className==="location-person").length,2);
  assert.ok(!visitors.children.some(el=>/Нет подтверждённых|Сейчас нет доступных/.test(el.textContent)));
  const findInvite=()=>visitors.children.flatMap(el=>el.children).find(el=>el.textContent==="Позвать Викторию");
  assert.ok(findInvite());
  await findInvite().events.click();await flush();
  assert.equal(meets.length,1);
  assert.equal(meets[0]["X-City-Character"],cityVictoriaHouseholdId);
  assert.equal(meets[0]["X-City-Location"],"home");
  paused=true;elements.get("refresh").events.click();await flush();
  assert.equal(findInvite(),undefined);
  paused=false;pending=true;elements.get("refresh").events.click();await flush();
  assert.equal(findInvite(),undefined);
});
