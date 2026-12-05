import { createHash } from "node:crypto";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bounded=(value,fallback)=>value==null||value===""||!Number.isFinite(Number(value))?fallback:Math.max(0,Math.min(100,Number(value)));
const unit=key=>createHash("sha256").update(key).digest().readUInt32BE(0)/4294967296;

// One stable opportunity per half-hour, location and shared world. It is
// an offer, not a completed encounter or a new memory until accepted.
export function chooseCityInitiative({worldId,locationId,visitors=[],relations=[],moods={},now=new Date(),paused=false}) {
  if(paused||!worldId||!locationId||locationId==="home"||!Number.isFinite(now.getTime()))return null;
  const slot=Math.floor(now.getTime()/1800000);
  const candidates=[];
  for(const visitor of visitors){
    if(!uuid.test(String(visitor.characterId||"")))continue;
    const id=String(visitor.characterId);
    const relation=relations.find(row=>String(row.character_id)===id)||{};
    const trust=bounded(relation.trust,50);
    const affection=bounded(relation.affection,0);
    const tension=bounded(relation.tension,0);
    if(tension>=70||trust<20)continue;
    const mood=String(moods[id]?.current_mood||"").toLocaleLowerCase("ru-RU");
    if(/зл[а-яё]*|раздраж|устал|тревож|не хочет общаться|подавлен|измотан/.test(mood))continue;
    const free=visitor.activity==="Свободное время";
    if(!free && visitor.activity!=="Личные дела")continue;
    const positive=/радост|весел|спокой|довол|общитель|хорошее/.test(mood);
    const chance=Math.max(.04,Math.min(.85,.20+trust*.003+affection*.003-tension*.004+(positive?.12:0)+(free?.12:0)));
    const key=String(worldId)+"|"+locationId+"|"+slot+"|"+id;
    const draw=unit(key);
    if(draw>=chance)continue;
    candidates.push({characterId:id,offerId:String(slot),priority:draw/chance});
  }
  candidates.sort((a,b)=>a.priority-b.priority||a.characterId.localeCompare(b.characterId));
  const selected=candidates[0];
  return selected?{characterId:selected.characterId,offerId:selected.offerId}:null;
}
