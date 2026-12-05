import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { cityMiniHtml, cityMiniScript } from "../src/city-mini-page.js";
import { CITY_LOCATIONS } from "../src/city-navigation.js";

test("redesigned mini app renders a complete city, switches tabs and preserves selected routes", async()=>{
  const elements=new Map();
  class Element {
    constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.events={};this.textContent="";this.hidden=false;this.disabled=false;}
    setAttribute(k,v){this.attrs[k]=String(v);}
    append(...nodes){this.children.push(...nodes);}
    replaceChildren(...nodes){this.children=nodes;}
    addEventListener(name,fn){this.events[name]=fn;}
  }
  for(const [,id] of cityMiniHtml.matchAll(/\bid="([^"]+)"/g))elements.set(id,new Element(id));
  const document={getElementById:id=>elements.get(id),createElement:tag=>new Element(tag),createElementNS:(_,tag)=>new Element(tag)};
  let currentId="home";
  const requests=[];
  const state=()=>({currentId,clock:"12:00",paused:false,moved:true,locations:CITY_LOCATIONS,visitors:[],initiative:null});
  const fetch=async(path,options)=>{
    requests.push(path);
    if(path==="/city-move")currentId=options.headers["X-City-To"];
    const body=path==="/city-calendar"?{plans:[]}:path==="/city-journal"?{entries:[]}:state();
    return {ok:true,status:200,json:async()=>body};
  };
  const window={Telegram:{WebApp:{initData:"signed",ready(){},expand(){},close(){}}}};
  vm.runInNewContext(cityMiniScript,{window,document,fetch});
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  await flush();
  const map=elements.get("map");
  const nodes=()=>map.children.filter(el=>el.attrs.role==="button");
  assert.equal(nodes().length,CITY_LOCATIONS.length);
  assert.match(elements.get("position").textContent,/Дом/);
  const neighbor=nodes().find(el=>el.attrs["aria-label"]==="Жилой район");
  neighbor.events.click();
  assert.equal(elements.get("move").disabled,false);
  await elements.get("move").events.click();
  assert.equal(currentId,"residential");
  assert.match(elements.get("position").textContent,/Жилой район/);
  elements.get("calendar").events.click();await flush();
  assert.equal(elements.get("map-panel").hidden,true);
  assert.equal(elements.get("list-panel").hidden,false);
  assert.equal(elements.get("calendar").attrs["aria-selected"],"true");
  elements.get("journal").events.click();await flush();
  assert.ok(requests.includes("/city-journal"));
  elements.get("map-tab").events.click();
  assert.equal(elements.get("map-panel").hidden,false);
  assert.equal(elements.get("list-panel").hidden,true);
  assert.ok(requests.includes("/city-move"));
  assert.ok(requests.includes("/city-calendar"));
});
