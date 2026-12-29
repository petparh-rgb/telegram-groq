
// Simple embedding using hash-based approach (no external API)
// For production, replace with real embedding model

import { createHash } from "node:crypto";

export function simpleEmbedding(text) {
  const hash = createHash("sha256").update(text).digest();
  const embedding = new Array(384);
  for (let i = 0; i < 384; i++) {
    embedding[i] = (hash[i % 32] / 255) * 2 - 1;
  }
  return embedding;
}

export function cosineSimilarity(a, b) {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
