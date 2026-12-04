import test from "node:test";
import assert from "node:assert/strict";
import { createHealthServer } from "../src/health-server.js";

async function withServer(server, run) {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await run(server.address().port);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test("liveness endpoint stays healthy while the poller is starting", async () => {
  const server = createHealthServer(() => ({ ready: false }));
  await withServer(server, async (port) => {
    const response = await fetch(`http://127.0.0.1:${port}/healthz`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "ok", ready: false, sharedWorldScopeEnabled: false });
  });
});

test("readiness endpoint becomes healthy only after the poller lock is acquired", async () => {
  let ready = false;
  const server = createHealthServer(() => ({ ready }));
  await withServer(server, async (port) => {
    const before = await fetch(`http://127.0.0.1:${port}/readyz`);
    assert.equal(before.status, 503);
    ready = true;
    const after = await fetch(`http://127.0.0.1:${port}/readyz`);
    assert.equal(after.status, 200);
    assert.deepEqual(await after.json(), { status: "ok", ready: true, sharedWorldScopeEnabled: false });
  });
});

test("unknown paths and non-GET methods are not exposed", async () => {
  const server = createHealthServer(() => ({ ready: true }));
  await withServer(server, async (port) => {
    const path = await fetch(`http://127.0.0.1:${port}/`);
    const method = await fetch(`http://127.0.0.1:${port}/healthz`, { method: "POST" });
    assert.equal(path.status, 404);
    assert.equal(method.status, 404);
  });
});

test("health endpoints expose only the shared-world feature state", async () => {
  const server = createHealthServer(() => ({ ready: true, sharedWorldScopeEnabled: true }));
  await withServer(server, async (port) => {
    const response = await fetch(`http://127.0.0.1:${port}/healthz`);
    assert.deepEqual(await response.json(), {
      status: "ok",
      ready: true,
      sharedWorldScopeEnabled: true,
    });
  });
});
