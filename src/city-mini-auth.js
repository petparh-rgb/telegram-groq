import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyCityInitData(initData, botToken, allowedUsers, now = Date.now()) {
  if (typeof initData !== "string" || !initData || initData.length > 8192 || !botToken) return null;
  try {
    const params = new URLSearchParams(initData);
    const entries = [...params.entries()];
    if (new Set(entries.map(([key]) => key)).size !== entries.length) return null;
    const hash = params.get("hash");
    if (!/^[a-f0-9]{64}$/i.test(hash || "")) return null;
    params.delete("hash");
    const check = [...params.entries()].sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([key,value]) => key + "=" + value).join("\n");
    const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
    const expected = createHmac("sha256", secret).update(check).digest();
    if (!timingSafeEqual(expected, Buffer.from(hash, "hex"))) return null;
    const authDate = params.get("auth_date");
    if (!/^\d+$/.test(authDate || "")) return null;
    const age = Math.floor(now / 1000) - Number(authDate);
    if (!Number.isFinite(age) || age < -30 || age > 3600) return null;
    const user = JSON.parse(params.get("user") || "null");
    if (!Number.isSafeInteger(user?.id) || !allowedUsers?.has(user.id)) return null;
    return user.id;
  } catch {
    return null;
  }
}
