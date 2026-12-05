import test from "node:test";
import assert from "node:assert/strict";
import { buildIsolatedGroupTurnContext } from "../src/group-scene-isolation.js";

test("isolated character context contains only the shared plan and public prior dialogue", () => {
  const context = buildIsolatedGroupTurnContext({
    groupPlan: "УЧАСТВУЮТ: sofia, anna\nОбщий план сцены.",
    characterName: "Анна",
    priorContributions: [
      { character: { name: "София" }, answer: "София сказала: «Я уже приехала»." },
    ],
  });
  assert.match(context, /УЧАСТВУЮТ: sofia, anna/);
  assert.match(context, /София сказала/);
  assert.match(context, /пиши только от лица Анна/);
  assert.match(context, /Используй только собственную память/);
  assert.match(context, /План координатора — только режиссура текущего хода/);
  assert.match(context, /не считай события других сцен известными автоматически/);
});

test("isolated context does not include another character's private memory fields", () => {
  const context = buildIsolatedGroupTurnContext({
    groupPlan: "Публичная хронология.",
    characterName: "Анна",
    priorContributions: [
      {
        character: { name: "София" },
        answer: "София рассказала, что сегодня была на встрече.",
        privateMemory: "PRIVATE_MEMORY_DO_NOT_COPY",
        privatePhoneContext: "PRIVATE_CALL_DO_NOT_COPY",
      },
    ],
  });
  assert.doesNotMatch(context, /PRIVATE_MEMORY_DO_NOT_COPY|PRIVATE_CALL_DO_NOT_COPY/);
});