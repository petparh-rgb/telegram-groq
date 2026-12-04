import { randomUUID } from "node:crypto";

const LEASE_SECONDS = 180;
const HEARTBEAT_MS = 45_000;
const ACQUIRE_TIMEOUT_MS = 240_000;
const RETRY_DELAY_MS = 300;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createChatLock({
  db,
  leaseSeconds = LEASE_SECONDS,
  heartbeatMs = HEARTBEAT_MS,
  acquireTimeoutMs = ACQUIRE_TIMEOUT_MS,
  retryDelayMs = RETRY_DELAY_MS,
}) {
  if (typeof db !== "function") {
    throw new TypeError("createChatLock requires a database function");
  }

  // A waiter must outlive one complete lease: if a replica crashes while
  // holding the lock, another replica can acquire it after the lease expires.
  if (acquireTimeoutMs <= leaseSeconds * 1000) {
    throw new RangeError("Chat lock acquisition timeout must exceed its lease");
  }

  return async function withChatLock(chatId, task) {
    const key = String(chatId);
    const token = randomUUID();
    const deadline = Date.now() + acquireTimeoutMs;
    let acquired = false;
    let heartbeatRunning = false;
    let lockLost = false;
    let lastSuccessfulRenewalAt = 0;
    let heartbeatTimer;

    while (!acquired && Date.now() < deadline) {
      const result = await db("rpc/acquire_bot_chat_lock", {}, "POST", {
        p_chat_id: key,
        p_lock_token: token,
        p_lease_seconds: leaseSeconds,
      });

      acquired = result === true;
      if (!acquired) await sleep(retryDelayMs);
    }

    if (!acquired) {
      throw new Error("Timed out waiting for the distributed chat lock");
    }
    lastSuccessfulRenewalAt = Date.now();

    heartbeatTimer = setInterval(async () => {
      if (heartbeatRunning || lockLost) return;
      heartbeatRunning = true;
      try {
        const renewed = await db("rpc/acquire_bot_chat_lock", {}, "POST", {
          p_chat_id: key,
          p_lock_token: token,
          p_lease_seconds: leaseSeconds,
        });
        if (renewed !== true) {
          lockLost = true;
        } else {
          lastSuccessfulRenewalAt = Date.now();
        }
      } catch {
        // A single transient DB/network error must not invalidate a still-live
        // lease. Retry on the next heartbeat, but stop before the lease can expire.
        const safeLeaseWindowMs = Math.max(1, leaseSeconds * 1000 * 0.75);
        if (Date.now() - lastSuccessfulRenewalAt >= safeLeaseWindowMs) {
          lockLost = true;
        }
      } finally {
        heartbeatRunning = false;
      }
    }, heartbeatMs);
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
