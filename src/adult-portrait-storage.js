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

function legacyPublicObjectPath(value, supabaseUrl) {
  let asset;
  let base;
  try {
    asset = new URL(String(value || ""));
    base = new URL(String(supabaseUrl || ""));
  } catch {
    return null;
  }
  if (asset.origin !== base.origin) return null;
  const prefix = "/storage/v1/object/public/character-portraits/";
  if (!asset.pathname.startsWith(prefix)) return null;
  try {
    const path = decodeURIComponent(asset.pathname.slice(prefix.length));
    if (!path || path.split("/").some((part) => !part || part === "." || part === "..")) return null;
    return path;
  } catch {
    return null;
  }
}

async function storageRequest(fetchImpl, url, apiKey, options = {}) {
  const response = await fetchImpl(url, {
    ...options,
    signal: AbortSignal.timeout(12_000),
    headers: {
      apikey: apiKey,
      Authorization: `Bearer ${apiKey}`,
      ...(options.headers || {}),
    },
  });
  return response;
}

export async function migrateLegacyAdultPortraits(characters, {
  supabaseUrl,
  apiKey,
  updateCharacter,
  fetchImpl = fetch,
} = {}) {
  if (!Array.isArray(characters)) throw new TypeError("characters must be an array");
  if (typeof updateCharacter !== "function") throw new TypeError("updateCharacter callback is required");
  const baseUrl = String(supabaseUrl || "").replace(/\/+$/, "");
  const secret = String(apiKey || "");
  if (!baseUrl || !secret) throw new Error("Supabase storage migration configuration is missing");

  const results = [];
  for (const character of characters) {
    const value = String(character?.portrait_18_url || "").trim();
    if (!value) continue;
    const isAlreadyPrivate = value.startsWith(PRIVATE_PREFIX);
    const sourcePath = isAlreadyPrivate
      ? value.slice(PRIVATE_PREFIX.length)
      : legacyPublicObjectPath(value, baseUrl);
    if (!sourcePath || sourcePath.split("/").some((part) => !part || part === "." || part === "..")) {
      results.push({ characterId: String(character?.id || ""), name: String(character?.name || ""), status: "unsupported_legacy_url" });
      continue;
    }

    try {
      if (isAlreadyPrivate) {
        const privateInfo = await storageRequest(
          fetchImpl,
          `${baseUrl}/storage/v1/object/info/${PRIVATE_BUCKET}/${encodeObjectPath(sourcePath)}`,
          secret,
          { method: "GET" }
        );
        let privateMissing = privateInfo.status === 404;
        if (privateInfo.status === 400) {
          const detail = await privateInfo.text();
          let errorCode = "";
          try { errorCode = JSON.parse(detail)?.code || ""; } catch {}
          if (errorCode === "NoSuchKey") privateMissing = true;
          else throw new Error(`Private portrait verification failed (${privateInfo.status}): ${detail.slice(0, 120)}`);
        } else if (!privateInfo.ok && !privateMissing) {
          const detail = await privateInfo.text();
          throw new Error(`Private portrait verification failed (${privateInfo.status}): ${detail.slice(0, 120)}`);
        }
        if (privateMissing) {
          results.push({ characterId: String(character.id), name: String(character.name || ""), status: "private_object_missing" });
          continue;
        }

        const publicInfo = await storageRequest(
          fetchImpl,
          `${baseUrl}/storage/v1/object/info/character-portraits/${encodeObjectPath(sourcePath)}`,
          secret,
          { method: "GET" }
        );
        let publicMissing = publicInfo.status === 404;
        if (publicInfo.status === 400) {
          const detail = await publicInfo.text();
          let errorCode = "";
          try { errorCode = JSON.parse(detail)?.code || ""; } catch {}
          if (errorCode === "NoSuchKey") publicMissing = true;
          else throw new Error(`Legacy public object check failed (${publicInfo.status}): ${detail.slice(0, 120)}`);
        } else if (!publicInfo.ok && !publicMissing) {
          const detail = await publicInfo.text();
          throw new Error(`Legacy public object check failed (${publicInfo.status}): ${detail.slice(0, 120)}`);
        }
        if (publicMissing) {
          results.push({ characterId: String(character.id), name: String(character.name || ""), status: "already_private" });
          continue;
        }
        const removed = await storageRequest(
          fetchImpl,
          `${baseUrl}/storage/v1/object/character-portraits/${encodeObjectPath(sourcePath)}`,
          secret,
          { method: "DELETE" }
        );
        if (!removed.ok && removed.status !== 404) {
          const detail = await removed.text();
          results.push({
            characterId: String(character.id),
            name: String(character.name || ""),
            status: "migrated_but_public_source_remains",
            detail: detail.slice(0, 120),
          });
        } else {
          results.push({ characterId: String(character.id), name: String(character.name || ""), status: "public_source_removed" });
        }
        continue;
      }

      const destinationPath = sourcePath;
      const encodedPath = encodeObjectPath(destinationPath);
      const destinationInfo = await storageRequest(
        fetchImpl,
        `${baseUrl}/storage/v1/object/info/${PRIVATE_BUCKET}/${encodedPath}`,
        secret,
        { method: "GET" }
      );
      let destinationMissing = destinationInfo.status === 404;
      if (destinationInfo.status === 400) {
        const detail = await destinationInfo.text();
        let errorCode = "";
        try {
          errorCode = JSON.parse(detail)?.code || "";
        } catch {
          // A non-JSON 400 is not a confirmed missing-object response.
        }
        if (errorCode === "NoSuchKey") {
          destinationMissing = true;
        } else {
          throw new Error(`Private destination check failed (${destinationInfo.status}): ${detail.slice(0, 120)}`);
        }
      } else if (!destinationInfo.ok && !destinationMissing) {
        const detail = await destinationInfo.text();
        throw new Error(`Private destination check failed (${destinationInfo.status}): ${detail.slice(0, 120)}`);
      }

      if (destinationMissing) {
        const copied = await storageRequest(fetchImpl, `${baseUrl}/storage/v1/object/copy`, secret, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bucketId: "character-portraits",
            sourceKey: sourcePath,
            destinationBucket: PRIVATE_BUCKET,
            destinationKey: destinationPath,
            copyMetadata: true,
          }),
        });
        if (!copied.ok) {
          const detail = await copied.text();
          throw new Error(`Portrait copy failed (${copied.status}): ${detail.slice(0, 120)}`);
        }
      }

      const verifiedDestination = await storageRequest(
        fetchImpl,
        `${baseUrl}/storage/v1/object/info/${PRIVATE_BUCKET}/${encodedPath}`,
        secret,
        { method: "GET" }
      );
      if (!verifiedDestination.ok) {
        const detail = await verifiedDestination.text();
        throw new Error(`Private destination verification failed (${verifiedDestination.status}): ${detail.slice(0, 120)}`);
      }

      const privateReference = getAdultPortraitStorageReference(destinationPath);
      await updateCharacter(character.id, privateReference);

      const removed = await storageRequest(
        fetchImpl,
        `${baseUrl}/storage/v1/object/character-portraits/${encodeObjectPath(sourcePath)}`,
        secret,
        { method: "DELETE" }
      );
      if (!removed.ok && removed.status !== 404) {
        const detail = await removed.text();
        results.push({
          characterId: String(character.id),
          name: String(character.name || ""),
          status: "migrated_but_public_source_remains",
          detail: detail.slice(0, 120),
        });
        continue;
      }
      results.push({ characterId: String(character.id), name: String(character.name || ""), status: "migrated" });
    } catch (error) {
      results.push({
        characterId: String(character?.id || ""),
        name: String(character?.name || ""),
        status: "failed",
        detail: String(error?.message || "Unknown migration error").slice(0, 180),
      });
    }
  }
  return results;
}
