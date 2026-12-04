const PRIVATE_BUCKET = "adult-character-portraits";
const PRIVATE_PREFIX = "private:";

export function getAdultPortraitStorageReference(objectPath) {
  const path = String(objectPath || "").replace(/^\/+/, "");
  if (!path || path.split("/").some((part) => !part || part === "." || part === "..")) {
    throw new Error("Invalid adult portrait object path");
  }
  return PRIVATE_PREFIX + path;
}

function encodeObjectPath(path) {
  return String(path).split("/").map((part) => encodeURIComponent(part)).join("/");
}

export async function createSignedAdultPortraitUrl(value, {
  supabaseUrl,
  apiKey,
  fetchImpl = fetch,
  expiresIn = 3600,
} = {}) {
  const reference = String(value || "").trim();
  if (!reference.startsWith(PRIVATE_PREFIX)) return reference;

  const objectPath = reference.slice(PRIVATE_PREFIX.length);
  if (!objectPath || objectPath.split("/").some((part) => !part || part === "." || part === "..")) {
    throw new Error("Invalid private adult portrait reference");
  }
  const baseUrl = String(supabaseUrl || "").replace(/\/+$/, "");
  const secret = String(apiKey || "");
  if (!baseUrl || !secret) throw new Error("Supabase storage signing configuration is missing");

  const response = await fetchImpl(
    `${baseUrl}/storage/v1/object/sign/${PRIVATE_BUCKET}/${encodeObjectPath(objectPath)}`,
    {
      method: "POST",
      signal: AbortSignal.timeout(12_000),
      headers: {
        apikey: secret,
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ expiresIn }),
    }
  );
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Private adult portrait signing failed (${response.status}): ${detail.slice(0, 160)}`);
  }

  const payload = await response.json();
  const signedUrl = payload?.signedURL || payload?.signedUrl;
  if (typeof signedUrl !== "string" || !signedUrl.trim()) {
    throw new Error("Supabase Storage did not return a signed adult portrait URL");
  }
  if (/^https?:\/\//i.test(signedUrl)) return signedUrl;
  if (signedUrl.startsWith("/storage/v1/")) return baseUrl + signedUrl;
  if (signedUrl.startsWith("/")) return baseUrl + "/storage/v1" + signedUrl;
  return baseUrl + "/storage/v1/" + signedUrl.replace(/^\/+/, "");
}
