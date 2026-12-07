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
