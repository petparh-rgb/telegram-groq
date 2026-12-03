/**
 * Draft-only call hold/resume service.
 *
 * This module is intentionally not imported by src/phone.js. It can be wired
 * into the Telegram phone UI in a later, separately reviewed change.
 *
 * A held call remains the same row in public.calls. Its call_messages transcript,
 * story association, participants and original started_at are not copied or reset.
 */
export function createPhoneHoldManager({ db, withChatLock } = {}) {
  if (typeof db !== "function") {
    throw new TypeError("createPhoneHoldManager requires a db function");
  }

  async function inChatLock(chatId, task) {
    const key = String(chatId);
    return typeof withChatLock === "function"
      ? withChatLock(key, task)
      : task();
  }

  async function holdCall({ chatId, callId } = {}) {
    if (chatId === undefined || chatId === null || !callId) {
      return { ok: false, reason: "invalid_arguments" };
    }

    return inChatLock(chatId, async () => {
      const rows = await db("calls", {
        id: "eq." + String(callId),
        chat_id: "eq." + String(chatId),
        status: "eq.active",
        select: "id,chat_id,story_id,caller_id,receiver_id,call_type,status,started_at,context",
        limit: "1",
      });
      const call = rows?.[0];
      if (!call) return { ok: false, reason: "active_call_not_found" };

      const updated = await db("calls", {
        id: "eq." + String(callId),
        chat_id: "eq." + String(chatId),
        status: "eq.active",
      }, "PATCH", { status: "held" });

      if (!Array.isArray(updated) || !updated.length) {
        return { ok: false, reason: "hold_conflict" };
      }

      return { ok: true, call: updated[0] };
    });
  }

  async function resumeCall({ chatId, callId } = {}) {
    if (chatId === undefined || chatId === null || !callId) {
      return { ok: false, reason: "invalid_arguments" };
    }

    return inChatLock(chatId, async () => {
      const active = await db("calls", {
        chat_id: "eq." + String(chatId),
        status: "eq.active",
        select: "id",
        limit: "1",
      });
      if (active?.length) {
        return { ok: false, reason: "another_call_is_active" };
      }

      const held = await db("calls", {
        id: "eq." + String(callId),
        chat_id: "eq." + String(chatId),
        status: "eq.held",
        select: "id,chat_id,story_id,caller_id,receiver_id,call_type,status,started_at,context",
        limit: "1",
      });
      if (!held?.length) return { ok: false, reason: "held_call_not_found" };

      const updated = await db("calls", {
        id: "eq." + String(callId),
        chat_id: "eq." + String(chatId),
        status: "eq.held",
      }, "PATCH", { status: "active", last_resumed_at: new Date().toISOString() });

      if (!Array.isArray(updated) || !updated.length) {
        return { ok: false, reason: "resume_conflict" };
      }

      return { ok: true, call: updated[0] };
    });
  }

  async function listHeldCalls(chatId) {
    if (chatId === undefined || chatId === null) return [];
    return inChatLock(chatId, () => db("calls", {
      chat_id: "eq." + String(chatId),
      status: "eq.held",
      select: "id,story_id,caller_id,receiver_id,call_type,status,started_at,context",
      order: "started_at.desc",
      limit: "20",
    }));
  }

  return { holdCall, resumeCall, listHeldCalls };
}
