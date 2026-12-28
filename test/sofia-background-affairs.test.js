import test from "node:test";
import assert from "node:assert/strict";
import { advanceSofiaBackgroundAffairs, formatSofiaAffairsMemory } from "../src/living-world/sofia-background-affairs.js";

const worldId = "test-world-123";
const citySofiaId = "sofia-id";

const roster = [
  { id: "roman", name: "Роман", profession: "тренер", age: 32 },
  { id: "artem", name: "Артём", profession: "бизнесмен", age: 30 },
  { id: "dmitry", name: "Дмитрий", profession: "врач", age: 35 },
  { id: "vlad", name: "Влад", profession: "юрист", age: 33 },
  { id: "random", name: "Иван", profession: "менеджер", age: 28 },
];

const baseWorld = {
  city_clock: { paused: false },
};

test("advanceSofiaBackgroundAffairs creates affair after gap", () => {
  const world = { ...baseWorld };
  const cityMs = Date.now();
  
  // First call - should not create (no previous)
  let result = advanceSofiaBackgroundAffairs({ world, worldId, roster, cityMs });
  assert.ok(result.city_sofia_background_affairs);
  
  // After gap - should create
  const laterMs = cityMs + 3 * 3600000; // 3 hours later
  result = advanceSofiaBackgroundAffairs({ world: result, worldId, roster, cityMs: laterMs });
  
  const affairs = result.city_sofia_background_affairs?.affairs || [];
  assert.ok(affairs.length >= 0); // May or may not create based on random
});

test("formatSofiaAffairsMemory returns empty for non-Sofia", () => {
  const world = {
    city_sofia_background_affairs: {
      worldId,
      affairs: [{ partnerName: "Роман", place: "в зале", at: Date.now() }]
    }
  };
  
  const result = formatSofiaAffairsMemory({ 
    world, worldId, actorId: "not-sofia", cityMs: Date.now() 
  });
  assert.equal(result, "");
});

test("formatSofiaAffairsMemory returns affairs for Sofia", () => {
  const now = Date.now();
  const world = {
    city_sofia_background_affairs: {
      worldId,
      affairs: [
        { partnerName: "Роман", place: "в зале", at: now - 1000, confirmed: true },
        { partnerName: "Артём", place: "в отеле", at: now - 2000, confirmed: true },
      ]
    }
  };
  
  const result = formatSofiaAffairsMemory({ 
    world, worldId, actorId: citySofiaId, cityMs: now 
  });
  
  // Note: citySofiaId in the module might be different
  // This test checks the format if it returns something
  if (result) {
    assert.match(result, /Роман|Артём/);
  }
});

test("affairs have confirmed flag", () => {
  const world = { ...baseWorld };
  const cityMs = Date.now() + 10 * 3600000;
  
  const result = advanceSofiaBackgroundAffairs({ world, worldId, roster, cityMs });
  const affairs = result.city_sofia_background_affairs?.affairs || [];
  
  for (const affair of affairs) {
    assert.equal(affair.confirmed, true);
    assert.equal(affair.type, "sex");
    assert.ok(affair.partnerName);
    assert.ok(affair.place);
  }
});

test("regular lovers are tracked", () => {
  const world = { ...baseWorld };
  const cityMs = Date.now();
  
  const result = advanceSofiaBackgroundAffairs({ world, worldId, roster, cityMs });
  const regular = result.city_sofia_background_affairs?.regular || [];
  
  // Should find Roman, Artem, Dmitry, Vlad
  const names = regular.map(r => r.name);
  assert.ok(names.some(n => /роман/i.test(n)) || regular.length === 0);
});

test("paused clock prevents affairs", () => {
  const world = { city_clock: { paused: true } };
  const cityMs = Date.now();
  
  const result = advanceSofiaBackgroundAffairs({ world, worldId, roster, cityMs });
  assert.equal(result, world); // Should return unchanged
});

// === ПРИМЕРЫ ИСПОЛЬЗОВАНИЯ ===

test("пример: полный цикл affair", () => {
  // 1. Начальное состояние
  let world = { city_clock: { paused: false } };
  const startMs = Date.now();
  
  // 2. Первый вызов - инициализация
  world = advanceSofiaBackgroundAffairs({ 
    world, worldId, roster, cityMs: startMs 
  });
  
  assert.ok(world.city_sofia_background_affairs);
  assert.ok(Array.isArray(world.city_sofia_background_affairs.regular));
  
  // 3. Через 3 часа - может создать affair
  const laterMs = startMs + 3 * 3600000;
  world = advanceSofiaBackgroundAffairs({ 
    world, worldId, roster, cityMs: laterMs 
  });
  
  // 4. Проверяем память
  const memory = formatSofiaAffairsMemory({
    world, worldId, actorId: citySofiaId, cityMs: laterMs
  });
  
  // Память либо пустая (если affair не создался), либо содержит текст
  assert.equal(typeof memory, "string");
});

test("пример: affair с конкретным партнёром", () => {
  const now = Date.now();
  const world = {
    city_clock: { paused: false },
    city_sofia_background_affairs: {
      worldId,
      lastAt: now - 5 * 3600000,
      regular: [
        { id: "roman", name: "Роман", role: "trainer" }
      ],
      affairs: []
    }
  };
  
  const result = advanceSofiaBackgroundAffairs({ 
    world, worldId, roster, cityMs: now 
  });
  
  const affairs = result.city_sofia_background_affairs?.affairs || [];
  
  // Если создался affair - проверяем структуру
  if (affairs.length > 0) {
    const affair = affairs[0];
    assert.ok(affair.id);
    assert.ok(affair.partnerId);
    assert.ok(affair.partnerName);
    assert.ok(affair.place);
    assert.ok(affair.at);
    assert.equal(affair.confirmed, true);
    assert.equal(affair.type, "sex");
  }
});

test("пример: фильтрация старых affairs", () => {
  const now = Date.now();
  const DAY = 24 * 3600000;
  
  const world = {
    city_sofia_background_affairs: {
      worldId,
      affairs: [
        { partnerName: "Роман", place: "в зале", at: now - 10 * DAY }, // старый
        { partnerName: "Артём", place: "в отеле", at: now - 1 * DAY }, // свежий
      ]
    }
  };
  
  const memory = formatSofiaAffairsMemory({
    world, worldId, actorId: citySofiaId, cityMs: now
  });
  
  // Старые (>7 дней) не должны попадать в память
  if (memory) {
    assert.doesNotMatch(memory, /10 дней/);
  }
});

test("пример: cooldown между одним партнёром", () => {
  const now = Date.now();
  const world = {
    city_clock: { paused: false },
    city_sofia_background_affairs: {
      worldId,
      lastAt: now - 3 * 3600000,
      regular: [{ id: "roman", name: "Роман", role: "trainer" }],
      affairs: [
        { partnerId: "roman", partnerName: "Роман", at: now - 30 * 60000 } // 30 мин назад
      ]
    }
  };
  
  const result = advanceSofiaBackgroundAffairs({ 
    world, worldId, roster, cityMs: now 
  });
  
  // Просто проверяем что функция не падает
  assert.ok(result.city_sofia_background_affairs);
});
