export const cityMiniHtml = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Memory AI — Город</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<script defer src="/city-app.js"></script>
<style>
*{box-sizing:border-box} :root{color-scheme:dark;--bg:#101820;--panel:#192630;--line:#30434d;--text:#f2f5f4;--muted:#a9bcc5;--accent:#65d9ad}
body{margin:0;padding:12px 12px calc(18px + env(safe-area-inset-bottom,0px));background:var(--bg);color:var(--text);font:14px/1.45 system-ui,-apple-system,sans-serif}
main{max-width:560px;margin:auto}header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:2px 2px 12px}h1{font-size:23px;line-height:1.15;margin:1px 0 0;letter-spacing:-.7px}small,.muted{color:var(--muted);font-size:12px}header small{font-weight:750;letter-spacing:1.5px;color:var(--accent);font-size:10px}
button{font:inherit;font-weight:650;border:1px solid transparent;border-radius:11px;padding:10px 12px;min-height:44px;background:var(--accent);color:#11251f;cursor:pointer}button:disabled{opacity:.52;cursor:default}button:focus-visible{outline:2px solid #fff;outline-offset:3px}.secondary,#refresh,#close{background:#23333f;color:var(--text);border-color:#3a4d58}#refresh{min-width:44px;font-size:20px;padding:0 12px}#close{font-size:12px;padding:9px 10px}
.actions{display:flex;gap:7px}.tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:4px;border:1px solid var(--line);border-radius:13px;background:#14212a;margin-bottom:10px}.tabs button{background:transparent;color:var(--muted);min-height:38px;padding:6px;border-radius:9px}.tabs button[aria-selected="true"]{background:#324653;color:#fff}
#status{font-size:12px;color:var(--muted);margin:7px 2px 10px;overflow-wrap:anywhere;min-height:18px}
.map-shell{border:1px solid #3b5055;border-radius:17px;overflow:hidden;background:#1a3335}
#map{display:block;width:100%;height:auto;max-height:47vh;touch-action:manipulation}#map text{font:650 10px system-ui,sans-serif;fill:#edf5ef;pointer-events:none}#map .district{font-size:7px;letter-spacing:1.2px;fill:#9db7ae}#map .road{stroke:#466060;stroke-width:11;stroke-linecap:round}#map .lane{stroke:#a4b8aa;stroke-width:.7;stroke-dasharray:3 5;opacity:.5}#map .route{stroke:#64d7ad;stroke-width:2;stroke-dasharray:4 4;opacity:.9}#map .tile{fill:#294448;stroke:#607b76;stroke-width:1}#map .node{cursor:pointer;outline:none}#map .node.selected .tile,#map .node:focus .tile{stroke:#f5e1a3;stroke-width:2}#map .node.current .tile{fill:#25584d;stroke:#65d9ad;stroke-width:2}#map .building{fill:none;stroke:#dae9db;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round}#map .current .building{stroke:#b6ffe1}#map .pin{fill:#65d9ad;stroke:#132b27;stroke-width:1.5}#map .pintext{fill:#112b24;font-size:7px;font-weight:900}#map .reachable .tile{stroke:#7cae96}#map .current.selected .tile{stroke:#f5e1a3}
.legend{display:flex;gap:12px;align-items:center;padding:8px 10px;background:#15282d;color:#b6c8c3;font-size:10px}.legend i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px;background:var(--accent)}.legend span:nth-child(2) i{background:#f5e1a3}.legend span:nth-child(3) i{border:1px solid #7cae96;background:transparent}
section{padding:13px;background:var(--panel);border:1px solid var(--line);border-radius:15px;margin-top:10px}h2{font-size:17px;letter-spacing:-.3px;line-height:1.25;margin:0 0 5px}p{margin:5px 0;line-height:1.4}#description{color:var(--muted);font-size:12px}#position{color:var(--accent);font-size:11px;font-weight:700;letter-spacing:.3px;margin:0 0 5px}#move{width:100%;margin-top:10px}#move:disabled{background:#283943;color:#b8c8cf;opacity:1}#visitors:empty{display:none}#visitors{margin-top:9px}.person{display:flex;align-items:center;justify-content:space-between;gap:8px;border-top:1px solid var(--line);padding:8px 0}.person div{min-width:0}.person strong{display:block;font-size:13px}.person button{padding:7px 10px;min-height:38px;font-size:12px;flex-shrink:0}.invite{border:1px solid #497a69;background:#203d37;border-radius:11px;padding:10px;margin-bottom:8px}.invite .actions{margin-top:7px}.invite button{flex:1;font-size:12px}.list-note{color:var(--muted);font-size:12px}.entry{padding:10px 0;border-top:1px solid var(--line);font-size:13px} [hidden]{display:none!important}
@media(min-width:500px){#map{max-height:420px}}
</style></head>
<body><main><header><div><small>MEMORY AI / WORLD</small><h1>Живой город</h1></div><div class="actions"><button id="refresh" aria-label="Обновить">↻</button><button id="close">В бот</button></div></header>
<nav class="tabs" role="tablist" aria-label="Разделы города"><button id="map-tab" role="tab" aria-selected="true">Карта</button><button id="calendar" role="tab" aria-selected="false">Планы</button><button id="journal" role="tab" aria-selected="false">Журнал</button></nav>
<p id="status" role="status">Подключение к Telegram…</p>
<div id="map-panel" role="tabpanel" aria-labelledby="map-tab"><div class="map-shell"><svg id="map" viewBox="0 0 360 350" role="group" aria-label="Интерактивная карта города"></svg><div class="legend"><span><i></i>Макс</span><span><i></i>Выбрано</span><span><i></i>Доступный путь</span></div></div>
<section><p id="position">Местоположение уточняется</p><h2 id="location">Выберите место</h2><p id="description"></p><button id="move" disabled>Перейти</button><div id="visitors"></div></section></div>
<div id="list-panel" role="tabpanel" aria-labelledby="calendar" hidden><section><h2 id="list-title">Планы города</h2><div id="city-list" aria-live="polite"></div></section></div>
</main></body></html>`;

export const cityMiniScript = `
(() => {
  "use strict";
  const app = window.Telegram?.WebApp;
  const byId = id => document.getElementById(id);
  const coords = {
    home:[56,40], residential:[56,109], park:[56,182], waterfront:[56,267],
    center:[180,182], office:[180,40], cafe:[180,109], restaurant:[180,267],
    mall:[304,182], gym:[304,267], reception:[238,322], gymlounge:[310,322]
  };
  const labels = {home:"Дом",residential:"Квартал",park:"Парк",waterfront:"Набережная",center:"Центр",office:"Офис",cafe:"Кафе",restaurant:"Ресторан",mall:"ТЦ",gym:"Фитнес",reception:"Ресепшен",gymlounge:"Отдых"};
  const symbols = {
    home:"M-13 0 L0 -13 13 0 M-10 -2 V13 H10 V-2 M-3 13 V5 H3 V13",
    residential:"M-14 12 V-7 H-2 V12 M2 12 V-12 H14 V12 M-10 -3 H-6 M-10 2 H-6 M6 -7 H10 M6 -2 H10 M6 3 H10",
    park:"M-12 8 L-5 -9 2 8 Z M-5 8 V14 M1 5 L8 -11 15 5 Z M8 5 V14",
    waterfront:"M-14 -7 Q-10 -11 -6 -7 T2 -7 T10 -7 T18 -7 M-14 0 Q-10 -4 -6 0 T2 0 T10 0 T18 0 M-14 7 Q-10 3 -6 7 T2 7 T10 7 T18 7",
    center:"M-15 12 V-3 H-5 V12 M-5 12 V-13 H6 V12 M6 12 V-7 H15 V12 M-1 -8 H2 M-1 -3 H2 M-1 2 H2",
    office:"M-11 13 V-13 H11 V13 M-6 -8 H-3 M3 -8 H6 M-6 -2 H-3 M3 -2 H6 M-6 4 H-3 M3 4 H6 M-3 13 V9 H3 V13",
    cafe:"M-11 -7 H7 V4 Q7 11 -2 11 Q-11 11 -11 4 Z M7 -5 H11 Q17 -5 14 2 Q12 6 7 5 M-14 14 H13 M-5 -11 L-3 -15 M2 -11 L4 -15",
    restaurant:"M-13 -13 V-3 Q-13 1 -9 1 V14 M-9 -13 V1 M-5 -13 V-3 Q-5 1 -9 1 M3 14 V-3 Q3 -13 10 -13 V14",
    mall:"M-13 -5 H13 L11 13 H-11 Z M-6 -5 V-8 A6 6 0 0 1 6 -8 V-5",
    gym:"M-15 -4 H-10 V4 H-15 Z M10 -4 H15 V4 H10 Z M-10 -8 H-5 V8 H-10 Z M5 -8 H10 V8 H5 Z M-5 0 H5",
    reception:"M-13 8 H13 M-10 5 A10 10 0 0 1 10 5 Z M0 -5 V-9 M-2 -9 H2",
    gymlounge:"M-14 2 V-5 Q-14 -8 -9 -8 H9 Q14 -8 14 -5 V2 M-14 2 H14 V10 H-14 Z M-11 10 V13 M11 10 V13"
  };
  let data, selected, busy = false;
  const ignoredOffers=new Set();
  const svg = (tag, attrs = {}) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg",tag);
    for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,String(value));
    return node;
  };
  function render() {
    const map=byId("map");map.replaceChildren();
    map.append(svg("rect",{width:360,height:350,fill:"#1d3638"}));
    map.append(svg("path",{d:"M0 217 Q18 234 12 278 Q9 315 0 350 H22 Q38 306 31 272 Q27 240 0 201Z",fill:"#27566a"}));
    for(const [x,y,w,h] of [[91,15,51,53],[222,12,105,67],[94,82,48,62],[222,87,104,55],[94,208,46,40],[222,210,47,37],[91,291,114,42]]){
      map.append(svg("rect",{x,y,width:w,height:h,rx:9,fill:"#254245",stroke:"#365155","stroke-width":.6}));
      for(let dx=6;dx<w-9;dx+=15)map.append(svg("rect",{x:x+dx,y:y+8,width:9,height:Math.max(8,h-16),rx:2,fill:"#365354",opacity:.65}));
    }
    const current=data.locations.find(item=>item.id===data.currentId);
    const seen=new Set(),edges=[];
    for(const loc of data.locations)for(const target of loc.links){
      const key=[loc.id,target].sort().join("|");
      if(seen.has(key)||!coords[loc.id]||!coords[target])continue;
      seen.add(key);
      const [x1,y1]=coords[loc.id],[x2,y2]=coords[target];
      edges.push({x1,y1,x2,y2,reachable:loc.id===data.currentId||target===data.currentId});
    }
    for(const edge of edges){const {reachable,...line}=edge;map.append(svg("line",{...line,class:"road"}));}
    for(const edge of edges){const {reachable,...line}=edge;map.append(svg("line",{...line,class:reachable&&!data.paused?"route":"lane"}));}
    for(const loc of data.locations){
      if(!coords[loc.id])continue;
      const [x,y]=coords[loc.id],compact=["reception","gymlounge"].includes(loc.id);
      const width=compact?62:88,height=compact?44:52;
      const isCurrent=loc.id===data.currentId,reachable=current?.links.includes(loc.id)&&!data.paused;
      const group=svg("g",{tabindex:"0",role:"button","aria-label":loc.name+(isCurrent?", здесь Макс":""),"aria-pressed":String(loc.id===selected),class:"node"+(isCurrent?" current":"")+(loc.id===selected?" selected":"")+(reachable?" reachable":"")});
      group.append(svg("rect",{class:"tile",x:x-width/2,y:y-height/2,width,height,rx:9}));
      group.append(svg("path",{class:"building",d:symbols[loc.id]||symbols.center,transform:"translate("+x+" "+(y-(compact?7:8))+") scale("+(compact?.65:.82)+")"}));
      const t=svg("text",{x,y:y+(compact?15:19),"text-anchor":"middle"});t.textContent=labels[loc.id]||loc.name;group.append(t);
      if(isCurrent){
        group.append(svg("circle",{class:"pin",cx:x+width/2-5,cy:y-height/2+3,r:9}));
        const pin=svg("text",{class:"pintext",x:x+width/2-5,y:y-height/2+5.5,"text-anchor":"middle"});pin.textContent="М";group.append(pin);
      }
      const choose=()=>{if(!busy){selected=loc.id;render();}};
      group.addEventListener("click",choose);
      group.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();choose();}});
      map.append(group);
    }
    const loc=data.locations.find(item=>item.id===selected);
    byId("position").textContent="Макс · "+(current?.name||"Город");
    byId("location").textContent=loc?.name||"Город";
    byId("description").textContent=loc?.description|| (loc?.id===data.currentId?"Текущая локация.":"Выбранная локация.");
    const move=byId("move");
    move.disabled=busy||data.paused||!current?.links.includes(selected);
    move.textContent=busy?"Подождите…":data.paused?"Движение недоступно · вернитесь в бот":selected===data.currentId?"Вы уже здесь":current?.links.includes(selected)?"Перейти · "+loc.name:"Нет прямого пути";
    const panel=byId("visitors");panel.replaceChildren();
    const add=(parent,tag,text,cls)=>{const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;parent.append(el);return el;};
    if(loc?.id===data.currentId){
      const offer=data.initiative,offerVisitor=data.visitors.find(v=>v.characterId===offer?.characterId);
      const offerKey=offer?offer.characterId+":"+offer.offerId:"";
      if(!data.paused&&offerVisitor&&!ignoredOffers.has(offerKey)){
        const invitation=add(panel,"div","","invite");
        add(invitation,"strong",offerVisitor.name+" хочет поговорить");
        const actions=add(invitation,"div","","actions");
        const accept=add(actions,"button","Поговорить");accept.disabled=busy;accept.addEventListener("click",()=>meet(offerVisitor.characterId,offer.offerId));
        const ignore=add(actions,"button","Не сейчас","secondary");ignore.disabled=busy;ignore.addEventListener("click",()=>{ignoredOffers.add(offerKey);render();});
      }
      add(panel,"p",data.visitors.length?"Возможные встречи по расписанию":"Сейчас нет доступных встреч","muted");
      for(const visitor of data.visitors){
        const row=add(panel,"div","","person"),details=add(row,"div","");
        add(details,"strong",visitor.name);add(details,"small",visitor.activity);
        if(visitor.characterId&&!data.paused){const button=add(row,"button","Подойти");button.disabled=busy;button.addEventListener("click",()=>meet(visitor.characterId));}
      }
    }else if(!data.paused){
      add(panel,"p","Соседние места: "+(loc?.links||[]).map(id=>data.locations.find(item=>item.id===id)?.name||id).join(" · "),"muted");
    }
    if(data.paused)add(panel,"p","Сначала завершите активную историю, звонок или настройку в боте. Карта остаётся доступной.","muted");
  }
  async function load(){
    if(!app?.initData){byId("status").textContent="Откройте карту через кнопку в Telegram.";return;}
    if(busy)return;
    busy=true;byId("refresh").disabled=true;byId("move").disabled=true;
    try{
      const response=await fetch("/city-api",{headers:{"X-Telegram-Init-Data":app.initData},cache:"no-store"});
      if(!response.ok)throw new Error(String(response.status));
      data=await response.json();if(!data.locations.some(x=>x.id===selected))selected=data.currentId;
      byId("status").textContent=data.clock+" UTC"+(data.paused?" · Город на паузе":"");
      render();
    }catch(error){byId("status").textContent=error.message==="401"?"Доступ недоступен. Откройте карту заново через бота.":"Не удалось загрузить город.";}
    finally{busy=false;byId("refresh").disabled=false;if(data)render();}
  }
  async function move(){
    if(busy||!data||!app?.initData||data.paused)return;
    const from=data.currentId,to=selected;
    if(!data.locations.find(x=>x.id===from)?.links.includes(to))return;
    busy=true;byId("refresh").disabled=true;byId("move").disabled=true;
    try{
      const response=await fetch("/city-move",{method:"POST",headers:{"X-Telegram-Init-Data":app.initData,"X-City-From":from,"X-City-To":to},cache:"no-store"});
      if(!response.ok&&response.status!==409)throw new Error(String(response.status));
      data=await response.json();selected=data.currentId;
      byId("status").textContent=(data.moved?"Перемещение сохранено. ":"Маршрут недоступен или состояние изменилось. ")+"Время города (UTC): "+data.clock;
    }catch(error){byId("status").textContent=error.message==="401"?"Откройте карту заново через бота.":"Не удалось подтвердить перемещение. Обновите карту.";}
    finally{busy=false;byId("refresh").disabled=false;if(data)render();}
  }
  async function meet(characterId,offerId=null){
    if(busy||!data||!app?.initData||data.paused||selected!==data.currentId)return;
    if(!data.visitors.some(v=>v.characterId===characterId))return;
    busy=true;byId("refresh").disabled=true;render();
    try{
      const response=await fetch("/city-meet",{method:"POST",headers:{"X-Telegram-Init-Data":app.initData,"X-City-Location":data.currentId,"X-City-Character":characterId,...(offerId?{"X-City-Offer":offerId}:{})},cache:"no-store"});
      if(!response.ok&&response.status!==409)throw new Error(String(response.status));
      const result=await response.json();
      byId("status").textContent=result.message||"Встреча недоступна.";
      if(result.opened){
        data.paused=true;data.visitors=[];data.initiative=null;
        if(result.notified)app.close();
        else byId("status").textContent="Встреча открыта. Вернитесь в бот и напишите персонажу.";
      }else{
        const refreshed=await fetch("/city-api",{headers:{"X-Telegram-Init-Data":app.initData},cache:"no-store"});
        if(refreshed.ok){data=await refreshed.json();selected=data.currentId;}
      }
    }catch(error){byId("status").textContent="Не удалось подтвердить встречу. Проверьте активную историю в боте и обновите карту.";}
    finally{busy=false;byId("refresh").disabled=false;if(data)render();}
  }
  let listVersion=0;
  async function loadList(kind){
    if(!app?.initData)return;
    const version=++listVersion;
    const panel=byId("city-list");panel.textContent="Загрузка…";
    try{
      const response=await fetch(kind==="calendar"?"/city-calendar":"/city-journal",{headers:{"X-Telegram-Init-Data":app.initData},cache:"no-store"});
      if(!response.ok)throw new Error(String(response.status));
      const result=await response.json();
      if(version!==listVersion)return;
      panel.replaceChildren();
      const add=(text,note=false)=>{const p=document.createElement("p");p.className=note?"list-note":"entry";p.textContent=text;panel.append(p);};
      if(kind==="calendar"){
        add("Ближайшие 24 часа · UTC. Предполагаемые планы, не состоявшиеся события.",true);
        const format=iso=>new Date(iso).toISOString().slice(5,16).replace("T"," ");
        for(const plan of result.plans)add(format(plan.startsAt)+" – "+format(plan.endsAt)+": "+plan.name+" — "+plan.activity+", "+plan.locationName);
        if(!result.plans.length)add("Нет доступных планов.");
      }else{
        add("Последние 15 подтверждённых перемещений · UTC.",true);
        for(const entry of result.entries)add(entry);
        if(!result.entries.length)add("Перемещений пока нет.");
      }
    }catch(error){if(version===listVersion)panel.textContent=error.message==="401"?"Откройте карту заново через бота.":"Не удалось загрузить список.";}
  }
  let activeTab="map-tab";
  function selectTab(id){
    activeTab=id;
    for(const key of ["map-tab","calendar","journal"])byId(key).setAttribute("aria-selected",String(key===id));
    byId("map-panel").hidden=id!=="map-tab";byId("list-panel").hidden=id==="map-tab";
    if(id!=="map-tab"){byId("list-panel").setAttribute("aria-labelledby",id);byId("list-title").textContent=id==="calendar"?"Планы города":"Журнал перемещений";loadList(id);}
    else{listVersion++;}
  }
  for(const key of ["map-tab","calendar","journal"])byId(key).addEventListener("click",()=>selectTab(key));
  byId("move").addEventListener("click",move);
  byId("refresh").addEventListener("click",()=>activeTab==="map-tab"?load():loadList(activeTab));
  byId("close").addEventListener("click",()=>app?.close());
  app?.ready();app?.expand();load();
})();
`;
