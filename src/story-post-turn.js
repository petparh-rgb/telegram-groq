// Scene reconstruction and relationship persistence depend on the same saved
// dialogue, not on each other's output. Keep at most two branches in flight.
// Wait for both, even if one rejects: the caller's chat lease must remain held.
export async function runStoryPostTurn({
  updateScene, updatePairRelations, updatePlayerRelations,
  now = Date.now, onTiming = () => {},
}) {
  const started = now();
  const timings = {};
  async function measure(name, task) {
    const start = now();
    try {
      return await task();
    } finally {
      timings[name + "Ms"] = Math.max(0, now() - start);
    }
  }
  const [scene, relationships] = await Promise.allSettled([
    measure("scene", updateScene),
    (async () => {
      const pair = await measure("pairRelations", updatePairRelations);
      const player = await measure("playerRelations", updatePlayerRelations);
      return pair === true && player === true;
    })(),
  ]);
  onTiming({ ...timings, totalMs: Math.max(0, now() - started) });
  if (scene.status === "rejected") throw scene.reason;
  if (relationships.status === "rejected") throw relationships.reason;
  return relationships.value;
}
