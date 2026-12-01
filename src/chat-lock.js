import { randomUUID } from "node:crypto";

const LEASE_SECONDS = 180;
const HEARTBEAT_MS = 45_000;
const ACQUIRE_TIMEOUT_MS = 120_000;
const RETRY_DELAY_MS = 300;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createChatLock({ db }) {
  if (typeof db !== "function") {
    throw new TypeError("createChatLock requires a database function");
  }

  return async function withChatLock(chatId, task) {
    const key = String(chatId);
    const token = randomUUID();
    const deadline = Date.now() + ACQUIRE_TIMEOUT_MS;
    let acquired = false;
    let heartbeatRunning = false;
    let lockLost = false;
    let heartbeatTimer;

    while (!acquired && Date.now() < deadline) {
      const result = await db("rpc/acquire_bot_chat_lock", {}, "POST", {
        p_chat_id: key,
        p_lock_token: token,
        p_lease_seconds: LEASE_SECONDS,
      });

      acquired = result === true;
      if (!acquired) await sleep(RETRY_DELAY_MS);
    }

    if (!acquired) {
      throw new Error("Timed out waiting for the distributed chat lock");
    }

    heartbeatTimer = setInterval(async () => {
      if (heartbeatRunning || lockLost) return;
      heartbeatRunning = true;
      try {
        const renewed = await db("rpc/acquire_bot_chat_lock", {}, "POST", {
          p_chat_id: key,
          p_lock_token: token,
          p_lease_seconds: LEASE_SECONDS,
        });
        if (renewed !== true) lockLost = true;
      } catch {
        lockLost = true;
      } finally {
        heartbeatRunning = false;
      }
    }, HEARTBEAT_MS);
    heartbeatTimer.unref?.();

    try {
      const result = await task();
      if (lockLost) {
        throw new Error("The distributed chat lock lease was lost");
      }
      return result;
    } finally {
      clearInterval(heartbeatTimer);
      try {
        await db("rpc/release_bot_chat_lock", {}, "POST", {
          p_chat_id: key,
          p_lock_token: token,
        });
      } catch {
        // The lease expires automatically if release fails.
        console.warn("Distributed chat lock release failed");
      }
    }
  };
}
