import test from "node:test";
import assert from "node:assert/strict";
import {createTurnMonitor} from "../src/turn-monitor.js";
test("tracks waiting and processing independently without exposing scope",()=>{
 let at=100;const m=createTurnMonitor({now:()=>at});
 const a=m.begin("owner","telegram"),b=m.begin("owner","mini_app"),other=m.begin("PRIVATE","telegram");
 a.start();at+=61000;
 const s=m.snapshot(["owner"]);
 assert.equal(s.waiting,1);assert.equal(s.processing,1);assert.equal(s.slow,2);
 assert.ok(s.items.every(x=>x.elapsedMs===61000));
 assert.ok(!JSON.stringify(s).includes("owner"));assert.ok(!JSON.stringify(s).includes("PRIVATE"));
 b.start();at+=200;b.start();assert.equal(m.snapshot(["owner"]).items[1].phaseMs,200);
 a.finish();a.finish();assert.equal(m.snapshot(["owner"]).processing,1);
 b.finish();other.finish();assert.equal(m.snapshot(["owner"]).items.length,0);
});
test("bounded monitoring never blocks work and rejects invalid scope",()=>{
 const m=createTurnMonitor({now:()=>1000}),tokens=[];
 for(let i=0;i<257;i++)tokens.push(m.begin("scope","mini_app"));
 assert.equal(m.snapshot(["scope"]).waiting,256);assert.equal(m.snapshot(["scope"]).capacityReached,true);
 tokens[256].start();tokens[256].finish();assert.equal(m.snapshot(["scope"]).waiting,256);
 tokens.forEach(t=>t.finish());assert.equal(m.snapshot(["scope"]).waiting,0);
 assert.equal(m.snapshot(null).status,"unavailable");
});

test("completed timings report bounded percentiles by channel and allowed scope",()=>{
 let at=100;const observations=[];
 const m=createTurnMonitor({now:()=>at,onFinished:t=>observations.push(t)});
 const turn=(scope,channel,wait,process)=>{
  const t=m.begin(scope,channel);at+=wait;t.start();at+=process;t.finish();t.finish();
 };
 turn("owner","telegram",100,900);
 turn("owner","telegram",200,1800);
 turn("owner","mini_app",300,2700);
 turn("PRIVATE_SCOPE","telegram",9999,9999);
 const never=m.begin("owner","telegram");never.finish();
 const snapshot=m.snapshot(["owner"]);
 assert.equal(snapshot.completedTiming.all.count,3);
 assert.deepEqual(snapshot.completedTiming.all.elapsedMs,{p50:2000,p95:3000});
 assert.deepEqual(snapshot.completedTiming.all.waitMs,{p50:200,p95:300});
 assert.deepEqual(snapshot.completedTiming.all.processingMs,{p50:1800,p95:2700});
 assert.equal(snapshot.completedTiming.telegram.count,2);
 assert.equal(snapshot.completedTiming.mini_app.count,1);
 assert.equal(observations.length,4);
 assert.ok(observations.every(x=>!("scope" in x)&&!("at" in x)));
 assert.ok(!JSON.stringify(snapshot).includes("PRIVATE_SCOPE"));
 at+=3600001;
 assert.equal(m.snapshot(["owner"]).completedTiming.all.count,0);
 assert.equal(m.snapshot(["owner"]).completedTiming.all.elapsedMs.p95,null);
});
test("completed sample retention is capped and observer errors do not affect the turn",()=>{
 let at=0;const m=createTurnMonitor({now:()=>at,onFinished(){throw Error("observer failed");}});
 for(let i=0;i<300;i++){
  const t=m.begin("scope","telegram");t.start();at++;t.finish();
 }
 assert.equal(m.snapshot(["scope"]).completedTiming.all.count,256);
 assert.equal(m.snapshot(["scope"]).processing,0);
});

test("foreground work includes queued turns before they obtain the lease",()=>{
 const m=createTurnMonitor({now:()=>0});
 const t=m.begin("owner","mini_app");
 assert.equal(m.hasActive("owner"),true);
 assert.equal(m.hasActive("other"),false);
 assert.equal(m.hasActive(),true);
 t.start();
 assert.equal(m.hasActive("owner"),true);
 t.finish();
 assert.equal(m.hasActive(),false);
});
