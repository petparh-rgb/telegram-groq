const AI_HORDE_BASE_URL = "https://oai.aihorde.net/v1";

export const AI_HORDE_MODEL_LIST_TIMEOUT_MS = 8_000;
export const AI_HORDE_CHAT_TIMEOUT_MS = 8_000;

export const DEFAULT_AI_HORDE_MODELS = Object.freeze([
  "koboldcpp/G4-MeroMero-26B-A4B-it-uncensored-heretic",
  "koboldcpp/L3-8B-Stheno-v3.2",
  "koboldcpp/Angelic_Eclipse-12B",
  "koboldcpp/debug-L3-8B-Stheno-v3.2-SynthRP-r1_Q5_K_M-650",
]);

let modelCache = null;

function makeError(message, { status, code, headers } = {}) {
  const error = new Error(message);
  if (Number.isInteger(status)) error.status = status;
  if (typeof code === "string") error.code = code.toUpperCase().replace(/[^A-Z0-9_]/g, "_").slice(0, 32);
  if (headers) error.headers = headers;
  return error;
}

async function readJson(response, label) {
  const responseText = await response.text();
  let data;
  try {
    data = JSON.parse(responseText);
  } catch {
    throw makeError(`${label} returned invalid JSON`, {
      status: response.status,
      headers: response.headers,
    });
  }
  if (!response.ok || data?.error) {
    const detail = typeof data?.error === "string"
      ? data.error
      : data?.error?.message || data?.message || `${label} request failed`;
    throw makeError(`${label} request failed (${response.status}): ${String(detail).slice(0, 700)}`, {
      status: response.status,
      code: data?.error?.code || data?.code || `${label}_HTTP_ERROR`,
      headers: response.headers,
    });
  }
  return data;
}

async function getAvailableModels({ apiKey, candidates, fetchImpl, cacheMs, deadline }) {
  const cacheKey = `${apiKey}| ${candidates.join("|")}`;
  if (modelCache?.key === cacheKey && modelCache.expiresAt > Date.now()) {
    return modelCache.models;
  }

  const response = await fetchImpl(`${AI_HORDE_BASE_URL}/models`, {
    method: "GET",
    signal: deadline ? deadline.signal(AI_HORDE_MODEL_LIST_TIMEOUT_MS) : AbortSignal.timeout(AI_HORDE_MODEL_LIST_TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "X-Title": "Memory Atlas Telegram Bot",
    },
  });
  const data = await readJson(response, "AI Horde model list");
  const online = new Set(
    (Array.isArray(data?.data) ? data.data : [])
      .filter((model) => Number(model?.x_horde?.workers) > 0)
      .map((model) => model.id)
      .filter((id) => typeof id === "string" && id)
  );
  const available = candidates.filter((model) => online.has(model)).slice(0, 5);

  modelCache = {
    key: cacheKey,
    models: available,
    expiresAt: Date.now() + Math.max(0, cacheMs),
  };
  return available;
}

export async function requestAiHorde(params, options = {}) {
  const {
    apiKey = "0000000000",
    models = DEFAULT_AI_HORDE_MODELS,
    fetchImpl = globalThis.fetch,
    cacheMs = 5 * 60_000,
    timeoutMs = AI_HORDE_CHAT_TIMEOUT_MS,
    deadline,
  } = options;

  if (typeof fetchImpl !== "function") {
    throw new Error("AI Horde requires a fetch implementation");
  }
  if (!Array.isArray(params?.messages) || !params.messages.length) {
    throw new Error("AI Horde requires a non-empty messages array");
  }

  const key = typeof apiKey === "string" && apiKey.trim()
    ? apiKey.trim()
    : "0000000000";
  const candidates = Array.isArray(models) && models.length
    ? [...new Set(models.map((model) => String(model).trim()).filter(Boolean))]
    : [...DEFAULT_AI_HORDE_MODELS];

  const availableModels = await getAvailableModels({
    apiKey: key,
    candidates,
    fetchImpl,
    cacheMs,
    deadline,
  });
  if (!availableModels.length) {
    throw makeError("AI Horde has no online workers for the configured roleplay models", {
      status: 503,
      code: "AI_HORDE_NO_RP_WORKERS",
    });
  }

  // Stay within the Horde's minimum free allowance: 512 output tokens and
  // approximately 4,000 input tokens. The bot trims older context beforehand.
  const requestedTokens = Number(params.max_tokens) || 512;
  const maxTokens = Math.max(16, Math.min(requestedTokens, 512));
  const temperature = Number(params.temperature);
  const body = {
    models: availableModels,
    messages: params.messages,
    max_tokens: maxTokens,
    temperature: Number.isFinite(temperature)
      ? Math.min(2, Math.max(0, temperature))
      : 0.9,
    horde: {
      context_fit: "truncate_oldest",
      availability_mode: "fail_fast",
      include_reasoning: false,
      // Do not impose a one-kudos estimate cap: it rejects normal story prompts
      // before Horde can apply its anonymous/free allowance. Requests outside
      // that allowance are still rejected by Horde when the key lacks kudos.
    },
  };
  if (Number.isFinite(Number(params.top_p))) {
    body.top_p = Math.min(1, Math.max(0, Number(params.top_p)));
  }

  const response = await fetchImpl(`${AI_HORDE_BASE_URL}/chat/completions`, {
    method: "POST",
    signal: deadline ? deadline.signal(timeoutMs) : AbortSignal.timeout(timeoutMs),
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "X-Title": "Memory Atlas Telegram Bot",
    },
    body: JSON.stringify(body),
  });
  const data = await readJson(response, "AI Horde chat");
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw makeError("AI Horde returned an empty response", {
      status: 502,
      code: "AI_HORDE_EMPTY_RESPONSE",
    });
  }
  return data;
}
