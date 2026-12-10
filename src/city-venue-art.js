import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// Only static fictional interiors belong here: never player data or live scene media.
const definitions = [
  ["gym", "Тренажёрный зал", "Просторный зал с тренажёрами, гантелями и панорамными окнами", 69],
  ["gymshower", "Душевые фитнес-клуба", "Пустая душевая с отдельными кабинками из матового стекла", 73],
  ["homebathroom", "Домашняя ванная и душ", "Домашняя ванная с душевой и тёплой подсветкой", 73],
  ["cityhall", "Городская приёмная", "Светлый зал мэрии с колоннами и стойкой приёмной", 68],
  ["bank", "Клиентский зал", "Банковский зал с зелёным стеклом и латунными стойками", 67],
  ["stripclub", "Сцена и зал", "Пустая сцена с бархатным занавесом и неоновой подсветкой", 69],
  ["stripclubvip", "VIP-зал", "VIP-зал с бархатными диванами, столиками и свободным проходом", 75],
  ["stripclubprivate", "Приватная комната", "Тихая комната для разговора с двумя диванами и отдельной дверью", 78],
  ["stripclubrestroom", "Умывальники", "Общая зона санузла с зеркалами и закрытыми дверями", 74],
];
const assets = new Map();
export const cityVenueArt = Object.freeze(Object.fromEntries(definitions.map(([id, label, alt, floorPercent]) => {
  const bytes = readFileSync(new URL("../data/city-venues/" + id + ".webp", import.meta.url));
  const digest = createHash("sha256").update(bytes).digest("hex").slice(0, 20);
  const src = "/city-venue-art/" + id + "-" + digest + ".webp";
  assets.set(src, bytes);
  return [id, Object.freeze({ src, label, alt, floorPercent })];
})));

export function cityVenueAsset(path) {
  return assets.get(path) ?? null;
}
