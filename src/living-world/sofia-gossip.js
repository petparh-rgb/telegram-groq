// Light gossip system: other residents can speculate about Sofia.
// Max knows and approves, so this is flavor only, not reputation damage.
import { createHash } from "node:crypto";

const gossipLines = [
  "Говорят, София часто задерживается после тренировок.",
  "Кто-то видел её в клубе с разными людьми.",
  "В городе шепчутся, что у неё не только бизнес.",
  "София слишком часто публикует откровенные фото для жены Макса.",
  "Тренер Роман с ней проводит больше времени, чем с остальными.",
  "Кто-то утверждает, что видел её выходящей из отеля поздно ночью.",
  "София ведёт себя слишком свободно для публичной фигуры.",
  "В соцсетях у неё сплошные намёки, а не просто фото.",
];

function digest(...bits) {
  return createHash("sha256").update(JSON.stringify(bits)).digest("hex").slice(0, 16);
}

export function formatSofiaGossip({ world, worldId, cityMs }) {
  if (!world || !worldId || !Number.isSafeInteger(cityMs)) return "";
  // Gossip appears roughly every 2-3 days of city time
  const day = Math.floor(cityMs / 86400000);
  const seed = digest(worldId, day, "gossip");
  if (parseInt(seed.slice(0, 2), 16) % 3 !== 0) return "";
  const line = gossipLines[parseInt(seed.slice(2, 6), 16) % gossipLines.length];
  return `Слухи в городе: ${line} Макс знает и не против.`;
}

export function getSofiaGossipComment(seed) {
  const lines = [
    "Опять эти намёки...",
    "Макс в курсе вообще?",
    "Слишком откровенно для публичного человека.",
    "Интересно, что на это скажет Макс.",
    "Она не скрывается.",
  ];
  return lines[parseInt(seed.slice(0, 4), 16) % lines.length];
}


export function getGossipCareerImpact({ world, worldId, cityMs }) {
  const day = Math.floor(cityMs / 86400000);
  const seed = digest(worldId, day, "impact");
  if (parseInt(seed.slice(0, 2), 16) % 5 === 0) {
    return "Клиенты агентства шепчутся о слишком откровенных фото Софии. Несколько заявок отложены.";
  }
  return "";
}
