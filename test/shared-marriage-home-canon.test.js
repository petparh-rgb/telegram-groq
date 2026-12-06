import test from "node:test";
import assert from "node:assert/strict";
import {getDefaultRelationshipContext,buildRelationshipSettingsContext,buildWorldSimulationRelationshipContext} from "../src/relationship-defaults.js";
test("marriage and shared home are consistent in character and world contexts",()=>{
 for(const ctx of [getDefaultRelationshipContext("София"),buildRelationshipSettingsContext({},"София"),buildWorldSimulationRelationshipContext({})]){
  assert.match(ctx,/Макс — её муж/);
  assert.match(ctx,/одном общем доме, локация home/);
  assert.match(ctx,/не утверждение о текущем присутствии/);
 }
 assert.doesNotMatch(buildRelationshipSettingsContext({},"Роман"),/одном общем доме/);
});