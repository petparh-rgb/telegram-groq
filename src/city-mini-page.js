export const cityMiniHtml = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Memory AI — Город</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<script defer src="/city-app.js"></script>
<style>
*{box-sizing:border-box}body{margin:0;padding:16px 14px 32px;background:var(--tg-theme-bg-color,#f3f5f2);color:var(--tg-theme-text-color,#202b32);font:15px system-ui,sans-serif}
header{display:flex;justify-content:space-between;align-items:center;gap:12px}h1{font-size:23px;margin:0}small,.muted{color:var(--tg-theme-hint-color,#64748b)}button{font:inherit;border:0;border-radius:12px;padding:12px;background:var(--tg-theme-button-color,#286c91);color:var(--tg-theme-button-text-color,#fff);cursor:pointer}button:disabled{opacity:.5}
#map{display:block;width:100%;height:auto;margin:16px 0;border-radius:20px;background:#dce7dc}#map text{font:600 10px system-ui,sans-serif;fill:#162c37;pointer-events:none}#map g{cursor:pointer}#map g:focus rect{stroke:#1565c0;stroke-width:3}#map rect.node{fill:#fff;stroke:#9eaca4;stroke-width:1.2}#map g.selected rect.node{stroke:#1565c0;stroke-width:3}#map g.current rect.node{fill:#bae6fd;stroke:#0369a1;stroke-width:2}#map line{stroke:#99aca8;stroke-width:5;stroke-linecap:round}
section{padding:16px;background:var(--tg-theme-secondary-bg-color,#fff);border-radius:16px;margin:12px 0}h2{font-size:18px;margin:0 0 8px}p{line-height:1.5;margin:8px 0}#visitors p{margin:6px 0}
</style></head>
<body><header><div><small>MEMORY AI</small><h1>Живой город</h1></div><button id="refresh">Обновить</button></header>
<p id="status" role="status">Подключение к Telegram…</p>
<svg id="map" viewBox="0 0 360 480" role="group" aria-label="Интерактивная карта города"></svg>
<section><h2 id="location">Выберите здание</h2><p id="description"></p><div id="visitors"></div><button id="move" disabled>Перейти</button></section>
<p class="muted">Выберите соседнее здание и нажмите «Перейти». В текущей локации можно подойти к доступному персонажу и продолжить разговор в боте.</p>
<section><h2>Планы и журнал</h2><nav style="display:flex;gap:8px;flex-wrap:wrap"><button id="calendar">📅 Планы</button><button id="journal">📖 Журнал</button></nav><div id="city-list" aria-live="polite"></div></section>
<button id="close">Вернуться в бот</button></body></html>`;

export const cityMiniScript = `
(() => {
  "use strict";
  const app = window.Telegram?.WebApp;
  const byId = id => document.getElementById(id);
  const coords = {
    home:[56,42], residential:[56,125], park:[56,215], waterfront:[56,320],
    center:[180,215], office:[180,42], cafe:[180,125], restaurant:[180,320],
    mall:[304,215], gym:[304,320], reception:[238,426], gymlounge:[304,426]
  };
  const labels = {
    home:["🏠","Дом"], residential:["🏘","Жилой","район"], park:["🌳","Парк"], waterfront:["🌊","Набережная"],
    center:["🏙","Центр"], office:["🏢","Работа"], cafe:["☕","Кафе"], restaurant:["🍽","Ресторан"],
    mall:["🛍","ТЦ"], gym:["🏋","Фитнес"], reception:["🛎","Ресепшен"], gymlounge:["🛋","Отдых"]
  };
  let data, selected, busy = false;
  const ignoredOffers=new Set();
  const svg = (tag, attrs = {}) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg",tag);
    for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,String(value));
    return node;
  };
  function render() {
    const map = byId("map"); map.replaceChildren();
    const seen = new Set();
    for(const loc of data.locations) for(const target of loc.links) {
      const key = [loc.id,target].sort().join("|");
      if(seen.has(key) || !coords[loc.id] || !coords[target]) continue;
      seen.add(key);
      const [x1,y1] = coords[loc.id], [x2,y2] = coords[target];
      map.append(svg("line",{x1,y1,x2,y2}));
    }
    for(const loc of data.locations) {
      if(!coords[loc.id]) continue;
      const [x,y] = coords[loc.id];
      const width = ["reception","gymlounge"].includes(loc.id) ? 61 : 99;
      const group = svg("g",{tabindex:"0",role:"button","aria-label":loc.name,
        "aria-pressed":String(loc.id===selected),class:(loc.id===data.currentId?"current ":"")+(loc.id===selected?"selected":"")});
      group.append(svg("rect",{class:"node",x:x-width/2,y:y-30,width,height:60,rx:11}));
      const label = labels[loc.id] || ["",loc.name];
      for(const [i,line] of label.entries()){
        const t=svg("text",{x,y:y-9+i*13,"text-anchor":"middle"});t.textContent=line;group.append(t);
      }
      const choose=()=>{selected=loc.id;render();};
      group.addEventListener("click",choose);
      group.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();choose();}});
      map.append(group);
    }
    const loc = data.locations.find(item=>item.id===selected);
    byId("location").textContent=loc?.name || "Город";
    byId("description").textContent=(loc?.id===data.currentId?"📍 Сейчас здесь Макс. ":"")+(loc?.description||"");
    const current=data.locations.find(item=>item.id===data.currentId);
    const move=byId("move");
    move.disabled=busy || data.paused || !current?.links.includes(selected);
    move.textContent=data.paused?"Перемещения приостановлены":selected===data.currentId?"Вы уже здесь":current?.links.includes(selected)?"Перейти":"Нет прямого маршрута";
    const panel=byId("visitors");panel.replaceChildren();
    if(loc?.id===data.currentId){
      const offer=data.initiative;
      const offerVisitor=data.visitors.find(v=>v.characterId===offer?.characterId);
      const offerKey=offer?offer.characterId+":"+offer.offerId:"";
      if(!data.paused && offerVisitor && !ignoredOffers.has(offerKey)){
        const invitation=document.createElement("p");invitation.textContent=offerVisitor.name+" хочет поздороваться с Максом.";panel.append(invitation);
        const accept=document.createElement("button");accept.textContent="Поговорить";accept.disabled=busy;
        accept.addEventListener("click",()=>meet(offerVisitor.characterId,offer.offerId));panel.append(accept);
        const ignore=document.createElement("button");ignore.textContent="Не сейчас";ignore.disabled=busy;
        ignore.addEventListener("click",()=>{ignoredOffers.add(offerKey);render();});panel.append(ignore);
      }
      const p=document.createElement("p");p.textContent="По расписанию здесь могут быть:";panel.append(p);
      for(const visitor of data.visitors){
        const row=document.createElement("p");row.textContent=visitor.name+" — "+visitor.activity;panel.append(row);
        if(visitor.characterId && !data.paused){
          const button=document.createElement("button");button.textContent="Подойти: "+visitor.name;button.disabled=busy;
          button.addEventListener("click",()=>meet(visitor.characterId));panel.append(button);
        }
      }
      if(!data.visitors.length){const p=document.createElement("p");p.textContent="Нет доступных встреч по расписанию.";panel.append(p);}
    } else {
      const p=document.createElement("p");p.textContent="Соседние локации: "+(loc?.links||[]).map(id=>data.locations.find(item=>item.id===id)?.name||id).join(", ");panel.append(p);
    }
  }
  async function load(){
    if(!app?.initData){byId("status").textContent="Откройте карту через кнопку в Telegram.";return;}
    if(busy)return;
    busy=true;byId("refresh").disabled=true;byId("move").disabled=true;
    try{
      const response=await fetch("/city-api",{headers:{"X-Telegram-Init-Data":app.initData},cache:"no-store"});
      if(!response.ok)throw new Error(String(response.status));
      data=await response.json();selected=data.currentId;
      byId("status").textContent="Время города (UTC): "+data.clock+(data.paused?" · Активная история":"");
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
      const add=text=>{const p=document.createElement("p");p.textContent=text;panel.append(p);};
      if(kind==="calendar"){
        add("Ближайшие 24 часа (UTC). Предполагаемые планы, не состоявшиеся события.");
        const format=iso=>new Date(iso).toISOString().slice(5,16).replace("T"," ");
        for(const plan of result.plans)add(format(plan.startsAt)+" – "+format(plan.endsAt)+": "+plan.name+" — "+plan.activity+", "+plan.locationName);
        if(!result.plans.length)add("Нет доступных планов.");
      }else{
        add("Последние 15 подтверждённых перемещений (UTC).");
        for(const entry of result.entries)add(entry);
        if(!result.entries.length)add("Перемещений пока нет.");
      }
    }catch(error){if(version===listVersion)panel.textContent=error.message==="401"?"Откройте карту заново через бота.":"Не удалось загрузить список.";}
  }
  byId("calendar").addEventListener("click",()=>loadList("calendar"));
  byId("journal").addEventListener("click",()=>loadList("journal"));
  byId("move").addEventListener("click",move);
  byId("refresh").addEventListener("click",load);
  byId("close").addEventListener("click",()=>app?.close());
  app?.ready();app?.expand();load();
})();
`;
