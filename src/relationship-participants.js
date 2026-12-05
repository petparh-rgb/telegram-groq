export function getRelationshipParticipantRoster(replies = []) {
  const unique = new Map();
  for (const reply of Array.isArray(replies) ? replies : []) {
    const character = reply?.character;
    if (!character?.id) continue;
    unique.set(String(character.id), character);
  }
  return [...unique.values()];
}
