import test from "node:test";
import assert from "node:assert/strict";
import { getResidentScheduleSlot, planResidentImport, readWorldResidents } from "../src/city-resident-catalog.js";

const worldId = "10000000-0000-4000-8000-000000000001";
const otherWorld = "10000000-0000-4000-8000-000000000002";
const id = index => `20000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
const schedule = [{ day: 1, startMinute: 540, endMinute: 720, locationId: "gymweights", activity: "Тренировка" }];
const entry = (index, mode = "new") => ({
  profileKey: `resident-${index}`, approved: true, mode, schedule,
  profile: { id: id(index), name: `Тестовый житель ${index}`, age: 30, profession: "Тренер" },
});

for (const size of [23, 50]) {
  test(`preview and replay preserve resident IDs for ${size} NPCs`, () => {
    const existing = Array.from({ length: 11 }, (_, i) => ({
      ...entry(i + 1).profile,
      portrait_url: null,
      backstory: `Существующая биография ${i + 1}`,
    }));
    const manifest = Array.from({ length: size }, (_, i) => entry(i + 1, i < existing.length ? "existing" : "new"));
    const snapshot = { worldId, characters: existing, memberships: [], approvedProfiles: manifest };
    const plan = planResidentImport(snapshot);
    assert.deepEqual(existing.map(x => x.id), manifest.slice(0, 11).map(x => x.profile.id));
    assert.equal(plan.createProfiles.length, size - existing.length);
    assert.equal(plan.addMemberships.length, size);
    assert.equal(snapshot.memberships.length, 0);

    const profiles = [...existing, ...plan.createProfiles];
    const memberships = [...plan.addMemberships, { ...plan.addMemberships[0], worldId: otherWorld }];
    const residents = readWorldResidents(worldId, profiles, memberships);
    assert.equal(residents.length, size);
    assert.equal(readWorldResidents(otherWorld, profiles, memberships).length, 1);
    assert.equal(residents[0].profile.backstory, "Существующая биография 1");
    assert.equal(residents[0].profile.portrait_url, null);
    assert.equal(getResidentScheduleSlot(residents.at(-1), new Date("2026-12-07T10:00:00Z"))?.locationId, "gymweights");
    assert.equal(getResidentScheduleSlot(residents.at(-1), new Date("2026-12-07T12:00:00Z")), null);

    const renamedManifest = manifest.map(row => ({ ...row, profile: { ...row.profile, name: "Изменённый черновик" } }));
    const retry = planResidentImport({ ...snapshot, characters: profiles, memberships, approvedProfiles: renamedManifest });
    assert.deepEqual(retry, { createProfiles: [], addMemberships: [], unchanged: manifest.map(row => row.profile.id) });
    assert.equal(profiles[0].name, "Тестовый житель 1");
  });
}

test("unapproved, conflicting, unknown and private profiles are rejected before writes", () => {
  const roman = { ...entry(1).profile, name: "Роман" };
  const draft = entry(2);
  const snapshot = { worldId, characters: [roman], memberships: [] };
  const preview = approvedProfiles => planResidentImport({ ...snapshot, approvedProfiles });
  assert.throws(() => preview([{ ...draft, approved: false }]), /unapproved/);
  assert.throws(() => preview([{ ...draft, profile: { ...draft.profile, name: "  РОМАН " } }]), /explicit existing ID/);
  assert.throws(() => preview([{ ...draft, mode: "existing" }]), /not found/);
  assert.throws(() => preview([{ ...draft, profile: { ...draft.profile, age: 17 } }]), /adult/);
  assert.throws(() => preview([{ ...draft, schedule: [{ ...schedule[0], locationId: "gymchanging" }] }]), /schedule slot/);
  assert.throws(() => preview([{ ...draft, schedule: [...schedule, { ...schedule[0], startMinute: 600 }] }]), /Overlapping/);
  assert.throws(() => preview([draft, draft]), /Duplicate/);
  assert.equal(snapshot.memberships.length, 0);
});
