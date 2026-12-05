import test from "node:test";
import assert from "node:assert/strict";
import { createSignedAdultPortraitUrl, getAdultPortraitStorageReference } from "../src/adult-portrait-storage.js";

test("adult portrait references are explicit and reject unsafe object paths", () => {
  assert.equal(getAdultPortraitStorageReference("sofia/adult-123.webp"), "private:sofia/adult-123.webp");
  assert.throws(() => getAdultPortraitStorageReference("../secret.png"), /Invalid adult portrait object path/);
  assert.throws(() => getAdultPortraitStorageReference("sofia//secret.png"), /Invalid adult portrait object path/);
});

test("legacy public portraits remain readable while migration is pending", async () => {
  let called = false;
  const url = "https://example.supabase.co/storage/v1/object/public/character-portraits/sofia/adult.png";
  assert.equal(await createSignedAdultPortraitUrl(url, { fetchImpl: async () => { called = true; } }), url);
  assert.equal(called, false);
});

test("private adult portraits are served only through a time-limited signed URL", async () => {
  let request;
  const url = await createSignedAdultPortraitUrl("private:sofia/adult-123.webp", {
    supabaseUrl: "https://example.supabase.co/",
    apiKey: "server-secret",
    expiresIn: 1800,
    fetchImpl: async (input, options) => {
      request = { input, options };
      return { ok: true, json: async () => ({ signedURL: "/object/sign/adult-character-portraits/sofia/adult-123.webp?token=short-lived" }) };
    },
  });
  assert.equal(url, "https://example.supabase.co/storage/v1/object/sign/adult-character-portraits/sofia/adult-123.webp?token=short-lived");
  assert.equal(request.options.method, "POST");
  assert.equal(JSON.parse(request.options.body).expiresIn, 1800);
  assert.equal(request.options.headers.Authorization, "Bearer server-secret");
  assert.doesNotMatch(url, /server-secret/);
});

test("private portrait paths are encoded by segment and invalid references are rejected", async () => {
  let requested;
  await createSignedAdultPortraitUrl("private:sofia/my portrait.webp", {
    supabaseUrl: "https://example.supabase.co",
    apiKey: "secret",
    fetchImpl: async (input) => {
      requested = input;
      return { ok: true, json: async () => ({ signedURL: "/object/sign/file?token=x" }) };
    },
  });
  assert.match(requested, /my%20portrait\.webp/);
  await assert.rejects(
    createSignedAdultPortraitUrl("private:../outside.png", { supabaseUrl: "https://example.supabase.co", apiKey: "secret" }),
    /Invalid private adult portrait reference/
  );
});

test("legacy public adult portraits are copied, database references updated, then public objects deleted", async () => {
  const calls = [];
  const updates = [];
  const responses = [
    { ok: false, status: 404, text: async () => "" },
    { ok: true, status: 200, text: async () => "" },
    { ok: true, status: 200, text: async () => "" },
    { ok: true, status: 200, text: async () => "" },
  ];
  const result = await (await import("../src/adult-portrait-storage.js")).migrateLegacyAdultPortraits([
    {
      id: "sofia",
      name: "София",
      portrait_18_url: "https://example.supabase.co/storage/v1/object/public/character-portraits/sofia/adult.png",
    },
  ], {
    supabaseUrl: "https://example.supabase.co",
    apiKey: "server-secret",
    updateCharacter: async (id, reference) => updates.push([id, reference]),
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return responses.shift();
    },
  });

  assert.deepEqual(result.map((item) => item.status), ["migrated"]);
  assert.deepEqual(updates, [["sofia", "private:sofia/adult.png"]]);
  assert.match(calls[0].url, /object\/info\/adult-character-portraits/);
  assert.equal(calls[1].options.method, "POST");
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    bucketId: "character-portraits",
    sourceKey: "sofia/adult.png",
    destinationBucket: "adult-character-portraits",
    destinationKey: "sofia/adult.png",
    copyMetadata: true,
  });
  assert.equal(calls[2].options.method, "GET", "private destination must be verified before cleanup");
  assert.equal(calls[3].options.method, "DELETE");
});

test("legacy migration leaves public source untouched if copying fails", async () => {
  let updateCalled = false;
  const result = await (await import("../src/adult-portrait-storage.js")).migrateLegacyAdultPortraits([
    {
      id: "sofia",
      name: "София",
      portrait_18_url: "https://example.supabase.co/storage/v1/object/public/character-portraits/sofia/adult.png",
    },
  ], {
    supabaseUrl: "https://example.supabase.co",
    apiKey: "server-secret",
    updateCharacter: async () => { updateCalled = true; },
    fetchImpl: async (_url, options) => options.method === "HEAD"
      ? { ok: false, status: 404, text: async () => "" }
      : { ok: false, status: 500, text: async () => "copy failed" },
  });
  assert.equal(result[0].status, "failed");
  assert.equal(updateCalled, false);
});

test("legacy migration refuses URLs outside the configured public portrait bucket", async () => {
  let called = false;
  const result = await (await import("../src/adult-portrait-storage.js")).migrateLegacyAdultPortraits([
    { id: "sofia", name: "София", portrait_18_url: "https://evil.invalid/private.png" },
  ], {
    supabaseUrl: "https://example.supabase.co",
    apiKey: "server-secret",
    updateCharacter: async () => {},
    fetchImpl: async () => { called = true; },
  });
  assert.equal(result[0].status, "unsupported_legacy_url");
  assert.equal(called, false);
});

test("public-source cleanup can be retried after the database reference is already private", async () => {
  const { migrateLegacyAdultPortraits } = await import("../src/adult-portrait-storage.js");
  let storedReference = "https://example.supabase.co/storage/v1/object/public/character-portraits/sofia/adult.png";
  const firstResponses = [
    { ok: false, status: 404, text: async () => "" },
    { ok: true, status: 200, text: async () => "" },
    { ok: true, status: 200, text: async () => "" },
    { ok: false, status: 500, text: async () => "temporary delete failure" },
  ];
  const first = await migrateLegacyAdultPortraits([
    { id: "sofia", name: "София", portrait_18_url: storedReference },
  ], {
    supabaseUrl: "https://example.supabase.co",
    apiKey: "server-secret",
    updateCharacter: async (_id, reference) => { storedReference = reference; },
    fetchImpl: async () => firstResponses.shift(),
  });
  assert.equal(first[0].status, "migrated_but_public_source_remains");
  assert.equal(storedReference, "private:sofia/adult.png");

  const secondCalls = [];
  const second = await migrateLegacyAdultPortraits([
    { id: "sofia", name: "София", portrait_18_url: storedReference },
  ], {
    supabaseUrl: "https://example.supabase.co",
    apiKey: "server-secret",
    updateCharacter: async () => { throw new Error("private reference should not be rewritten"); },
    fetchImpl: async (url, options) => {
      secondCalls.push({ url, options });
      return options.method === "HEAD"
        ? { ok: true, status: 200, text: async () => "" }
        : { ok: true, status: 200, text: async () => "" };
    },
  });
  assert.equal(second[0].status, "public_source_removed");
  assert.equal(secondCalls.length, 3);
  assert.equal(secondCalls[0].options.method, "GET", "private destination is verified first");
  assert.equal(secondCalls[2].options.method, "DELETE");
});

test("private portrait references with no remaining public object are left unchanged", async () => {
  const { migrateLegacyAdultPortraits } = await import("../src/adult-portrait-storage.js");
  let updateCalled = false;
  const calls = [];
  const result = await migrateLegacyAdultPortraits([
    { id: "sofia", name: "София", portrait_18_url: "private:sofia/adult.png" },
  ], {
    supabaseUrl: "https://example.supabase.co",
    apiKey: "server-secret",
    updateCharacter: async () => { updateCalled = true; },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return calls.length === 1
        ? { ok: true, status: 200, text: async () => "" }
        : { ok: false, status: 404, text: async () => "" };
    },
  });
  assert.equal(result[0].status, "already_private");
  assert.equal(updateCalled, false);
  assert.equal(calls.length, 2, "private destination is verified before checking the public source");
});

test("missing private destination never causes the public portrait to be deleted", async () => {
  const { migrateLegacyAdultPortraits } = await import("../src/adult-portrait-storage.js");
  const calls = [];
  const result = await migrateLegacyAdultPortraits([
    { id: "sofia", name: "София", portrait_18_url: "private:sofia/adult.png" },
  ], {
    supabaseUrl: "https://example.supabase.co",
    apiKey: "server-secret",
    updateCharacter: async () => { throw new Error("private reference must not be rewritten"); },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return { ok: false, status: 404, text: async () => "" };
    },
  });
  assert.equal(result[0].status, "private_object_missing");
  assert.equal(calls.length, 1, "the public source is not inspected or deleted when the private object is absent");
  assert.equal(calls.some((call) => call.options.method === "DELETE"), false);
});
