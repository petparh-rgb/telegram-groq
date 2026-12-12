import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

const definitions=[
 ["club-arrival","Иллюстрация: София и Алина у входа в клуб в снегопад","У входа"],
 ["club-bar","Иллюстрация: София и Алина смеются у барной стойки","У барной стойки"],
 ["club-before","Иллюстрация: София, Алина и жители на танцполе перед полуночью","Танцпол"],
 ["club-music","Иллюстрация: диджей и танцующие гости в лучах прожекторов","У сцены"],
 ["club-midnight","Иллюстрация: жители встречают Новый год под конфетти","Ровно в полночь"],
 ["club-terrace","Иллюстрация: компания смотрит на фейерверк с балкона клуба","Салют с балкона"],
 ["max","Портрет Макса, персонажа «Города»"],
];
const assets=new Map();
export const cityHolidayClubArt=Object.freeze(Object.fromEntries(definitions.map(([id,alt,caption])=>{
 const bytes=readFileSync(new URL("../data/city-holiday/"+id+".webp",import.meta.url));
 const sha=createHash("sha256").update(bytes).digest("hex").slice(0,20);
 const src="/city-holiday-art/"+id+"-"+sha+".webp";
 assets.set(src,bytes);
 return [id,{src,alt,...(caption?{caption}:{})}];
})));
export const cityHolidayClubAsset=path=>assets.get(path)??null;
