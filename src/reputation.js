
// Sofia reputation system
const reputationLevels = {
  0: "неизвестная",
  20: "замечают",
  40: "говорят",
  60: "знают",
  80: "знаменитая шлюха",
  100: "легенда города"
};

export function getReputationLevel(score) {
  const levels = Object.keys(reputationLevels).map(Number).sort((a, b) => b - a);
  for (const level of levels) {
    if (score >= level) return reputationLevels[level];
  }
  return reputationLevels[0];
}

export function updateReputation(current, event) {
  const changes = {
    sex: 5,
    public_sex: 10,
    orgy: 15,
    rumor: 3,
    denial: -10
  };
  return Math.max(0, Math.min(100, current + (changes[event] || 0)));
}

export function formatReputation(score) {
  const level = getReputationLevel(score);
  return `Репутация: ${score}/100 (${level})`;
}
