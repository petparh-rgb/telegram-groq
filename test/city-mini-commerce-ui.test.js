import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {cityMiniHtml,cityMiniScript} from "../src/city-mini-page.js";
import {CITY_LOCATIONS} from "../src/city-navigation.js";

const sofia="12345678-1234-1234-1234-123456789abc";
const requestId="0123456789abcdef0123456789abcdef";
const flush=()=>new Promise(resolve=>setImmediate(resolve));

function miniApp({enabled=true,loseWriteResponse=false,keys=false,recipientHere=true,keyRecipientId=sofia,keyRecipientName="София"}={}) {
  class Element {
    constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.events={};this.textContent="";this.hidden=false;this.disabled=false;}
    setAttribute(k,v){this.attrs[k]=String(v);}
    removeAttribute(k){delete this.attrs[k];delete this[k];}
    append(...nodes){this.children.push(...nodes);}
    replaceChildren(...nodes){this.children=nodes;}
    addEventListener(name,fn){this.events[name]=fn;}
  }
  const elements=new Map([...cityMiniHtml.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,new Element(id)]));
  const el=id=>elements.get(id);
  const document={getElementById:el,createElement:tag=>new Element(tag),createElementNS:(_,tag)=>new Element(tag)};
  let revision=4,balance=5000,requestStatus="pending",giftStatus=null;
  const assetId="f".repeat(32);
  const journal=[],actions=[],calls=[];
  const commerce=()=>({revision,currency:"city_credits",playerId:"max",locationId:"cafe",
    wallet:{balance,imbaEnabled:true,journal},contacts:[{id:keyRecipientId,name:keyRecipientName,canReceiveKeys:recipientHere}],
    ...(keys?{inventory:{assets:[{id:assetId,sku:"car_business",name:"Автомобиль бизнес-класса",kind:"car",parkedAt:"resparking"}],
      assetGifts:giftStatus?[{assetId,id:"c".repeat(32),fromId:"max",toId:sofia,status:giftStatus,name:"Автомобиль бизнес-класса"}]:[]}}:{}),
    catalog:[{id:"coffee",name:"Кофе",price:200,locations:["cafe"]},{id:"delivery",name:"Доставка",price:150,locations:["online_market"]}],
    onlineStores:["online_market"],requests:[{payerId:"max",requesterId:sofia,id:requestId,status:requestStatus,
      display_status:requestStatus,lines:[{sku:"coffee",quantity:1}],total:200}]});
  const response=(body,status=200)=>({ok:status<300,status,json:async()=>structuredClone(body)});
  const fetch=async(path,options)=>{
    calls.push(path);
    if(path==="/city-commerce"||path==="/city-commerce-action")assert.equal(options.headers["X-Telegram-Init-Data"],"signed");
    if(path==="/city-commerce")return enabled?response({ok:true,state:commerce()}):response(null,404);
    if(path==="/city-commerce-action"){
      const action=JSON.parse(options.body);actions.push(action);
      assert.equal(action.revision,revision);
      revision++;
      if(action.action==="car_gift")giftStatus=action.payload.kind==="offer"?"pending":"cancelled";
      else{balance-=200;journal.push({kind:"purchase_cart",amount:200});}
      if(action.action==="pay_request")requestStatus="paid";
      if(loseWriteResponse)throw Error("connection lost after write");
      return response({ok:true});
    }
    if(path==="/city-phone")return response({contacts:[{id:sofia,name:"София"}],live:[],recent:[{id:"call-1",characterId:sofia,name:"София",status:"completed",direction:"outgoing"}],dialogue:null});
    if(path==="/city-api")return response({currentId:"cafe",commerceAvailable:enabled,clock:"12:00",locations:CITY_LOCATIONS,visitors:[],characters:[]});
    return response(null,404);
  };
  const window={Telegram:{WebApp:{initData:"signed",ready(){},expand(){}}},setInterval:()=>1,clearInterval(){}};
  vm.runInNewContext(cityMiniScript,{window,document,fetch,setTimeout:()=>1,clearTimeout(){}});
  const flat=node=>[node,...node.children.flatMap(flat)];
  const click=(id,label)=>{
    const node=label?flat(el(id)).find(n=>n.tag==="button"&&n.textContent===label):el(id);
    assert.ok(node,"missing "+(label||id));
    assert.equal(node.disabled,false,"disabled "+(label||id));
    return node.events.click();
  };
  const display=id=>flat(el(id)).map(n=>n.textContent).join(" ");
  const open=async()=>{await flush();click(enabled?"city-wallet-open":"phone-tab");await flush();};
  return {el,click,display,open,actions,calls};
}

test("economy uses the current wallet, confirms purchases and requests before writing, and updates the revision",async()=>{
  const mini=miniApp();
  assert.ok(!mini.calls.includes("/city-commerce"));
  await mini.open();
  assert.equal(mini.el("commerce-panel").hidden,false);
  assert.match(mini.display("commerce-content"),/5[\s\u00A0]000 ₵/);
  mini.click("commerce-nav","Магазины");
  mini.click("commerce-content","+");
  mini.click("commerce-content","Проверить покупку");
  assert.match(mini.display("commerce-confirm"),/200 ₵/);
  assert.equal(mini.actions.length,0);
  await mini.click("commerce-confirm","Подтвердить");
  assert.deepEqual(mini.actions,[{action:"buy",revision:4,payload:{storeId:"cafe",lines:[{sku:"coffee",quantity:1}]}}]);
  mini.click("commerce-nav","Желания");
  assert.match(mini.display("commerce-content"),/София/);
  mini.click("commerce-content","Оплатить");
  assert.equal(mini.actions.length,1);
  await mini.click("commerce-confirm","Подтвердить");
  assert.deepEqual(mini.actions[1],{action:"pay_request",revision:5,payload:{requestId,decision:"pay"}});
  assert.match(mini.display("commerce-content"),/Оплачен/);
  mini.click("commerce-nav","Банк");
  assert.match(mini.display("commerce-content"),/4[\s\u00A0]600 ₵/);
  assert.match(mini.display("commerce-content"),/Покупка/);
});

test("unknown write outcome is reconciled without resending; disabled rollout preserves calls",async()=>{
  const mini=miniApp({loseWriteResponse:true});
  await mini.open();
  mini.click("commerce-nav","Магазины");
  mini.click("commerce-content","+");
  mini.click("commerce-content","Проверить покупку");
  await mini.click("commerce-confirm","Подтвердить");
  assert.match(mini.display("commerce-status"),/Результат не подтверждён/);
  assert.equal(mini.actions.length,1);
  assert.equal(mini.el("commerce-confirm").hidden,true);
  mini.click("commerce-nav","Банк");
  assert.match(mini.display("commerce-content"),/4[\s\u00A0]800 ₵/);
  const disabled=miniApp({enabled:false});
  await disabled.open();
  assert.equal(disabled.el("commerce-panel").hidden,true);
  assert.match(disabled.display("phone-contacts"),/София/);
  assert.equal(disabled.actions.length,0);
});

test("keys appear only for a confirmed nearby resident, offer confirmation does not debit or transfer instantly",async()=>{
  const mini=miniApp({keys:true});
  await mini.open();
  mini.click("commerce-nav","Вещи");
  mini.click("commerce-content","Предложить ключи");
  assert.match(mini.display("commerce-confirm"),/после принятия/);
  assert.deepEqual(mini.actions,[]);
  await mini.click("commerce-confirm","Подтвердить");
  assert.deepEqual(mini.actions,[{action:"car_gift",revision:4,payload:{kind:"offer",assetId:"f".repeat(32),recipientId:sofia}}]);
  assert.match(mini.display("commerce-content"),/Ожидает решения/);
  assert.doesNotMatch(mini.display("commerce-content"),/Предложить ключи/);
  mini.click("commerce-nav","Банк");
  assert.match(mini.display("commerce-content"),/5[\s\u00A0]000 ₵/);
  const remote=miniApp({keys:true,recipientHere:false});
  await remote.open();
  remote.click("commerce-nav","Вещи");
  assert.doesNotMatch(remote.display("commerce-content"),/Предложить ключи/);
  assert.match(remote.display("commerce-content"),/встретиться с получателем/);
});

test("Max opens owned car keys directly from the map and can choose a nearby Victoria",async()=>{
  const victoria="5a373c5e-a9c2-4b4c-88ba-1276f7cc947e";
  const mini=miniApp({keys:true,keyRecipientId:victoria,keyRecipientName:"Виктория"});
  await flush();
  assert.equal(mini.el("city-keys-open").hidden,false);
  await mini.click("city-keys-open");
  await flush();
  assert.match(mini.display("commerce-content"),/Автомобили и ключи Макса/);
  assert.match(mini.display("commerce-content"),/Автомобиль бизнес-класса/);
  assert.match(mini.display("commerce-content"),/Виктория/);
  assert.doesNotMatch(mini.display("commerce-content"),/Заказы|Вещи Макса/);
  assert.equal(mini.actions.length,0);
  mini.click("commerce-content","Предложить ключи");
  assert.match(mini.display("commerce-confirm"),/после принятия/);
  assert.equal(mini.actions.length,0);
  await mini.click("commerce-confirm","Подтвердить");
  assert.deepEqual(mini.actions,[{action:"car_gift",revision:4,payload:{kind:"offer",assetId:"f".repeat(32),recipientId:victoria}}]);
});
