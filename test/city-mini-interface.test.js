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
    removeAttribute(k){delete this.attrs[k];delete this[k];}
    showModal(){this.open=true;}
    close(){this.open=false;this.events.close?.();}
    append(...nodes){this.children.push(...nodes);}
    replaceChildren(...nodes){this.children=nodes;}
    addEventListener(name,fn){this.events[name]=fn;}
  }
  for(const [,id] of cityMiniHtml.matchAll(/\bid="([^"]+)"/g))elements.set(id,new Element(id));
  const document={getElementById:id=>elements.get(id),createElement:tag=>new Element(tag),createElementNS:(_,tag)=>new Element(tag)};
  let car = { status: "parked", revision: 0, parkingId: "home", canSeat: true, routes: [] };
  let currentId="home",operatorAccess=false,sceneTravelEnabled=false,sceneJoinEnabled=false;
  let cityTime = null, lastSimulatedAt = null, clockPoll = null;
  const requests=[];
  const characterId="12345678-1234-1234-1234-123456789abc";
  const state=()=>({operatorAccess,currentId,clock:"12:00",paused:sceneTravelEnabled,storyActive:sceneTravelEnabled&&storyActive,...(sceneTravelEnabled?{sceneTravelStoryId:characterId,sceneTravelCommitEnabled:true,sceneTravelDestinations:["center"]}:{}),...(sceneJoinEnabled?{sceneJoinStoryId:characterId,sceneJoinCandidates:invited?[]:[otherId],sceneJoinOffer:invited?null:{characterId:otherId,offerId:"100"}}:{}),moved:true,cityTime,lastSimulatedAt,locations:CITY_LOCATIONS,visitors:meetingReady?[{name:"София",activity:"Прогулка",characterId}]:[],initiative:null,characters:[{characterId,name:"София",locationId:"residential",observedLocation:{locationId:"cafe",observedAt:"2026-12-05T12:15:00Z"},observedMovement:{fromId:"park",toId:"cafe",fromAt:"2026-12-05T10:15:00Z",toAt:"2026-12-05T12:15:00Z",possibleRoute:["park","residential","center","cafe"]},activity:"Прогулка",portraitUrl:"https://example.test/portrait.webp",profile:{age:29,profession:"Врач",personality:"Спокойная",mood:"Хорошее",trust:0,affection:65,tension:null}},...((meetingReady||sceneJoinEnabled)?[{characterId:otherId,name:"Анна",locationId:sceneJoinEnabled?currentId:"cafe",activity:"Прогулка"}]:[])]});
  let storyActive=true,closed=0,meetingReady=false,invited=false,declined=false;
  const otherId="22345678-1234-1234-1234-123456789abc",inviteToken="abcdef0123456789";
  const storyMessages=[{role:"user",name:"Макс",text:"Привет"},{role:"assistant",name:"София",text:"Привет"}];
  let phoneActive=false,phoneHeld=false;
  let transcript=[{speaker:"character",text:"Привет"}];
  const fetch=async(path,options)=>{
    requests.push(path);
    if(path==="/city-world-control")return {ok:true,status:200,json:async()=>({status:"snapshot",serverMs:Date.now(),cityMs:Date.now(),summary:{residents:1,observed:1,inTransit:0,unknown:0},residents:[{actorId:characterId,name:"София",status:"observed",locationId:"cafe"}],planning:{items:[]},movement:{items:[]},modules:[],telemetry:{status:"unavailable"}})};
    if(path==="/city-visual")return {ok:true,json:async()=>({assetId:characterId,locationId:currentId,clockRevision:cityTime?.revision??null,illustration:"environment",ttlMs:120000})};
    if(path==="/city-scene-image")return {ok:true,blob:async()=>({type:"image/png",size:12})};
    if (path === "/city-car" || path === "/city-car-action") {
      const action = options.headers["X-City-Car-Action"];
      if (action === "seat") car = { ...car, status: "seated", revision: 1, canSeat: false,
        routes: [{ destinationId: "mall", parkingId: "mallparking" }] };
      if (action === "drive") {
        assert.equal(options.headers["X-City-Car-Destination"], "mall");
        assert.equal(options.headers["X-City-Car-Revision"], "1");
        currentId = "mallparking";
        car = { ...car, status: "parked", revision: 4, parkingId: currentId, canSeat: true, routes: [] };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true, car }) };
    }

    if(path==="/city-clock-skip"){
      assert.equal(options.headers["X-City-Clock-Revision"],"0");
      cityTime={rate:4,revision:1,pending:true};
      return {ok:true,status:200};
    }
    if(path==="/city-move")currentId=options.headers["X-City-To"];
    if(path==="/city-meet"){assert.equal(options.headers["X-City-Character"],characterId);storyActive=true;return {ok:true,status:200,json:async()=>({opened:true,storyId:characterId,message:"Встреча открыта"})};}
    if(path==="/city-story-transcript"){assert.equal(options.headers["X-Story-Id"],characterId);return {ok:true,status:200,json:async()=>({id:characterId,title:"Тест",scene:"Кафе",active:storyActive,lastId:sceneTravelEnabled?String(storyMessages.length):storyMessages.length===2?"m2":"m4",blocked:finalizing,finalizing,blockReason:finalizing?"Ответы сохранены. Обновляется состояние сцены.":"",participants:[{name:"София",characterId},...(invited?[{name:"Анна",characterId:otherId}]:[])],invitations:meetingReady&&!declined&&!invited?[{token:inviteToken,characterId:otherId,inviterName:"София"}]:[],messages:storyMessages})};}
    if(path==="/city-story-message"){const body=JSON.parse(options.body);if(sceneTravelEnabled){assert.equal(body.id,characterId);assert.equal(body.lastId,"2");assert.match(body.message,/Предлагаю вместе перейти/);storyMessages.push({role:"user",name:"Макс",text:body.message},{role:"assistant",name:"София",text:"Давай пойдём."});return {ok:true,status:200,json:async()=>({ok:true,message:"Ответ сохранён."})};}assert.deepEqual(body,{id:characterId,lastId:"m2",message:"Как дела?"});storyMessages.push({role:"user",name:"Макс",text:body.message},{role:"assistant",name:"София",text:"Хорошо"});finalizing=true;return {ok:true,status:200,json:async()=>({ok:true,finalizing:true,message:"Ответы сохранены."})};}
    if(path==="/city-story-action"){const body=JSON.parse(options.body);assert.equal(body.id,characterId);if(body.action==="confirm_travel"){assert.deepEqual(body,{action:"confirm_travel",id:characterId,from:"residential",to:"center",lastId:"4",confirmedIds:[characterId]});currentId="center";storyMessages.push({role:"user",name:"Макс",text:"Переход подтверждён."});return {ok:true,status:200,json:async()=>({ok:true,message:"Переход сохранён."})};}if(body.action==="join_nearby"){assert.deepEqual(body,{action:"join_nearby",id:characterId,characterId:otherId,locationId:"center",lastId:"5"});invited=true;return {ok:true,status:200,json:async()=>({ok:true,message:"Добавлена в сцену"})};}if(body.action==="decline_invite"){assert.equal(body.token,inviteToken);declined=true;return {ok:true,status:200,json:async()=>({ok:true,message:"Отклонено"})};}if(body.action==="invite"){assert.equal(body.characterId,otherId);invited=true;return {ok:true,status:200,json:async()=>({ok:true,message:"Добавлена"})};}assert.equal(body.action,"finish");storyActive=false;return {ok:true,status:200,json:async()=>({ok:true,message:"История завершена."})};}
    if(path==="/city-phone-action"){const action=options.headers["X-Phone-Action"];assert.equal(options.headers["X-Phone-Id"],characterId);assert.ok(["start","hold","resume","hangup"].includes(action));phoneActive=action==="start"||action==="resume";phoneHeld=action==="hold";return {ok:true,status:200,json:async()=>({ok:true})};}
    if(path==="/city-phone-message"){const body=JSON.parse(options.body);assert.equal(body.callId,characterId);assert.equal(body.message,"Как дела?");assert.equal(body.lastId,"m1");transcript.push({speaker:"user",text:body.message},{speaker:"character",text:"Хорошо"});return {ok:true,status:200,json:async()=>({ok:true})};}
    const phoneState={contacts:[{id:characterId,name:"София",portraitUrl:"https://example.test/portrait.webp"}],live:phoneActive?[{id:characterId,characterId,name:"София",status:"active",startedAt:new Date(Date.now()-65000).toISOString()}]:phoneHeld?[{id:characterId,name:"София",status:"held"}]:[],recent:[],dialogue:phoneActive?{callId:characterId,name:"София",lastId:transcript.length===1?"m1":"m3",messages:transcript,handoff:false}:null};
    const body=path==="/city-phone"?phoneState:path==="/city-calendar"?{privateEncounters:[{locationName:"Ночной клуб · Кабинка 1",partnerCount:2,startsAt:"2026-12-05T22:00:00Z",endsAt:null,lastSeenAt:"2026-12-05T22:30:00Z"}],plans:[{name:"София",locationName:"Кафе",activity:"Свободное время",startsAt:"2026-12-05T12:00:00Z",endsAt:"2026-12-05T13:00:00Z"},{name:"Дмитрий",locationName:"Кафе",activity:"Рабочие дела",startsAt:"2026-12-06T09:00:00Z",endsAt:"2026-12-06T10:00:00Z"}]}:path==="/city-journal"?{entries:[]}:path==="/city-stories"?{stories:[{id:characterId,title:"Тест",active:storyActive}]}:state();
    return {ok:true,status:200,json:async()=>body};
  };
  let finalizing = false, finishPoll;
  const window={
    Telegram:{WebApp:{initData:"signed",ready(){},expand(){},close(){closed++;}}},
    setInterval(fn,delay){if(delay===15000)clockPoll=fn;return delay;},
    clearInterval(id){if(id===15000)clockPoll=null;},
  };
  vm.runInNewContext(cityMiniScript,{window,document,fetch,setTimeout:(fn,delay)=>{if(delay===4000)finishPoll=fn;return 1;},clearTimeout(){},
    URL:{createObjectURL:()=>"blob:city-scene",revokeObjectURL(){}}});
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  await flush();
  const viewer=elements.get("city-visual-viewer"),large=elements.get("city-visual-large");
  const openScene=elements.get("city-visual-image").children[0];
  const imageReads=requests.filter(path=>path==="/city-scene-image").length;
  openScene.events.click();
  assert.equal(viewer.open,true);
  assert.equal(large.src,"blob:city-scene");
  assert.equal(requests.filter(path=>path==="/city-scene-image").length,imageReads);
  elements.get("city-visual-close").events.click();
  assert.equal(viewer.open,false);
  assert.equal(large.src,undefined);
  openScene.events.click();
  elements.get("refresh").events.click();
  assert.equal(viewer.open,false);
  assert.equal(large.src,undefined);
  await flush();
  const map=elements.get("map");
  const nodes=()=>map.children.filter(el=>el.attrs.role==="button");
  assert.equal(nodes().length,7);
  assert.ok(nodes().some(el=>el.attrs["aria-label"]==="Спальня"));
  assert.equal(elements.get("place-cards").children.length,8);
  elements.get("map-scale").events.click();
  assert.equal(nodes().length,13);
  assert.ok(nodes().some(el=>el.attrs["aria-label"]==="Ночной клуб"));
  assert.equal(elements.get("character-cards").children.length,1);
  assert.equal(elements.get("nearby-cards").children.length,1);
  const operatorMarkup=cityMiniHtml.match(/<dialog id="operator-dialog"[\s\S]*?<\/dialog>/)?.[0];
  assert.ok(operatorMarkup);
  assert.doesNotMatch(cityMiniHtml.replace(operatorMarkup,""),/<input|💎/);
  assert.equal((operatorMarkup.match(/<input\b/g)||[]).length,1);
  assert.match(operatorMarkup,/<input id="operator-search"/);
  assert.equal(elements.get("open-operator").hidden,true);
  assert.ok(!requests.includes("/city-world-control"));
  elements.get("show-map").events.click();
  assert.equal(elements.get("map-shell").hidden,true); // DOM test shim does not parse initial hidden attributes
  elements.get("show-map").events.click();
  assert.equal(elements.get("map-shell").hidden,false);
  assert.match(elements.get("position").textContent,/Дом/);
  assert.equal(elements.has("move"),false);
  const distant=nodes().find(el=>el.attrs["aria-label"]==="Кафе");
  await distant.events.click();
  assert.equal(currentId,"cafe");
  const home=nodes().find(el=>el.attrs["aria-label"].startsWith("Дом"));
  await home.events.click();
  assert.equal(currentId,"homehall");
  assert.match(elements.get("position").textContent,/Прихожая/);
  const kitchen=elements.get("place-cards").children.find(card=>card.children[1]?.children[0]?.textContent==="Кухня");
  await kitchen.events.click();
  assert.equal(currentId,"homekitchen");
  const neighbor=nodes().find(el=>el.attrs["aria-label"].startsWith("Жилой район"));
  assert.match(neighbor.attrs["aria-label"],/София/);
  await neighbor.events.click();
  assert.equal(currentId,"residential");
  assert.match(elements.get("position").textContent,/Жилой район/);
  sceneTravelEnabled=true;
  await elements.get("refresh").events.click();await flush();
  const beforeProposal=requests.length;
  await nodes().find(el=>el.attrs["aria-label"].startsWith("Центр города")).events.click();await flush();
  assert.equal(currentId,"residential");
  assert.ok(requests.slice(beforeProposal).includes("/city-story-transcript"));
  assert.ok(!requests.slice(beforeProposal).some(p=>["/city-move","/city-story-message"].includes(p)));
  assert.match(elements.get("story-draft").value,/Предлагаю вместе перейти.*Центр города/);
  assert.equal(elements.get("story-send").disabled,false);
  assert.equal(elements.get("scene-travel-confirm-panel").hidden,true);
  await elements.get("story-send").events.click();await flush();
  assert.equal(currentId,"residential");
  assert.equal(elements.get("scene-travel-confirm-panel").hidden,false);
  assert.equal(elements.get("scene-travel-confirm").disabled,false);
  await elements.get("scene-travel-confirm").events.click();await flush();
  assert.equal(currentId,"center");assert.equal(storyActive,true);
  assert.equal(elements.get("story-transcript-messages").children.length,5);
  assert.equal(elements.get("scene-travel-confirm-panel").hidden,true);
  sceneJoinEnabled=true;
  elements.get("map-tab").events.click();await flush();
  nodes().find(el=>el.attrs["aria-label"].startsWith("Центр города")).events.click();
  const offer=elements.get("visitors").children.find(el=>el.children.some(child=>child.textContent==="Анна предлагает присоединиться к разговору"));
  assert.ok(offer);
  const beforeDismiss=requests.length;
  offer.children.flatMap(el=>el.children).find(el=>el.textContent==="Не сейчас").events.click();
  assert.equal(requests.length,beforeDismiss);
  assert.ok(!elements.get("visitors").children.some(el=>el.children.some(child=>child.textContent==="Анна предлагает присоединиться к разговору")));
  const nearby=elements.get("visitors").children.flatMap(el=>el.children).find(el=>el.textContent==="Добавить в текущую сцену");
  assert.ok(nearby);assert.equal(nearby.disabled,false);
  const beforeJoin=requests.length;
  await nearby.events.click();await flush();
  assert.equal(invited,true);assert.equal(storyActive,true);assert.equal(currentId,"center");
  assert.equal(elements.get("story-transcript-roster").children.length,2);
  assert.equal(elements.get("story-transcript-messages").children.length,5);
  assert.ok(requests.slice(beforeJoin).includes("/city-story-action"));
  assert.ok(!requests.slice(beforeJoin).includes("/city-meet"));
  // Reset only the synthetic fixture before the existing unrelated UI checks.
  sceneJoinEnabled=false;invited=false;currentId="residential";storyMessages.splice(2);
  elements.get("story-transcript-back").events.click();
  sceneTravelEnabled=false;elements.get("map-tab").events.click();await flush();
  nodes().find(el=>el.attrs["aria-label"].startsWith("Жилой район")).events.click();
  elements.get("calendar").events.click();await flush();
  assert.equal(elements.get("map-panel").hidden,true);
  assert.equal(elements.get("list-panel").hidden,false);
  assert.equal(elements.get("calendar").attrs["aria-selected"],"true");
  assert.equal(elements.get("calendar-filters").hidden,false);
  assert.equal(elements.get("calendar-person").children.length,3);
  assert.equal(elements.get("city-list").children.filter(el=>el.className==="calendar-day").length,2);
  elements.get("calendar-person").value="София";
  elements.get("calendar-person").events.change();
  assert.equal(elements.get("city-list").children.filter(el=>el.className==="calendar-event").length,1);
  const encounters=elements.get("city-list").children;
  assert.ok(encounters.some(element=>element.textContent==="Приватные встречи Софии"));
  const encounter=encounters.find(element=>element.children.some(child=>child.textContent==="Измена · Ночной клуб · Кабинка 1"));
  assert.ok(encounter.children.some(element=>element.textContent==="Других участников: 2"));
  elements.get("journal").events.click();await flush();
  assert.ok(requests.includes("/city-journal"));
  assert.equal(elements.get("calendar-filters").hidden,true);
  elements.get("map-tab").events.click();
  assert.equal(elements.get("map-panel").hidden,false);
  assert.equal(elements.get("list-panel").hidden,true);
  assert.ok(requests.includes("/city-move"));
  assert.ok(requests.includes("/city-calendar"));
  elements.get("characters-tab").events.click();
  assert.equal(elements.get("characters-panel").hidden,false);
  const card=elements.get("character-cards").children[0];
  const beforeProfile=requests.length;
  elements.get("char-unknown").events.click();
  assert.equal(elements.get("char-unknown").attrs["aria-pressed"],"true");
  assert.match(elements.get("character-summary").textContent,/0 из 1/);
  assert.match(elements.get("character-cards").children[0].textContent,/нет персонажей/);
  elements.get("char-near").events.click();
  assert.match(elements.get("character-summary").textContent,/1 из 1/);
  elements.get("char-all").events.click();
  card.events.click();
  assert.equal(elements.get("character-detail").hidden,false);
  assert.equal(elements.get("character-list").hidden,true);
  assert.equal(elements.get("profile-name").textContent,"София");
  assert.match(elements.get("profile-location").textContent,/Жилой район/);
  assert.equal(elements.get("profile-activity").textContent,"Прогулка");
  assert.match(elements.get("profile-observed-location").textContent,/Кафе · 12:15 UTC/);
  assert.equal(elements.get("profile-observed-map").hidden,false);
  assert.equal(elements.get("profile-movement").hidden,false);
  assert.match(elements.get("profile-movement-title").textContent,/Парк|парк/);
  assert.match(elements.get("profile-movement-route").textContent,/Промежуточные посещения не подтверждены/);
  assert.equal(elements.get("profile-age").textContent,"29");
  assert.equal(elements.get("profile-profession").textContent,"Врач");
  assert.equal(elements.get("profile-personality").textContent,"Спокойная");
  assert.equal(elements.get("profile-mood").textContent,"Хорошее");
  const metrics=elements.get("profile-metrics").children;
  assert.equal(metrics[0].children[0].children[1].textContent,"0 / 100");
  assert.equal(metrics[2].children[0].children[1].textContent,"Нет данных");
  assert.equal(elements.get("profile-photo").children[0].src,"https://example.test/portrait.webp");
  assert.equal(requests.length,beforeProfile,"opening a profile must not start a call or move the player");
  elements.get("profile-back").events.click();
  assert.equal(elements.get("character-detail").hidden,true);
  assert.equal(elements.get("character-list").hidden,false);
  elements.get("stories-tab").events.click();await flush();
  assert.equal(elements.get("stories-panel").hidden,false);
  assert.ok(requests.includes("/city-stories"));
  assert.equal(elements.get("story-list").children.length,1);
  assert.equal(elements.get("new-mini-story").disabled,true);
  await elements.get("story-list").children[0].children.find(el=>el.textContent==="Переписка").events.click();await flush();
  assert.ok(requests.includes("/city-story-transcript"));
  assert.equal(elements.get("story-transcript").hidden,false);
  assert.equal(elements.get("story-transcript-messages").children.length,2);
  assert.equal(elements.get("story-transcript-title").textContent,"Тест");
  const storyDraft=elements.get("story-draft");storyDraft.value="Как дела?";storyDraft.events.input();
  assert.equal(elements.get("story-send").disabled,false);
  await elements.get("story-send").events.click();await flush();
  assert.ok(requests.includes("/city-story-message"));
  assert.equal(elements.get("story-transcript-messages").children.length,4);
  assert.equal(storyDraft.value,"");
  assert.match(elements.get("story-transcript-note").textContent, /Обновляется состояние сцены/);
  assert.equal(storyDraft.disabled,true);
  assert.equal(typeof finishPoll,"function");
  finalizing=false;
  finishPoll();await flush();
  assert.equal(storyDraft.disabled,false);
  assert.equal(elements.get("story-transcript-messages").children.length,4);
  elements.get("story-transcript-back").events.click();
  assert.equal(elements.get("story-transcript").hidden,true);
  await elements.get("story-list").children[0].children.find(el=>el.tag==="button").events.click();await flush();
  assert.ok(requests.includes("/city-story-action"));
  assert.equal(elements.get("new-mini-story").disabled,false);
  elements.get("new-mini-story").events.click();
  assert.equal(elements.get("story-compose").hidden,false);
  assert.equal(elements.get("story-people").children.length,1);
  elements.get("story-people").children[0].events.click();
  assert.equal(elements.get("mini-story-create").disabled,false);
  elements.get("mini-story-cancel").events.click();
  elements.get("characters-tab").events.click();
  elements.get("open-rel-map").events.click();
  assert.equal(elements.get("relationship-map").hidden,false);
  assert.equal(elements.get("character-list").hidden,true);
  elements.get("close-rel-map").events.click();
  assert.equal(elements.get("relationship-map").hidden,true);
  assert.equal(elements.get("character-list").hidden,false);
  elements.get("phone-tab").events.click();await flush();
  assert.equal(elements.get("phone-panel").hidden,false);
  assert.equal(elements.get("phone-contacts").children.length,1);
  assert.equal(elements.get("phone-contacts-section").hidden,false);
  assert.equal(elements.get("phone-recent-section").hidden,false);
  const contact=elements.get("phone-contacts").children[0];
  await contact.children.find(el=>el.tag==="button").events.click();
  await flush();
  assert.ok(requests.includes("/city-phone-action"));
  assert.equal(elements.get("call-name").textContent,"София");
  assert.equal(elements.get("call-header").hidden,false);
  assert.equal(elements.get("screen-header").hidden,true);
  assert.equal(elements.get("call-dock").hidden,false);
  assert.equal(elements.get("call-avatar").children[0].children[0].src,"https://example.test/portrait.webp");
  assert.match(elements.get("call-duration").textContent,/^01:0[5-9]$/);
  assert.equal(elements.get("phone-dialogue").hidden,false);
  assert.equal(elements.get("phone-contacts-section").hidden,true);
  assert.equal(elements.get("phone-recent-section").hidden,true);
  const draft=elements.get("dialogue-draft");draft.value="Как дела?";draft.events.input();
  assert.equal(elements.get("dialogue-send").disabled,false);
  await elements.get("dialogue-send").events.click();await flush();
  assert.ok(requests.includes("/city-phone-message"));
  assert.equal(elements.get("dialogue-messages").children.length,3);
  assert.equal(draft.value,"");
  const callButton=label=>[...elements.get("call-dock").children,...elements.get("phone-live").children.flatMap(row=>row.children.flatMap(el=>el.children))].find(el=>el.textContent.includes(label));
  await callButton("Удержать").events.click();await flush();
  assert.equal(elements.get("call-header").hidden,true);
  assert.equal(elements.get("call-dock").hidden,true);
  assert.equal(elements.get("screen-header").hidden,false);
  assert.equal(elements.get("phone-contacts-section").hidden,false);
  assert.equal(elements.get("phone-recent-section").hidden,false);
  await callButton("Продолжить").events.click();await flush();
  assert.equal(elements.get("call-dock").hidden,false);
  assert.equal(elements.get("phone-contacts-section").hidden,true);
  assert.equal(elements.get("phone-recent-section").hidden,true);
  await callButton("Завершить").events.click();await flush();
  assert.equal(elements.get("call-dock").hidden,true);
  assert.equal(elements.get("screen-header").hidden,false);
  assert.equal(elements.get("phone-contacts-section").hidden,false);
  assert.equal(elements.get("phone-recent-section").hidden,false);
  meetingReady=true;
  elements.get("map-tab").events.click();await flush();
  elements.get("refresh").events.click();await flush();
  const approach=elements.get("visitors").children.flatMap(el=>el.children).find(el=>el.textContent==="Подойти");
  assert.ok(approach);
  await approach.events.click();await flush();
  assert.ok(requests.includes("/city-meet"));
  assert.equal(closed,0,"meeting must not close Mini App");
  assert.equal(elements.get("stories-panel").hidden,false);
  assert.equal(elements.get("story-transcript").hidden,false);
  assert.equal(elements.get("story-transcript-messages").children.length,4);
  assert.equal(elements.get("story-invitations").hidden,false);
  await elements.get("story-invitations").children[0].children.find(el=>el.textContent==="Отклонить").events.click();await flush();
  assert.equal(elements.get("story-invitations").hidden,true);
  elements.get("story-invite-toggle").events.click();
  assert.equal(elements.get("story-invite-people").children.length,1);
  await elements.get("story-invite-people").children[0].events.click();await flush();
  assert.equal(elements.get("story-transcript-roster").children.length,2);
  assert.equal(elements.get("story-transcript-messages").children.length,4);
  assert.equal(closed,0);
  await elements.get("story-transcript-finish").events.click();await flush();
  assert.equal(elements.get("map-panel").hidden,false);
  assert.equal(currentId,"residential");
  elements.get("settings-tab").events.click();
  assert.equal(elements.get("settings-panel").hidden,false);
  cityTime={rate:4,revision:0,pending:false};
  lastSimulatedAt="2026-12-05T12:00:00Z";
  elements.get("refresh").events.click();await flush();
  assert.match(elements.get("city-simulation-status").textContent,/12:00 UTC/);
  await elements.get("clock-skip-6").events.click();
  assert.equal(elements.get("clock-skip-6").disabled,true);
  assert.match(elements.get("city-simulation-status").textContent,/обрабатывает/);
  assert.equal(typeof clockPoll,"function");

  elements.get("calendar").events.click();await flush();
  const previousCalendarReads=requests.filter(path=>path==="/city-calendar").length;
  cityTime={rate:4,revision:1,pending:false};
  lastSimulatedAt="2026-12-05T12:30:00Z";
  clockPoll();await flush();
  assert.equal(clockPoll,null);
  assert.equal(requests.filter(path=>path==="/city-calendar").length,previousCalendarReads+1);
  assert.equal(requests.filter(path=>path==="/city-clock-skip").length,1);
  assert.match(elements.get("city-simulation-status").textContent,/12:30 UTC/);
  assert.equal(elements.get("clock-skip-status").textContent,"Перемотка обработана.");

  elements.get("map-tab").events.click();
  const carPanel = elements.get("city-car-panel");
  carPanel.hidden = true;
  elements.get("city-car-toggle").events.click();
  await flush();
  assert.match(elements.get("city-car-state").textContent, /припаркована/);
  elements.get("city-car-seat").events.click();
  await flush();
  const destination = elements.get("city-car-destination");
  assert.equal(destination.children.at(-1).value, "mall");
  assert.equal(destination.disabled, false);
  destination.value = "mall";
  destination.events.change();
  assert.match(elements.get("city-car-estimate").textContent, /^Парковка: Парковка$/);
  const readsBeforeDrive = requests.filter(path => path === "/city-api").length;
  elements.get("city-car-drive").events.click();
  await flush();
  assert.match(elements.get("city-car-state").textContent, /Прибыли/);
  assert.equal(elements.get("city-car-progress").hidden, true);
  assert.equal(elements.get("city-car-exit").hidden, true);
  assert.equal(requests.filter(path => path === "/city-api").length, readsBeforeDrive + 1);

  operatorAccess=true;
  elements.get("settings-tab").events.click();
  elements.get("refresh").events.click();await flush();
  assert.equal(elements.get("open-operator").hidden,false);
  const operatorReadStart=requests.length;
  elements.get("open-operator").events.click();await flush();
  assert.equal(elements.get("operator-dialog").open,true);
  assert.deepEqual(requests.slice(operatorReadStart),["/city-world-control"]);
  assert.ok(elements.get("operator-rows").children.some(row=>row.children.some(child=>child.textContent==="София")));
  elements.get("operator-tabs").children.find(b=>b.textContent==="Ошибки").events.click();
  assert.ok(elements.get("operator-rows").children.some(row=>row.textContent.includes("недоступен или повреждён")));
  elements.get("operator-close").events.click();
  assert.equal(elements.get("operator-dialog").open,false);
  assert.equal(elements.get("operator-rows").children.length,0);

});
