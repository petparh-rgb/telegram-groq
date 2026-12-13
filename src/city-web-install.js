import { readFileSync } from "node:fs";

const iconSizes = [180, 192, 512];
const iconPath = size => "/city-web/icon-" + size + ".png";
const icons = iconSizes.map(size => ({
  src: iconPath(size), sizes: size + "x" + size, type: "image/png", purpose: "any",
}));

const manifest = {
  id: "/city-web", start_url: "/city-web", scope: "/city-web", display: "standalone",
  name: "Memory AI — Город", short_name: "Город", lang: "ru",
  background_color: "#090710", theme_color: "#130d20", icons,
};

const installAssets = new Map([
  ["/city-web/manifest.webmanifest", {
    bytes: Buffer.from(JSON.stringify(manifest)), contentType: "application/manifest+json; charset=utf-8",
  }],
  ...iconSizes.map(size => [iconPath(size), {
    bytes: readFileSync(new URL("../data/city-web/icon-" + size + ".png", import.meta.url)), contentType: "image/png",
  }]),
]);
export const cityWebInstallAsset = path => installAssets.get(path);

export function readCityPairInput(input, origin) {
  const value = typeof input === "string" ? input.trim() : "";
  if (/^[A-Za-z0-9_-]{43}$/.test(value)) return value;
  if (value.length > 512 || !value.startsWith(origin + "/city-web#pair=")) return null;
  try {
    const url = new URL(value);
    return url.origin === origin && url.pathname === "/city-web" && !url.search &&
      !url.username && !url.password ? /^#pair=([A-Za-z0-9_-]{43})$/.exec(url.hash)?.[1] ?? null : null;
  } catch { return null; }
}
