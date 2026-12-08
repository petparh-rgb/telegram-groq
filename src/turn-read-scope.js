// A short-lived read scope for read-only generation inputs. Shared reads
// and private reads live in separate maps; private keys are character-scoped.
// Never reuse this scope across turns or across a memory-writing operation.
export function createTurnReadScope(){
 const values=new Map(),privateValues=new Map();
 async function cached(cache,key,loader){
  if(typeof key!=="string"||!key||typeof loader!=="function")throw new TypeError("Invalid turn read");
  if(!cache.has(key)){
   const pending=Promise.resolve().then(loader);
   cache.set(key,pending);
   pending.catch(()=>{if(cache.get(key)===pending)cache.delete(key);});
  }
  return structuredClone(await cache.get(key));
 }
 const read=(key,loader)=>cached(values,key,loader);
 read.forCharacter=(characterId,key,loader)=>{
  if(typeof characterId!=="string"||!characterId.trim()||typeof key!=="string"||!key||typeof loader!=="function")throw new TypeError("Invalid character read");
  if(!privateValues.has(characterId))privateValues.set(characterId,new Map());
  return cached(privateValues.get(characterId),key,loader);
 };
 return read;
}
