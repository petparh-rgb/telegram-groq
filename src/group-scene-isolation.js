export function buildIsolatedGroupTurnContext({
  groupPlan = "",
  characterName = "Персонаж",
  priorContributions = [],
} = {}) {
  const prior = (Array.isArray(priorContributions) ? priorContributions : [])
    .map((item) => {
      const name = String(item?.character?.name || "Персонаж").trim();
      const answer = String(item?.answer || "").trim();
      return answer ? `${name}: ${answer}` : "";
    })
    .filter(Boolean);

  return [
    String(groupPlan || "").trim(),
    prior.length
      ? "УЖЕ СОСТОЯВШИЕСЯ ОТКРЫТЫЕ ВКЛАДЫ ЭТОГО ХОДА:\\n" + prior.join("\\n\\n")
      : "",
    "ТВОЙ ИЗОЛИРОВАННЫЙ ВКЛАД: пиши только от лица " + String(characterName || "Персонаж")
      + ". Используй только собственную память и знания этого персонажа. Не раскрывай чужие секреты.",
    "Это часть общей сцены. Учитывай уже показанные публичные вклады, но не придумывай за других персонажей их мысли, реплики или действия.",
  ].filter(Boolean).join("\\n\\n");
}
