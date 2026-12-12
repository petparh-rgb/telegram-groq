import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

const definitions=[
 ["club-before","Иллюстрация: София, Алина и жители на танцполе перед полуночью"],
 ["club-midnight","Иллюстрация: жители встречают Новый год под конфетти"],
 ["max","Портрет Макса, персонажа «Города»"],
];
const assets=new Map();
export const cityHolidayClubArt=Object.freeze(Object.fromEntries(definitions.map(([id,alt])=>{
 const bytes=readFileSync(new URL("../data/city-holiday/"+id+".webp",import.meta.url));
 const sha=createHash("sha256").update(bytes).digest("hex").slice(0,20);
 const src="/city-holiday-art/"+id+"-"+sha+".webp";
 assets.set(src,bytes);
 return [id,{src,alt}];
})));
export const cityHolidayClubAsset=path=>assets.get(path)??null;
