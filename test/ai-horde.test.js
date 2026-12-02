import test from "node:test";
import assert from "node:assert/strict";
import { AI_HORDE_CHAT_TIMEOUT_MS, AI_HORDE_MODEL_LIST_TIMEOUT_MS, requestAiHorde } from "../src/ai-horde.js";

function jsonResponse(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(),
    text: async () => JSON.stringify(data),
  };
}

test("AI Horde chooses only configured online roleplay models and caps free output", async () => {
  let chatBody;
  const fetchImpl = async (url, options) => {
    if (url.endsWith("/models")) {
      assert.equal(options.headers.Authorization, "Bearer test-key-one");
      return jsonResponse({
        data: [
          { id: "koboldcpp/L3-8B-Stheno-v3.2", x_horde: { workers: 2 } },
          { id: "koboldcpp/Offline", x_horde: { workers: 0 } },
        ],
      });
    }
    chatBody = JSON.parse(options.body);
    return jsonResponse({
      model: "koboldcpp/L3-8B-Stheno-v3.2",
      choices: [{ message: { content: "Ответ персонажа." }, finish_reason: "stop" }],
      x_horde: { worker_id: "worker-1" },
    });
  };

  const result = await requestAiHorde({
    messages: [{ role: "user", content: "Продолжи сцену." }],
    max_tokens: 4096,
    temperature: 0.8,
  }, {
    apiKey: "test-key-one",
    models: ["koboldcpp/L3-8B-Stheno-v3.2", "koboldcpp/Offline"],
    fetchImpl,
    cacheMs: 0,
  });

  assert.equal(result.choices[0].message.content, "Ответ персонажа.");
  assert.deepEqual(chatBody.models, ["koboldcpp/L3-8B-Stheno-v3.2"]);
  assert.equal(chatBody.max_tokens, 512);
  assert.equal(Object.hasOwn(chatBody.horde, "max_kudos"), false);
  assert.equal(chatBody.horde.availability_mode, "fail_fast");
});

test("AI Horde refuses to queue when no configured roleplay model has an online worker", async () => {
  const fetchImpl = async () => jsonResponse({
    data: [{ id: "koboldcpp/L3-8B-Stheno-v3.2", x_horde: { workers: 0 } }],
  });

  await assert.rejects(
    requestAiHorde({
      messages: [{ role: "user", content: "Тест." }],
    }, {
      apiKey: "test-key-two",
      models: ["koboldcpp/L3-8B-Stheno-v3.2"],
      fetchImpl,
      cacheMs: 0,
    }),
    (error) => error.status === 503 && error.code === "AI_HORDE_NO_RP_WORKERS"
  );
});

test("AI Horde propagates provider HTTP errors for the normal fallback chain", async () => {
  const fetchImpl = async (url) => {
    if (url.endsWith("/models")) {
      return jsonResponse({
        data: [{ id: "koboldcpp/L3-8B-Stheno-v3.2", x_horde: { workers: 1 } }],
      });
    }
    return jsonResponse({ error: { code: "queue_unavailable", message: "No available workers" } }, 503);
  };

  await assert.rejects(
    requestAiHorde({
      messages: [{ role: "user", content: "Тест." }],
    }, {
      apiKey: "test-key-three",
      models: ["koboldcpp/L3-8B-Stheno-v3.2"],
      fetchImpl,
      cacheMs: 0,
    }),
    (error) => error.status === 503 && error.code === "QUEUE_UNAVAILABLE"
  );
});


test("AI Horde uses bounded default timeouts", () => {
  assert.equal(AI_HORDE_MODEL_LIST_TIMEOUT_MS, 8_000);
  assert.equal(AI_HORDE_CHAT_TIMEOUT_MS, 30_000);
});
