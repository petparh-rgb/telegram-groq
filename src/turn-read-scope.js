// A short-lived read scope for shared, read-only turn inputs.
// No global cache and no cross-character private memory entries.
export function createTurnReadScope(){
 const values=new Map();
 return async function read(key,loader){
  if(typeof key!=="string"||!key||typeof loader!=="function")throw new TypeError("Invalid turn read");
  if(!values.has(key)){
   const pending=Promise.resolve().then(loader);
   values.set(key,pending);
   pending.catch(()=>{if(values.get(key)===pending)values.delete(key);});
  }
  // Each consumer gets its own copy: prompt building cannot mutate another
  // participant's snapshot. All inputs are plain database JSON.
  return structuredClone(await values.get(key));
 };
}
