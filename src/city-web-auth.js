import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const CITY_WEB_PAIR_TTL_MS = 5 * 60_000;
export const CITY_WEB_SESSION_TTL_SECONDS = 24 * 60 * 60;
export const CITY_WEB_COOKIE = "__Host-memory-city";
const proofPattern = /^[A-Za-z0-9_-]{43}$/;
const pairHash = proof => createHash("sha256").update(proof).digest("base64url");
const cookieAttributes = "Path=/; Secure; HttpOnly; SameSite=Strict";

function configuredOrigin(value) {
  if (typeof value !== "string" || value.trim() !== value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password &&
      (value === url.origin || value === url.origin + "/") ? url.origin : null;
  } catch {
    return null;
  }
}

function cookieValue(header, name) {
  if (typeof header !== "string" || header.length > 8192) return null;
  const prefix = name + "=";
  const values = header.split(";").map(item => item.trim()).filter(item => item.startsWith(prefix));
  return values.length === 1 ? values[0].slice(prefix.length) : null;
}

export function createCityWebAuth({
  enabled = false, origin: candidateOrigin, botToken, allowedUsers, now = Date.now, pairLimit = 64,
  directAccessHash, directUserId, sessionSecret,
} = {}) {
  const origin = configuredOrigin(candidateOrigin);
  const signingSecret = sessionSecret === undefined ? botToken : sessionSecret;
  if (enabled !== true || !origin || typeof signingSecret !== "string" || !signingSecret ||
    typeof allowedUsers?.has !== "function") return null;
  const key = createHmac("sha256", signingSecret).update("Memory City / browser session / v1\n" + origin).digest();
  const sign = payload => createHmac("sha256", key).update(payload).digest();
  const allowed = id => Number.isSafeInteger(id) && id > 0 && allowedUsers.has(id);
  const links = new Map();
  // Optional high-entropy private access code: only its SHA-256 digest is configured.
  // It can grant the existing shared player identity, never an identity from the request.
  const directDigest = typeof directAccessHash === "string" && proofPattern.test(directAccessHash) &&
    Buffer.from(directAccessHash, "base64url").toString("base64url") === directAccessHash
      ? Buffer.from(directAccessHash, "base64url") : null;

  function issue(id) {
    if (!allowed(id)) return null;
    const issued = now();
    for (const [hash, entry] of links) if (entry.expires <= issued) links.delete(hash);
    if (links.size >= pairLimit) return null;
    const proof = randomBytes(32).toString("base64url");
    links.set(pairHash(proof), { id, expires: issued + CITY_WEB_PAIR_TTL_MS });
    return { path: "/city-web#pair=" + proof, expiresIn: CITY_WEB_PAIR_TTL_MS / 1000 };
  }

  // Consume synchronously before signing and even if the user's grant was revoked.
  function exchange(proof) {
    if (typeof proof !== "string" || !proofPattern.test(proof)) return null;
    const hash = pairHash(proof);
    const entry = links.get(hash);
    const time = now();
    let id;
    if (entry) {
      links.delete(hash);
      if (entry.expires <= time || !allowed(entry.id)) return null;
      id = entry.id;
    } else {
      if (!directDigest || !allowed(directUserId) ||
        !timingSafeEqual(Buffer.from(hash, "base64url"), directDigest)) return null;
      id = directUserId;
    }
    const expires = Math.floor(time / 1000) + CITY_WEB_SESSION_TTL_SECONDS;
    const payload = id + "." + expires + "." + randomBytes(16).toString("base64url");
    const value = payload + "." + sign(payload).toString("base64url");
    return CITY_WEB_COOKIE + "=" + value + "; Max-Age=" + CITY_WEB_SESSION_TTL_SECONDS + "; " + cookieAttributes;
  }

  function identify(cookie) {
    const value = cookieValue(cookie, CITY_WEB_COOKIE);
    const match = /^(\d{1,16})\.(\d{1,15})\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/.exec(value ?? "");
    if (!match) return null;
    const [, id, expires, nonce, mac] = match;
    const time = Math.floor(now() / 1000);
    const expiry = Number(expires);
    if (expiry <= time || expiry > time + CITY_WEB_SESSION_TTL_SECONDS || !allowed(Number(id))) return null;
    const observed = Buffer.from(mac, "base64url");
    return observed.toString("base64url") === mac && timingSafeEqual(observed, sign(id + "." + expires + "." + nonce))
      ? Number(id) : null;
  }

  const sameOrigin = request => request.headers.origin === origin &&
    (request.headers["sec-fetch-site"] === undefined || request.headers["sec-fetch-site"] === "same-origin");
  const browserRequest = request => (request.headers.origin === undefined || request.headers.origin === origin) &&
    (request.headers["sec-fetch-site"] === undefined || request.headers["sec-fetch-site"] === "same-origin");
  return { issue, exchange, identify, sameOrigin, browserRequest,
    clear: CITY_WEB_COOKIE + "=; Max-Age=0; " + cookieAttributes };
}

export async function readCityWebProof(request, maxBytes = 256) {
  if (typeof request.headers["content-type"] !== "string" ||
    !/^application\/json(?:\s*;|$)/i.test(request.headers["content-type"])) return { status: 415 };
  const declared = request.headers["content-length"];
  if (declared !== undefined && (!/^\d+$/.test(declared) || Number(declared) > maxBytes)) return { status: 413 };
  let size = 0;
  let oversized = false;
  const chunks = [];
  for await (const chunk of request.iterator({destroyOnReturn:false})) {
    size += chunk.length;
    if (size > maxBytes) {
      oversized = true;
      // Do not continue consuming arbitrarily long streams. Keep the connection
      // open just long enough for the handler to return its bounded error.
      break;
    }
    chunks.push(chunk);
  }
  if (oversized) return { status: 413 };
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return body && typeof body === "object" && Object.keys(body).length === 1 &&
      typeof body.proof === "string" && proofPattern.test(body.proof)
      ? { status: 200, proof: body.proof } : { status: 400 };
  } catch {
    return { status: 400 };
  }
}
