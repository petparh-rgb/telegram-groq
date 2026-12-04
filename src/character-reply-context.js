const DEFAULTS = Object.freeze({
  memories: [],
  longTermMemories: [],
  privatePhoneContext: "",
  worldLifeContext: "",
  outgoingRelations: [],
  incomingRelations: [],
  archivedFactContext: "",
});

export async function loadCharacterReplyContext(loaders, onOptionalError = () => {}) {
  const entries = Object.entries(loaders || {});
  if (!entries.some(([key]) => key === "history")) {
    throw new Error("Character reply context requires a history loader");
  }

  const settled = await Promise.all(entries.map(async ([key, loader]) => {
    try {
      if (typeof loader !== "function") throw new TypeError("Context loader must be a function");
      return { key, status: "fulfilled", value: await loader() };
    } catch (reason) {
      return { key, status: "rejected", reason };
    }
  }));

  const failedHistory = settled.find((item) => item.key === "history" && item.status === "rejected");
  if (failedHistory) {
    const error = new Error("Required story history could not be loaded", { cause: failedHistory.reason });
    error.code = "REQUIRED_STORY_CONTEXT_UNAVAILABLE";
    error.contextSource = "history";
    throw error;
  }

  const result = { ...DEFAULTS };
  for (const item of settled) {
    if (item.status === "fulfilled") {
      result[item.key] = item.value;
      continue;
    }
    try {
      onOptionalError(item.key, item.reason);
    } catch {
      // Diagnostics must never turn an optional context failure into a failed turn.
    }
  }
  return result;
}
