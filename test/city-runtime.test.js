import test from "node:test";
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { assertChatLockActive,createChatLock } from "../src/chat-lock.js";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { createCityRuntime } from "../src/living-world/city-runtime.js";
import { cityFocusRequired,cityTimeAt,readCityClock,setCityClockPaused,createCityClock } from "../src/city-clock.js";

const drain=async()=>{ for(let i=0;i<8;i++)await Promise.resolve(); };
const deferred=()=>{let go;return {promise:new Promise(r=>{go=r}),go};};
function harness(job,ready=()=>true){
 let time=0,token=0;const timers=new Map();
 const runtime=createCityRuntime({jobs:{focus:null,routes:null,simulation:null,social:null,invitations:null,...job},
  now:()=>time,ready,setTimer:(cb,wait)=>{const bind=AsyncLocalStorage.snapshot();timers.set(++token,{cb:()=>bind(cb),due:time+wait});return token;},clearTimer:id=>timers.delete(id)});
 const next=async until=>{
  while(true){
   const hit=[...timers].filter(([,t])=>t.due<=until).sort((a,b)=>a[1].due-b[1].due)[0];
   if(!hit)break;
   const [id,t]=hit;timers.delete(id);time=t.due;t.cb();await drain();
  }
  time=until;
 };
 return {runtime,next,timers};
}

test("City supervisor keeps routes and clock recovery alive while narrative is blocked",async()=>{
 const log=[],long=deferred();let sim=0;
 const {runtime,next}=harness({focus:()=>log.push("focus"),routes:()=>log.push("route"),simulation:()=>{sim++;return long.promise;},social:()=>log.push("social")});
 runtime.start();runtime.start();
 await next(70_000);
 assert.ok(log.filter(x=>x==="focus").length>=4);
 assert.ok(log.filter(x=>x==="route").length>=3);
 assert.equal(log.filter(x=>x==="social").length,2);
 assert.equal(sim,1);
 assert.equal(runtime.snapshot().jobs.find(x=>x.id==="simulation").status,"running");
 assert.equal(runtime.snapshot().jobs.find(x=>x.id==="invitations").status,"disabled");
 runtime.wake("simulation");runtime.wake("simulation");
 long.go();await drain();await next(70_000);
 assert.equal(sim,2,"requests during a running pass coalesce into one");
 runtime.stop();
 await next(200_000);
 assert.equal(sim,2);
});

test("City supervisor neither works without the lease nor stops other jobs after errors",async()=>{
 let ready=false,focus=0,routes=0;
 const {runtime,next,timers}=harness({focus:()=>{focus++;throw Error("diagnostic shouldn't contain the original exception");},routes:()=>routes++},()=>ready);
 runtime.start();await next(10_000);assert.equal(focus+routes,0);
 ready=true;await next(45_000);
 assert.equal(focus,2);assert.equal(routes,2);
 assert.equal(runtime.snapshot().jobs.find(x=>x.id==="focus").status,"error");
 runtime.stop();assert.equal(timers.size,0);
});

test("production focus CAS preserves manual pause and active calls, and wakes workers after real recovery",async()=>{
 const bot=await readFile(new URL("../src/bot.js",import.meta.url),"utf8");
 const from=bot.indexOf("async function syncCityFocus("),to=bot.indexOf("async function setStoredActiveStory",from);
 assert.ok(from>=0&&to>from);
 const t=100_000,cityAnchorMs=460_000;
 let calls=0,patches=0,failFirst=false,activity=false;
 const row={world_state:{city_clock:{rate:12,revision:30,paused:true,cityAnchorMs,realAnchorMs:90_000},balance:99},updated_at:new Date(t-200).toISOString()};
 const wakes=[];
 const sync=runInNewContext(bot.slice(from,to)+"\nsyncCityFocus",{
  getWorldIdForChat:async()=>"authorized-world",readCityFocus:async()=>{calls++;return activity;},
  cityFocusRequired,readCityClock,setCityClockPaused,createCityClock,
  Date:class extends Date{static now(){return t;}},
  db:async(table,criteria,method,body)=>{
   assert.equal(criteria.world_id,"eq.authorized-world");
   if(!method)return [row];
   patches++;
   assert.equal(criteria.updated_at,"eq."+row.updated_at);
   if(failFirst){failFirst=false;activity=true;return [];}
   Object.assign(row,body);return [row];
  },
  worldLife:{invalidateWorldContext:()=>{}},
  cityRuntime:{wake:id=>wakes.push(id)},
 });
 row.world_state.city_clock.manualPause=true;
 assert.equal((await sync(123)).paused,true);
 assert.equal(patches,0);
 delete row.world_state.city_clock.manualPause;
 activity=true;
 assert.equal((await sync(123)).paused,true);
 assert.equal(patches,0);
 activity=false;failFirst=true;
 assert.equal((await sync(123)).paused,true,"CAS loss forces an authoritative second read");
 assert.equal(calls,4);assert.equal(patches,1);
 assert.deepEqual(wakes,[]);
 activity=false;
 assert.equal((await sync(123)).changed,true);
 assert.equal(cityTimeAt(row.world_state.city_clock,t).getTime(),cityAnchorMs);
 assert.equal(row.world_state.balance,99);
 assert.deepEqual(wakes,["routes","simulation"]);
});

test("production focus sweeper uses a try-only chat lease and isolates cleanup failure",async()=>{
 const bot=await readFile(new URL("../src/bot.js",import.meta.url),"utf8");
 const from=bot.indexOf("async function cityFocusRepairTick("),to=bot.indexOf("// Only the primary authorized account",from);
 assert.ok(from>=0&&to>from);
 const calls=[];
 const tick=runInNewContext(bot.slice(from,to)+"\ncityFocusRepairTick",{
  pollingReady:true,process:{env:{SHARED_WORLD_SCOPE_ENABLED:"true"}},SHARED_PLAYER_TELEGRAM_ID:123,
  focusInteractionBusy:()=>false,getWorldIdForChat:async()=>"authorized-world",
  readCityClockState:async()=>({world_state:{city_clock:{paused:true}}}),readCityClock:v=>v,
  getStoredActiveStoryState:async()=>{throw Error("transient read");},
  withChatLock:async(id,fn,opts)=>{assert.equal(id,123);assert.equal(opts.tryOnly,true);await fn();},
  phone:{closeIdleCallUnderLock:async()=>{calls.push("call");throw Error("post-completion delivery failure");}},
  syncCityFocus:async()=>calls.push("authoritative recheck"),logSafeError:()=>{},
 });
 await tick();
 assert.deepEqual(calls,["call","authoritative recheck"]);
});

test("closing a City call wakes jobs without inheriting the released chat lease",async()=>{
 const lease=createChatLock({db:async()=>true});
 const owner=new AsyncLocalStorage();
 const observed=[];
 const commit=job=>{assertChatLockActive();observed.push([job,owner.getStore()]);};
 const {runtime,next}=harness({routes:()=>commit("routes"),simulation:()=>commit("simulation")});
 await owner.run("polling-owner",()=>lease("polling",async()=>{
   runtime.start();
   await owner.run("interactive-owner",()=>lease("player",async()=>{
     runtime.wake("routes");
     runtime.wake("simulation");
   }));
   // The focus transition completed and the interactive token is released.
   await next(0);
   assert.deepEqual(observed,[["routes","polling-owner"],["simulation","polling-owner"]]);
   await next(20_000);
   assert.deepEqual(observed.at(-1),["routes","polling-owner"]);
   runtime.stop();
 }));
});
