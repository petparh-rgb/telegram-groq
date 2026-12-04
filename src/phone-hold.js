/**
 * Persistent phone-call hold/resume state transitions.
 * The caller is responsible for serializing operations with the chat lock.
 */
export function isPhoneCallExpired(call, status, now = Date.now()) {
  if (status === "held") return false;
  const reference = status === "active"
    ? (call?.lastResumedAt || call?.last_resumed_at || call?.startedAt || call?.started_at)
    : (call?.startedAt || call?.started_at);
  const startedAt = Date.parse(reference || "");
  const ageMs = Number.isFinite(startedAt) ? now - startedAt : Number.POSITIVE_INFINITY;
  const maxAgeMs = status === "ringing" ? 2 * 60 * 1000 : 24 * 60 * 60 * 1000;
  return ageMs > maxAgeMs || ageMs < 0;
}

export function isPhoneCallHandedOffToStory(call) {
  if (call?.storyHandoffStoryId || call?.story_handoff_story_id) return true;
  const context = String(call?.callContext || call?.context || "");
  return /(?:^|\\n)\\[phone_story_handoff:[^\\]]+\\]\\s*$/u.test(context);
}

export function createPhoneHoldManager({ db } = {}) {
  if (typeof db !== "function") {
    throw new TypeError("createPhoneHoldManager requires a db function");
  }

  async function holdCall({ chatId, callId } = {}) {
    if (chatId === undefined || chatId === null || !callId) {
      return { ok: false, reason: "invalid_arguments" };
    }

    const rows = await db("calls", {
      id: "eq." + String(callId),
      chat_id: "eq." + String(chatId),
      status: "eq.active",
      select: "id,chat_id,story_id,caller_id,receiver_id,call_type,status,started_at,held_at,last_resumed_at,context,controls_message_id",
      limit: "1",
    });
    if (!rows?.length) return { ok: false, reason: "active_call_not_found" };

    const updated = await db("calls", {
      id: "eq." + String(callId),
      chat_id: "eq." + String(chatId),
      status: "eq.active",
    }, "PATCH", {
      status: "held",
      held_at: new Date().toISOString(),
    });

    if (!Array.isArray(updated) || !updated.length) {
      return { ok: false, reason: "hold_conflict" };
    }
    return { ok: true, call: updated[0] };
  }

  async function resumeCall({ chatId, callId } = {}) {
    if (chatId === undefined || chatId === null || !callId) {
      return { ok: false, reason: "invalid_arguments" };
    }

    const active = await db("calls", {
      chat_id: "eq." + String(chatId),
      status: "eq.active",
      select: "id",
      limit: "1",
    });
    if (active?.length) return { ok: false, reason: "another_call_is_active" };

    const ringing = await db("calls", {
      chat_id: "eq." + String(chatId),
      status: "eq.ringing",
      select: "id",
      limit: "1",
    });
    if (ringing?.length) return { ok: false, reason: "incoming_call_is_ringing" };

    const held = await db("calls", {
      id: "eq." + String(callId),
      chat_id: "eq." + String(chatId),
      status: "eq.held",
      select: "id,chat_id,story_id,caller_id,receiver_id,call_type,status,started_at,held_at,last_resumed_at,context,controls_message_id",
      limit: "1",
    });
    if (!held?.length) return { ok: false, reason: "held_call_not_found" };

    const updated = await db("calls", {
      id: "eq." + String(callId),
      chat_id: "eq." + String(chatId),
      status: "eq.held",
    }, "PATCH", {
      status: "active",
      last_resumed_at: new Date().toISOString(),
    });

    if (!Array.isArray(updated) || !updated.length) {
      return { ok: false, reason: "resume_conflict" };
    }
    return { ok: true, call: updated[0] };
  }

  async function listHeldCalls(chatId) {
    if (chatId === undefined || chatId === null) return [];
    return db("calls", {
      chat_id: "eq." + String(chatId),
      status: "eq.held",
      select: "id,story_id,caller_id,receiver_id,call_type,started_at,held_at,last_resumed_at,context",
      order: "held_at.desc",
      limit: "20",
    });
  }

  return { holdCall, resumeCall, listHeldCalls };
}
