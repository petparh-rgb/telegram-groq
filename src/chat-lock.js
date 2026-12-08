import { randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { performance } from "node:perf_hooks";

const lockScope = new AsyncLocalStorage();
export function assertChatLockActive() {
  for (const check of lockScope.getStore() || []) check();
}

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
  onTiming,
}) {
  if (typeof db !== "function") {
    throw new TypeError("createChatLock requires a database function");
  }

  // A waiter must outlive one complete lease: if a replica crashes while
  // holding the lock, another replica can acquire it after the lease expires.
  if (acquireTimeoutMs <= leaseSeconds * 1000) {
    throw new RangeError("Chat lock acquisition timeout must exceed its lease");
  }

  // This is only a local contention hint. Every new owner still acquires
  // its distributed token, and replicas remain independent.
  const localOwners = new Map();
  const reportTiming = (timing) => {
    try { if (typeof onTiming === "function") onTiming(timing); } catch { /* telemetry must not affect ownership */ }
  };

  return async function withChatLock(chatId, task, { tryOnly = false } = {}) {
    const waitingSince = performance.now();
    const key = String(chatId);
    const token = randomUUID();
    const deadline = Date.now() + acquireTimeoutMs;
    let acquired = false;
    let heartbeatRequest;
    let closed = false;
    let lockLost = false;
    let lastSuccessfulHeartbeatAt = 0;
    let heartbeatTimer;

    while (!acquired && Date.now() < deadline) {
      const local = localOwners.get(key);
      if (local?.valid()) {
        if (tryOnly) {
          reportTiming({ tryOnly: true, acquired: false, waitMs: Math.round(performance.now() - waitingSince), holdMs: 0 });
          return;
        }
        // Wake immediately after local release, or periodically recheck
        // lease health and the original acquisition deadline.
        await local.wait(Math.min(1000, Math.max(0, deadline - Date.now())));
        continue;
      }
      const result = await db("rpc/acquire_bot_chat_lock", {}, "POST", {
        p_chat_id: key,
        p_lock_token: token,
        p_lease_seconds: leaseSeconds,
      });

      acquired = result === true;
      if (!acquired && tryOnly) {
        reportTiming({ tryOnly: true, acquired: false, waitMs: Math.round(performance.now() - waitingSince), holdMs: 0 });
        return;
      }
      if (!acquired) await sleep(retryDelayMs);
    }

    if (!acquired) {
      reportTiming({ tryOnly, acquired: false, waitMs: Math.round(performance.now() - waitingSince), holdMs: 0 });
      throw new Error("Timed out waiting for the distributed chat lock");
    }
    lastSuccessfulHeartbeatAt = Date.now();
    const acquiredAt = performance.now();
    const localWaiters = new Set();
    const localOwner = {
      valid: () => !lockLost && Date.now() - lastSuccessfulHeartbeatAt < leaseSeconds * 1000,
      wait(ms) {
        return new Promise(resolve => {
          let timer;
          const wake = () => {
            clearTimeout(timer);
            localWaiters.delete(wake);
            resolve();
          };
          localWaiters.add(wake);
          timer = setTimeout(wake, ms);
        });
      }
    };
    localOwners.set(key, localOwner);

    async function renewLease() {
      try {
        const renewed = await db("rpc/acquire_bot_chat_lock", {}, "POST", {
          p_chat_id: key,
          p_lock_token: token,
          p_lease_seconds: leaseSeconds,
        });
        if (renewed !== true) {
          lockLost = true;
        } else {
          lastSuccessfulHeartbeatAt = Date.now();
        }
      } catch {
        // A single transport failure does not prove that the lease was lost.
        // Retry on the next heartbeat, but fail closed if we can no longer
        // confirm ownership before the lease is expected to expire.
        if (Date.now() - lastSuccessfulHeartbeatAt >= leaseSeconds * 1000 - heartbeatMs) {
          lockLost = true;
        }
      }
    }

    heartbeatTimer = setInterval(() => {
      if (closed || heartbeatRequest || lockLost) return;
      heartbeatRequest = renewLease().finally(() => { heartbeatRequest = undefined; });
    }, heartbeatMs);
    heartbeatTimer.unref?.();

    try {
      const check = () => {
        if (closed || lockLost || Date.now() - lastSuccessfulHeartbeatAt >= leaseSeconds * 1000) {
          throw new Error("The distributed chat lock lease was lost");
        }
      };
      const result = await lockScope.run([...(lockScope.getStore() || []), check], task);
      check();
      return result;
    } finally {
      closed = true;
      clearInterval(heartbeatTimer);
      // Do not release the token before an in-flight renewal has settled.
      await heartbeatRequest;
      try {
        await db("rpc/release_bot_chat_lock", {}, "POST", {
          p_chat_id: key,
          p_lock_token: token,
        });
      } catch {
        // The lease expires automatically if release fails.
        console.warn("Distributed chat lock release failed");
      }
      if (localOwners.get(key) === localOwner) localOwners.delete(key);
      for (const wake of localWaiters) wake();
      reportTiming({ tryOnly, acquired: true, waitMs: Math.round(acquiredAt - waitingSince), holdMs: Math.round(performance.now() - acquiredAt) });
    }
  };
}
