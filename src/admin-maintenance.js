// Only fixed maintenance operations are supported; no arbitrary commands or SQL.
export function createAdminMaintenanceWorker({ db, isReady, archiveBatch, onError = () => {} }) {
  let busy = false;
  return async function tick() {
    if (busy || !isReady()) return;
    busy = true;
    try {
      const queued = await db("bot_admin_jobs", {
        status: "eq.queued", select: "id,operation,story_id", order: "created_at.asc,id.asc", limit: "1",
      });
      const job = queued[0];
      if (!job || !isReady()) return;
      const claimed = await db("bot_admin_jobs", {
        id: "eq." + job.id, status: "eq.queued",
      }, "PATCH", { status: "running", started_at: new Date().toISOString() });
      if (claimed.length !== 1) return;
      let status = "completed";
      let result;
      try {
        if (job.operation !== "archive_batch") throw new Error("Unsupported operation");
        const count = await archiveBatch(job.story_id);
        if (!Number.isSafeInteger(count) || count < 0) throw new Error("Invalid count");
        result = { processed: count };
      } catch {
        status = "failed";
        result = { error: "maintenance_failed" };
      }
      await db("bot_admin_jobs", { id: "eq." + job.id, status: "eq.running" }, "PATCH", {
        status, result, finished_at: new Date().toISOString(),
      });
    } catch (error) {
      onError(error);
    } finally {
      busy = false;
    }
  };
}
