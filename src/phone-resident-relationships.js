export const PHONE_RELATIONSHIP_HEADING = "УСТАНОВЛЕННЫЕ ЛИЧНЫЕ ОТНОШЕНИЯ:";
export function formatPhoneResidentRelationships(characterId, residents, rows) {
  const id = String(characterId || "");
  const names = new Map((residents || []).filter(r => r?.id && r?.name).map(r => [String(r.id), String(r.name)]));
  if (!id || !names.has(id)) return "";
  const facts = (rows || []).filter(r => String(r.character_id) === id && String(r.target_character_id) !== id && names.has(String(r.target_character_id)) && typeof r.relationship === "string" && r.relationship.trim())
    .sort((a,b) => String(a.target_character_id).localeCompare(String(b.target_character_id)))
    .map(r => names.get(String(r.target_character_id)).replace(/\s+/g," ").slice(0,80) + ": " + r.relationship.replace(/\s+/g," ").trim().slice(0,300));
  return facts.length ? PHONE_RELATIONSHIP_HEADING + "\n" + facts.join("\n").slice(0,6000) : "";
}
export function extractPhoneResidentRelationships(context) {
  const value = String(context || "");
  const start = value.indexOf(PHONE_RELATIONSHIP_HEADING);
  return start < 0 ? "" : value.slice(start).split("\n\n")[0];
}
