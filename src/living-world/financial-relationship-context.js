import {formatSofiaGiftImpact} from "./sofia-gift-impact.js";
import {readFinancialPsychology} from "./financial-psychology.js";

const eventLabels = Object.freeze({
  received_support: "Получена финансовая помощь от",
  paid_request: "Просьбу об оплате выполнил персонаж",
  accepted_gift: "Принят подарок от",
  declined_request: "На просьбу об оплате получен отказ от",
  promise_fulfilled: "Обещание оплатить выполнил персонаж",
});

function displayName(value) {
  const name = String(value ?? "").trim().replace(/\s+/gu, " ");
  return /^[\p{L}\p{M}][\p{L}\p{M}\p{N} ’'\-]{0,47}$/u.test(name) ? name : "";
}

/** One character's bounded firsthand financial history, suitable for their isolated context. */
export function buildFinancialRelationshipContext({world, worldId, character, characters, cityMs, realMs} = {}) {
  if (!world || typeof world !== "object" || Array.isArray(world) || !Array.isArray(characters)) return "";
  const id = String(character?.id ?? "");
  if (!id) return "";
  const roster = new Map();
  for (const member of characters) {
    const memberId = String(member?.id ?? "");
    if (!memberId || roster.has(memberId)) return "";
    roster.set(memberId, member);
  }
  const owner = roster.get(id);
  if (!owner) return "";
  const practicalGifts=formatSofiaGiftImpact({world,worldId,character:owner,cityMs,realMs});
  const data = readFinancialPsychology({
    previous: world.living_world_financial_memory,
    requests: world.living_world_family_requests,
    promises: world.living_world_financial_promises,
    worldId, cityMs, realMs,
    characters: [owner],
  });
  const own = Object.hasOwn(data, id) ? data[id] : null;
  if (!own) return practicalGifts;

  const lines = [];
  for (const event of [...own.memories].reverse()) {
    if (!Object.hasOwn(eventLabels, event.kind)) continue;
    const name = displayName(roster.get(event.subject_id)?.name);
    if (!name) continue;
    const when = event.days_ago === 0 ? "сегодня" : `дней назад: ${event.days_ago}`;
    lines.push(`• ${eventLabels[event.kind]} «${name}» (${when}).`);
    if (lines.length === 4) break;
  }
  // A declined or paid request is not an outstanding promise. Missing
  // request evidence also cannot establish an outstanding promise.
  const unsettled = new Set(own.wishes.filter(item => ["pending", "expired"].includes(item.status)).map(item => item.request_id));
  const openPromises = own.promises.filter(item => unsettled.has(item.request_id));
  if (openPromises.some(item => item.status === "overdue")) {
    lines.push("• По собственной просьбе есть обещание, но оплата к сроку не подтверждена; причина неизвестна.");
  } else if (openPromises.some(item => item.status === "pending")) {
    lines.push("• По собственной просьбе есть обещание, но оплата пока не подтверждена.");
  }
  if (!lines.length) return practicalGifts;

  const profile = own.profile || {};
  const lenses = [];
  if (profile.financial_independence >= 65) lenses.push("Самостоятельность важна: помощь может быть удобной или вызывать неловкость, а не зависимость.");
  if (profile.gift_appreciation >= 65 && own.memories.some(item => item.kind === "accepted_gift")) {
    lenses.push("Уместный подарок может порадовать как знак внимания; цена не определяет реакцию.");
  }
  if (profile.generosity >= 65 && own.memories.some(item => item.kind === "received_support")) {
    lenses.push("В помощи можно увидеть щедрость, если это согласуется с прежними поступками человека.");
  }
  if (!lenses.length) lenses.push("Отклик может быть благодарным, неловким или нейтральным, в зависимости от характера и обстоятельств.");
  return [
    "Личная финансовая память (не общие сведения):",
    ...lines,
    ...lenses,
    practicalGifts,
    "Учитывай только если уместно. Деньги не определяют чувства, влечение, согласие или долг; не раскрывай чужие операции. Отказ не доказывает невыполненное обещание.",
  ].filter(Boolean).join("\n");
}

/** Named slots for the background simulation; never use this in a shared story prompt. */
export function buildFinancialRelationshipContexts({occupiedIds = [], characters, ...args} = {}) {
  if (!Array.isArray(characters) || !Array.isArray(occupiedIds)) return {};
  const blocked = new Set(occupiedIds.map(String));
  const result = {};
  for (const character of characters.slice(0, 100)) {
    const id = String(character?.id ?? "");
    if (blocked.has(id) || !/^[A-Za-z0-9_-]{1,80}$/.test(id) || ["__proto__", "constructor", "prototype"].includes(id)) continue;
    const value = buildFinancialRelationshipContext({...args, characters, character});
    if (value) result[id] = value;
  }
  return result;
}
