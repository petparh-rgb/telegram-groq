// Stable identity for a public generated illustration, not proof of an event.
export function groupFrameKey(state, backdrop, people, activity) {
  return JSON.stringify([state.povWorldId, state.view.location.id, state.viewpoint,
    state.light, state.cityTime?.revision ?? null, backdrop.id, backdrop.sha256, activity,
    people.map(person => [person.id, person.portraitUrl])]);
}

export function groupFramePeople(people, validId, maxPeople = 12) {
  if (!Array.isArray(people) || !people.length || people.length > maxPeople ||
    people.some(person => !person || !validId(person.id) || typeof person.portraitUrl !== "string" || !person.portraitUrl.trim()) ||
    new Set(people.map(person => person.id)).size !== people.length) return null;
  return [...people].sort((a,b) => a.id.localeCompare(b.id));
}

export function backdropMatchesLight(backdrop, light) {
  return Boolean(backdrop && (backdrop.light === light || backdrop.light === "any"));
}
