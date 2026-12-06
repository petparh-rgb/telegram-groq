import test from "node:test";
import assert from "node:assert/strict";
import { buildEverydayMemoryInitiative as build } from "../src/phone-memory-initiative.js";
const memory = "Вчера встретилась с коллегой в кафе.";
test("ordinary opening allows grounded optional initiative", () => {
  for (const transcript of [[], [{speaker_type:"user",content:"Что нового?"}],[{speaker_type:"user",content:"Как прошёл день?"}]]) {
    const rule=build({memory,transcript});
    assert.match(rule,/повседневное событие/);
    assert.match(rule,/уже рассказанное не поднимай/);
    assert.match(rule,/Не раскрывай интимные или чужие приватные события/);
    assert.ok(!rule.includes(memory));
  }
});
test("no initiative without memory, during targeted questions or retry", () => {
  for (const opts of [{memory:" "},{memory,focusedRetry:true},{memory,callContext:"Вопрос о встрече"},{memory,transcript:[{speaker_type:"user",content:"Где ты сейчас?"}]},{memory,transcript:[{speaker_type:"user",content:"Расскажи подробнее"}]},{memory,transcript:[{speaker_type:"assistant",content:"Привет"}]}]) assert.equal(build(opts),"");
});
