// Only fixed maintenance operations are supported; no arbitrary commands or SQL.
export function createAdminMaintenanceWorker({
  db, isReady, archiveBatch, runExclusive, onError = () => {},
  now = () => new Date(), staleMs = 10 * 60 * 1000,
}) {
  if (typeof runExclusive !== "function") throw new TypeError("Maintenance requires an exclusive lock");
  let busy = false;
  const findJob = async () => {
    const cutoff = new Date(now().getTime() - staleMs).toISOString();
    const rows = await db("bot_admin_jobs", {
      or: "(status.eq.queued,and(status.eq.running,started_at.lt." + cutoff + "))",
      select: "id,operation,story_id,status,started_at",
      order: "created_at.asc,id.asc", limit: "1",
    });
    return rows[0];
  };
  return async function tick() {
    if (busy || !isReady()) return;
    busy = true;
    try {
      // Avoid competing with live chat turns when there is no eligible work.
      if (!await findJob() || !isReady()) return;
      await runExclusive(async () => {
        if (!isReady()) return;
        // Re-read under the same distributed lock used by archive operations.
        const job = await findJob();
        if (!job || !isReady()) return;
        const startedAt = now().toISOString();
        const claim = { id: "eq." + job.id, status: "eq." + job.status };
        if (job.status === "running") claim.started_at = "eq." + job.started_at;
        if (job.status !== "queued" && job.status !== "running") return;
        const claimed = await db("bot_admin_jobs", claim, "PATCH", {
          status: "running", started_at: startedAt, finished_at: null, result: null,
        });
        if (claimed.length !== 1) return;
        let status = "completed";
        let result;
        try {
          if (!["archive_batch", "archive_replay_batch"].includes(job.operation)) throw new Error("Unsupported operation");
          const count = await archiveBatch(job.story_id, job.operation);
          if (!Number.isSafeInteger(count) || count < 0) throw new Error("Invalid count");
          result = { processed: count };
        } catch {
          status = "failed";
          result = { error: "maintenance_failed" };
        }
        const finished = await db("bot_admin_jobs", {
          id: "eq." + job.id, status: "eq.running", started_at: "eq." + startedAt,
        }, "PATCH", { status, result, finished_at: now().toISOString() });
        if (finished.length !== 1) throw new Error("Maintenance completion not confirmed");
      });
    } catch (error) {
      onError(error);
    } finally {
      busy = false;
    }
  };
}
