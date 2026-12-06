import test from "node:test";
import assert from "node:assert/strict";
import { getCityRoutine } from "../src/city-routines.js";
import { buildCityCalendar } from "../src/city-calendar.js";
import { projectCityRelationshipEdges } from "../src/city-relationship-map.js";
import { buildWorldSimulationRoster, createWorldLifeSystem, rankCharacterKnownWorldEvents } from "../src/world-life.js";

const currentNames = ["Алина", "Анна", "Артём", "Виктория", "Влад", "Дарья", "Дмитрий", "Илья", "Роман", "София", "Сюзи"];
const population = size => Array.from({ length: size }, (_, i) => ({
  id: `npc-${i + 1}`,
  name: currentNames[i] ?? `Тестовый житель ${i + 1}`,
  age: 30,
  profession: "Тестовая профессия",
  personality: "Синтетический профиль для проверки размера контекста.",
  goals: "Проверка фонового планирования.",
}));

for (const size of [23, 50]) {
  test(`POP-01: characterize the current city with ${size} registered NPCs`, async t => {
    const now = new Date("2026-12-07T12:00:00Z");
    t.mock.method(Date, "now", () => now.getTime());
    const characters = population(size);
    const story = { id: "story", world_id: "world", title: "Тест города", characters: [characters[0]] };
    let state = { last_simulated_at: "2026-12-07T09:00:00Z", world_state: {} };
    const queries = [];
    const requests = [];
    const system = createWorldLifeSystem({
      db: async (table, _params, method = "GET", body) => {
        queries.push([table, method]);
        if (table === "bot_chat_state") return [{ chat_id: "1", active_story_id: "story" }];
        if (table === "bot_world_states") {
          if (method === "PATCH") state = { ...state, ...body };
          return [state];
        }
        return [];
      },
      groq: { chat: { completions: { create: async request => {
        requests.push(request);
        return { choices: [{ message: { content: '{"events":[],"per_character":{}}' } }] };
      } } } },
      withChatLock: async (_key, task) => task(),
      loadStoryForChat: async () => story,
      loadWorldCharacters: async () => {
        queries.push(["world-roster fixture", "GET"]);
        return characters;
      },
      logger: { log() {}, warn() {}, error() {} },
    });

    assert.equal(new Set(characters.map(character => character.id)).size, size);
    const scheduled = characters.filter(character => getCityRoutine(character, now));
    assert.equal(scheduled.length, 11, "the current calendar has no schedule for newly named NPCs");
    assert.ok(buildCityCalendar(characters, now).every(entry => scheduled.some(character => character.id === entry.characterId)));

    const admitted = buildWorldSimulationRoster(story.characters, characters);
    assert.equal(admitted.length, 9);
    assert.deepEqual(buildWorldSimulationRoster(story.characters, characters.slice().reverse()).map(c => c.id).sort(), admitted.map(c => c.id).sort());
    await system.tick();
    assert.equal(requests.length, 1);
    assert.equal(requests[0].max_tokens, 3200);
    assert.notEqual(state.last_simulated_at, "2026-12-07T09:00:00Z");
    assert.ok(requests[0].messages.some(message => message.content.includes('"id":"npc-11"')));
    assert.ok(requests[0].messages.every(message => !message.content.includes('"id":"npc-12"')));
    t.diagnostic(JSON.stringify({
      population: size,
      scheduled: scheduled.length,
      simulated: admitted.length,
      mockedDbOperations: queries.filter(([table]) => table !== "world-roster fixture").length,
      rosterLoads: queries.filter(([table]) => table === "world-roster fixture").length,
      applicationModelCalls: requests.length,
      promptUtf8Bytes: requests[0].messages.reduce((total, message) => total + Buffer.byteLength(message.content), 0),
      outputTokenLimit: requests[0].max_tokens,
    }));

    const denseEdges = characters.flatMap(a => characters.filter(b => b !== a)
      .map(b => ({ character_id: a.id, target_character_id: b.id, trust: 50 })));
    const publicRoster = characters.map(character => ({ characterId: character.id }));
    const edges = projectCityRelationshipEdges(denseEdges, publicRoster);
    assert.equal(edges.length, Math.min(1000, size * (size - 1)));

    const last = characters.at(-1);
    const event = { description: "Личный факт тестового жителя", known_by: [last.id], occurred_at: now.toISOString(), importance: 3 };
    assert.deepEqual(rankCharacterKnownWorldEvents([event], characters[0].id), []);
    assert.deepEqual(rankCharacterKnownWorldEvents([event], last.id).map(item => item.description), [event.description]);
  });
}
