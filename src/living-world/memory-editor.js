// LW-06: editorial overlays never mutate the authoritative action log.
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const clone=v=>JSON.parse(JSON.stringify(v));
const MAX_EDITS=200,MAX_PINS=30;
export function createMemoryEditorialState(worldId,actorId){
 if(!key(worldId)||!key(actorId))throw new TypeError("Invalid editorial scope");
 return {worldId,actorId,revision:0,entries:[]};
}
export function memoryEditorialRules(editorial,worldId,actorId){
 if(editorial==null)return {pinned:new Set(),hidden:new Set()};
 if(editorial.worldId!==worldId||editorial.actorId!==actorId||!Number.isSafeInteger(editorial.revision)||editorial.revision<0||
   !Array.isArray(editorial.entries)||editorial.entries.length>MAX_EDITS)throw Error("Invalid editorial scope");
 const pinned=new Set(),hidden=new Set(),seen=new Set();
 for(const entry of editorial.entries){
  if(!key(entry?.sourceId)||seen.has(entry.sourceId)||!["pinned","hidden"].includes(entry.mode))throw Error("Invalid editorial entry");
  seen.add(entry.sourceId);(entry.mode==="pinned"?pinned:hidden).add(entry.sourceId);
 }
 if(pinned.size>MAX_PINS)throw Error("Too many pinned memories");
 return {pinned,hidden};
}
// Only a trusted, authorized editor may call this function. Pass the
// unedited personal projection at the revision the operator inspected.
export function applyMemoryEdit(memory,editorial,command){
 if(!memory||!editorial||!command||memory.worldId!==editorial.worldId||memory.actorId!==editorial.actorId||
   command.worldId!==editorial.worldId||command.actorId!==editorial.actorId)return {ok:false,reason:"wrong_scope",editorial};
 const {pinned,hidden}=memoryEditorialRules(editorial,memory.worldId,memory.actorId);
 if(command.expectedRevision!==editorial.revision||command.memoryRevision!==memory.revision)return {ok:false,reason:"stale_revision",editorial};
 const id=command.sourceId,mode=command.type;
 if(!key(id)||!["pin","hide","unpin","restore"].includes(mode))return {ok:false,reason:"invalid_edit",editorial};
 const visible=memory.episodes.some(e=>e.sourceId===id)||memory.facts.some(e=>e.sourceId===id);
 if((mode==="pin"||mode==="hide")&&!visible)return {ok:false,reason:"unknown_memory_source",editorial};
 if(mode==="pin"&&hidden.has(id))return {ok:false,reason:"restore_first",editorial};
 if(mode==="unpin"&&!pinned.has(id)||mode==="restore"&&!hidden.has(id))return {ok:false,reason:"no_matching_edit",editorial};
 const entries=editorial.entries.filter(e=>e.sourceId!==id);
 if(mode==="pin"||mode==="hide")entries.push({sourceId:id,mode:mode==="pin"?"pinned":"hidden"});
 if(entries.length>MAX_EDITS||entries.filter(e=>e.mode==="pinned").length>MAX_PINS)return {ok:false,reason:"editorial_capacity",editorial};
 if(JSON.stringify(entries)===JSON.stringify(editorial.entries))return {ok:true,reason:null,editorial:clone(editorial)};
 return {ok:true,reason:null,editorial:{...editorial,revision:editorial.revision+1,entries}};
}
