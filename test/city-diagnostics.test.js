import test from "node:test";
import assert from "node:assert/strict";
import { runCityDiagnostics } from "../src/city-diagnostics.js";
import { cityView } from "../src/city-navigation.js";

test("isolated diagnostics report success without writing to live city state", async () => {
  const calls = [];
  const report = await runCityDiagnostics({
    readState: async () => { calls.push("state"); return {view:cityView({location_id:"home"}), visitors:[], paused:false}; },
    readJournal: async () => { calls.push("journal"); return []; },
    readSimulationStatus: async () => { calls.push("simulation"); return null; },
  });
  assert.equal(report.ok,true);
  assert.equal(report.checks.length,6);
  assert.deepEqual(calls,["state","journal","simulation"]);
});

test("failed live checks report status without leaking private error messages", async () => {
  const report = await runCityDiagnostics({
    readState: async () => { throw new Error("private diagnostic detail"); },
    readJournal: async () => null,
    readSimulationStatus: async () => "not a timestamp",
  });
  assert.equal(report.ok,false);
  assert.deepEqual(report.checks.filter(x=>!x.ok).map(x=>x.name),[
    "live_city_read","live_journal_read","live_simulation_read",
  ]);
  assert.ok(!JSON.stringify(report).includes("private diagnostic detail"));
});
