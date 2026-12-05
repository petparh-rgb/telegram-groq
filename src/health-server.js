import { createServer } from "node:http";

export function createHealthServer(getStatus = () => ({ ready: false }), handleExtra = null) {
  return createServer((request, response) => {
    const path = String(request.url || "").split("?", 1)[0];
    if (handleExtra?.(request, response, path)) return;
    if (request.method !== "GET" || !["/healthz", "/readyz"].includes(path)) {
      response.writeHead(404, { "content-type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ status: "not_found" }));
      return;
    }

    const status = getStatus() || {};
    // /healthz is a liveness probe for Railway rollouts. The process can be
    // healthy before it owns the singleton Telegram polling lease.
    // /readyz is diagnostic readiness only: a standby replica may acquire the
    // lease only after Railway stops the previous poller.
    const ready = Boolean(status.ready);
    const isReadinessProbe = path === "/readyz";
    const healthy = !isReadinessProbe || ready;
    response.writeHead(healthy ? 200 : 503, {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    });
    response.end(JSON.stringify({
      status: healthy ? "ok" : "starting",
      ready,
      sharedWorldScopeEnabled: status.sharedWorldScopeEnabled === true,
    }));
  });
}