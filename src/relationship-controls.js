export const RELATIONSHIP_METRICS = Object.freeze({
  trust: "Доверие",
  affection: "Симпатия",
  tension: "Напряжение",
  sexual_attraction: "Влечение",
});

export function parseRelationshipMetricInput(value) {
  const raw = String(value ?? "").trim().toLocaleLowerCase("ru-RU");
  if (["авто", "автоматически", "—", "-", "reset"].includes(raw)) {
    return { mode: "automatic" };
  }
  if (!/^\d{1,3}$/.test(raw)) return null;
  const number = Number(raw);
  if (!Number.isInteger(number) || number < 0 || number > 100) return null;
  return { mode: "manual", value: number };
}

export function buildRelationshipMetricPatch(field, parsed) {
  if (!Object.hasOwn(RELATIONSHIP_METRICS, field) || !parsed) return null;
  if (parsed.mode === "automatic") {
    return { [field + "_manual"]: false };
  }
  if (parsed.mode !== "manual" || !Number.isInteger(parsed.value)
    || parsed.value < 0 || parsed.value > 100) return null;
  return { [field]: parsed.value, [field + "_manual"]: true };
}


export function buildInitialRelationshipChange(change, updatedAt = new Date().toISOString()) {
  if (!change?.character_id || !change?.target_character_id
    || String(change.character_id) === String(change.target_character_id)) return null;
  const defaults = { trust: 50, affection: 0, tension: 0, sexual_attraction: 0 };
  const row = {
    character_id: String(change.character_id),
    target_character_id: String(change.target_character_id),
    updated_at: updatedAt,
    history: String(change.history || "").trim().slice(0, 250),
  };
  for (const field of Object.keys(defaults)) {
    const delta = Math.max(-5, Math.min(5, Number(change[field]) || 0));
    row[field] = Math.max(0, Math.min(100, defaults[field] + delta));
  }
  return row;
}

const normalized=v=>String(v||"").trim().toLocaleLowerCase("ru-RU").replace(/ё/g,"е");
const validAdult=c=>c?.id!=null&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&normalized(c.name)!=="макс";
export function defaultSofiaAttraction(from,to){
 if(!validAdult(from)||!validAdult(to)||String(from.id)===String(to.id))return {};
 const a=normalized(from.name),b=normalized(to.name);
 if(a==="софия"&&b!=="софия"||b==="софия"&&a!=="софия"&&["мужской","мужчина","м","male","man"].includes(normalized(from.gender))){
   return {sexual_attraction:100,sexual_attraction_manual:true};
 }
 return {};
}
export function buildNewCharacterSofiaPairs(character,roster){
 const result=[],seen=new Set();
 for(const other of roster||[]){
   for(const [from,to] of [[character,other],[other,character]]){
     const patch=defaultSofiaAttraction(from,to);
     if(!Object.keys(patch).length)continue;
     const key=JSON.stringify([String(from.id),String(to.id)]);
     if(seen.has(key))continue;seen.add(key);
     result.push({...buildInitialRelationshipChange({character_id:from.id,target_character_id:to.id}),...patch});
   }
 }
 return result;
}
