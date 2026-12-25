// UI-only helpers: no new model calls, no persistent storage of drafts.
export function createCityStoryDrafts(maxEntries=8) {
  const values=new Map();
  return {
    save(id,text) {
      if(typeof id!=="string"||!id) return;
      values.delete(id);
      if(typeof text==="string"&&text.trim()&&text.length<=2000) {
        values.set(id,text);
        while(values.size>maxEntries) values.delete(values.keys().next().value);
      }
    },
    read(id) { return values.get(id)||""; },
    drop(id) { values.delete(id); },
    clear() { values.clear(); },
    has() { return values.size>0; },
  };
}

export function filterCityJournal(entries,query) {
  const rows=Array.isArray(entries)?entries.filter(x=>typeof x==="string").slice(0,50):[];
  const normal=value=>String(value).toLocaleLowerCase("ru").replace(/ё/g,"е").trim();
  const terms=normal(query||"").split(/\s+/).filter(Boolean).slice(0,8);
  return terms.length?rows.filter(row=>terms.every(term=>normal(row).includes(term))):rows;
}

export const cityStoryTemplates=Object.freeze([
  {id:"home-evening",title:"Вечер дома",scene:"Спокойный вечер дома. Макс и приглашённые участники обсуждают прошедший день и планы. Каждый говорит и действует только за себя."},
  {id:"cafe-meeting",title:"Встреча в кафе",scene:"В кафе за столиком начинается свободный разговор. Участники могут обменяться новостями и предложить совместные планы."},
  {id:"city-walk",title:"Прогулка по городу",scene:"Участники гуляют по Новоленду, обсуждают происходящее и выбирают, куда направиться дальше. События развиваются по их решениям."},
  {id:"business-meeting",title:"Деловая встреча",scene:"Макс и участники обсуждают рабочие вопросы, идеи и предложения. У каждого собственное мнение; решения остаются за участниками."},
  {id:"future-plans",title:"Разговор о будущем",scene:"Макс и участники делятся мечтами и ближайшими планами. Разговор может привести к новой договорённости, если все заинтересованные согласны."},
]);
