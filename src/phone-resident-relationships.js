import {formatOwnSofiaRelationshipTrial,isSofiaRelationshipTrialActor} from "./living-world/sofia-relationship-trial.js";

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

const ACTIVE_RELATIONSHIPS_HEADER = "ТЕКУЩИЕ КАНОНИЧЕСКИЕ ЛИЧНЫЕ ОТНОШЕНИЯ:";
export async function readPhoneTrialRelationshipBlock({db,worldId,actorId,realMs}){
  if(typeof db!=="function"||!worldId||!isSofiaRelationshipTrialActor(actorId))return "";
  try{
    const rows=await db("bot_world_states",{
      world_id:"eq."+worldId,select:"trial:world_state->city_sofia_relationship_trial",limit:"1",
    });
    const text=formatOwnSofiaRelationshipTrial({world:{city_sofia_relationship_trial:rows?.[0]?.trial},worldId,actorId,realMs});
    if(!text)return "";
    return ACTIVE_RELATIONSHIPS_HEADER+"\n"+text+
      " Этот текущий статус важнее старых обозначений тех же отношений, даже если в журналах нет конкретных встреч. Не изображай это как ещё не начавшееся знакомство. Не поднимай эту тему без повода и не придумывай встречи.";
  }catch{return "";}
}
export function extractPhoneTrialRelationshipBlock(context){
  // The trusted loader puts this block first. A matching phrase inside a
  // transcript, generated memory, or in-world note is not a status source.
  const text=typeof context==="string"?context:"";
  return text.startsWith(ACTIVE_RELATIONSHIPS_HEADER+"\n")?text.split("\n\n",1)[0]:"";
}
