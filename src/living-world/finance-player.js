// Canonical financial player identity, separate from the Telegram account.
// Prefer an existing registered Max. If the roster has none, use a stable
// world-scoped synthetic adult player (never inserted in the NPC roster).
import {createHash} from "node:crypto";
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const max=c=>["макс","max"].includes(String(c?.name??"").trim().toLocaleLowerCase("ru-RU"));
const adult=c=>/^\d{1,3}$/.test(String(c?.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120;
export function financeRoster(characters,worldId,boundId){
 if(!key(worldId)||!Array.isArray(characters)||characters.length>101)return null;
 const matches=characters.filter(max);
 if(matches.length>1)return null;
 const synthetic="max-"+createHash("sha256").update(worldId).digest("hex").slice(0,32);
 const player=matches[0]??{id:synthetic,name:"Макс",age:30};
 const playerId=String(player.id??"");
 if(!key(playerId)||!adult(player)||boundId!==undefined&&boundId!==playerId||characters.some(c=>!max(c)&&String(c.id)===playerId))return null;
 return {playerId,characters:matches.length?characters:[...characters,player]};
}
