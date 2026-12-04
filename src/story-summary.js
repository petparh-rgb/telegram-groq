export function getNextStorySummaryBatch(previousCount, totalCount, batchSize = 200, minimumNewMessages = 10) {
  const total = Math.max(0, Math.floor(Number(totalCount) || 0));
  const previous = Math.min(total, Math.max(0, Math.floor(Number(previousCount) || 0)));
  const size = Math.max(1, Math.floor(Number(batchSize) || 200));
  const threshold = Math.max(1, Math.floor(Number(minimumNewMessages) || 10));
  const remaining = total - previous;
  if (remaining < threshold) return null;
  return {
    offset: previous,
    limit: Math.min(remaining, size),
  };
}
