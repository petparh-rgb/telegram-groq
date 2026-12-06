import test from "node:test";
import assert from "node:assert/strict";
import { cityGroupRoster, createCityGroupFrames } from "../src/city-group-frames.js";

const id = value => "00000000-0000-4000-8000-" + String(value).padStart(12, "0");
const time = Date.parse("2026-12-06T16:00:00Z");
const worldId = id(20);
const png = Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
const art = { id: id(90), worldId, approved: true, locationId: "parkalley", kind: "environment",
  objectKey: "scenes/" + id(90) + ".png", sha256: "a".repeat(64), characterIds: [],
  action: "environment", viewpoint: "standing", light: "day" };
const group = [1, 2, 3].map(n => ({ id: id(n), portraitUrl: "https://example.test/" + n }));
const state = { povWorldId: worldId, viewpoint: "standing", light: "day", groupPeople: group,
  view: { location: { id: "parkalley" }, positionUpdatedAt: new Date(time).toISOString() } };
const flush = () => new Promise(resolve => setImmediate(resolve));

test("the roster contains all fresh registered observations and ignores private or stale ones", () => {
  const members = [...group, { id: id(4) }, { id: id(5) }];
  const observed = (location, at = time) => ({ public_location_id: location, public_location_at: new Date(at).toISOString() });
  const result = cityGroupRoster({ per_character: {
    [id(3)]: observed("parkalley"), [id(1)]: observed("parkalley"), [id(2)]: observed("parkalley"),
    [id(4)]: observed("parkrestroom"), [id(5)]: observed("parkalley", time - 3 * 3600000),
    [id(6)]: observed("parkalley"),
  } }, members.map(person => ({ id: person.id, portrait_url: person.portraitUrl })), new Date(time));
  assert.deepEqual([...result], [["parkalley", group]]);
});

test("prewarm passes the exact complete group and prevents an old group from being served", async () => {
  const references = [];
  const service = createCityGroupFrames({
    storage: { readScene: async () => ({ bytes: png }) },
    loadAssets: async () => [art],
    readPortrait: async url => ({ bytes: png, url }),
    generate: async (prompt, images) => { references.push([prompt, images]); return png; },
    now: () => time, newId: () => id(100 + references.length),
  });

  await service.prewarm({ worldId, groups: new Map([["parkalley", group]]), light: "day" });
  await flush();
  assert.match(references[0][0], /exactly 3 fictional adults/);
  assert.deepEqual(references[0][1].slice(1).map(image => image.url), group.map(person => person.portraitUrl));
  assert.equal(service.current(state, [art]).frame.id, id(101));
  assert.equal(service.current(state, [art]).frame.id, id(101));
  assert.equal(references.length, 1);

  const changed = { ...state, groupPeople: group.slice(0, 2) };
  assert.deepEqual(service.current(changed, [art]), { frame: null, pending: true });
  assert.equal(service.current({ ...state, groupPeople: [group[0], { ...group[1], portraitUrl: null }] }, [art]), null);
  assert.equal(service.current({ ...state, paused: true }, [art]), null);
  await flush();
  assert.equal(service.current(changed, [art]).frame.id, id(102));
});

test("group images do not use a wrong-light backdrop or duplicate character references", async () => {
  const service = createCityGroupFrames({
    storage:{readScene:async()=>({bytes:png})},loadAssets:async()=>[art],
    readPortrait:async()=>({bytes:png}),generate:async()=>png,now:()=>time,
  });
  assert.equal(service.current({...state,light:"night"},[art]),null);
  assert.equal(service.current({...state,groupPeople:[group[0],group[0]]},[art]),null);
});
test("group image cache is scoped to the virtual clock revision", async () => {
  let count=0;
  const service=createCityGroupFrames({storage:{readScene:async()=>({bytes:png})},
    loadAssets:async()=>[art],readPortrait:async()=>({bytes:png}),generate:async()=>{count++;return png;},
    now:()=>time,newId:()=>id(100+count)});
  service.current({...state,cityTime:{revision:1}},[art]);
  await flush();
  assert.equal(service.current({...state,cityTime:{revision:1}},[art]).frame.id,id(101));
  assert.deepEqual(service.current({...state,cityTime:{revision:2}},[art]),{frame:null,pending:true});
  await flush();
  assert.equal(service.current({...state,cityTime:{revision:2}},[art]).frame.id,id(102));
});
