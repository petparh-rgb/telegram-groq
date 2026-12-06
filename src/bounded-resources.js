// Release build retry: runtime behavior unchanged.
// Read fresh character profiles in bounded batches. Preserve the requested
// order and reject unrequested or duplicate response rows.
export async function loadCharacterBatch(db, ids, batchSize = 50) {
  if (!Array.isArray(ids) || !Number.isInteger(batchSize) || batchSize < 1 || batchSize > 100) throw new TypeError("Invalid character batch");
  const ordered = [...new Set(ids.map(id => String(id ?? "")))];
  if (ordered.some(id => !/^[a-zA-Z0-9_-]{1,128}$/.test(id))) throw new TypeError("Invalid character ID");
  const found = new Map();
  for (let offset = 0; offset < ordered.length; offset += batchSize) {
    const chunk = ordered.slice(offset, offset + batchSize);
    const rows = await db("characters", {
      id: "in.(" + chunk.join(",") + ")", select: "*", limit: String(chunk.length),
    });
    if (!Array.isArray(rows)) throw new Error("Invalid character batch response");
    const allowed = new Set(chunk);
    for (const row of rows) {
      const id = String(row?.id ?? "");
      if (!allowed.has(id) || found.has(id)) throw new Error("Unscoped or duplicate character row");
      found.set(id, row);
    }
  }
  return ordered.map(id => found.get(id)).filter(Boolean);
}

// Bound cache by both byte weight and entry count, with LRU eviction and
// lazy expiry. Negative cache entries count toward the entry bound.
export function createWeightedTtlCache({maxEntries=12,maxBytes=32*1024*1024,now=Date.now}={}) {
  if(!Number.isInteger(maxEntries)||maxEntries<1||!Number.isSafeInteger(maxBytes)||maxBytes<0)throw new TypeError("Invalid cache limits");
  const entries=new Map();
  let bytes=0;
  function remove(key){const entry=entries.get(key);if(!entry)return;bytes-=entry.weight;entries.delete(key);}
  function get(key){
    const entry=entries.get(key);
    if(!entry)return null;
    if(entry.expires<=now()){remove(key);return null;}
    entries.delete(key);entries.set(key,entry);
    return entry.value;
  }
  function set(key,value,weight,ttl){
    if(!Number.isSafeInteger(weight)||weight<0||!Number.isFinite(ttl)||ttl<=0)throw new TypeError("Invalid cache entry");
    remove(key);
    if(weight>maxBytes)return false;
    const time=now();
    for(const [id,entry] of entries)if(entry.expires<=time)remove(id);
    while(entries.size>=maxEntries||bytes+weight>maxBytes)remove(entries.keys().next().value);
    entries.set(key,{value,weight,expires:time+ttl});bytes+=weight;return true;
  }
  return {get,set,stats:()=>({entries:entries.size,bytes})};
}
