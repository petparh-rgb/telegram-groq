
// Sofia skills system
const skillNames = {
  oral: "минет",
  vaginal: "секс",
  anal: "анал",
  lesbian: "лесби",
  group: "групповой"
};

export function getSkillLevel(score) {
  if (score >= 80) return "эксперт";
  if (score >= 60) return "опытная";
  if (score >= 40) return "умелая";
  if (score >= 20) return "учится";
  return "новичок";
}

export function updateSkill(skills, type, amount = 5) {
  const current = skills[type] || 0;
  return { ...skills, [type]: Math.min(100, current + amount) };
}

export function formatSkills(skills) {
  const parts = [];
  for (const [type, score] of Object.entries(skills)) {
    const name = skillNames[type] || type;
    const level = getSkillLevel(score);
    parts.push(`${name}: ${level}`);
  }
  return parts.length ? "Навыки: " + parts.join(", ") : "";
}

export function getRandomSkill() {
  const types = Object.keys(skillNames);
  return types[Math.floor(Math.random() * types.length)];
}
