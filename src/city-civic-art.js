import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";

const image=readFileSync(new URL("../data/city-civic/viktor-granov.webp",import.meta.url));
const sofiaImage=readFileSync(new URL("../data/city-civic/sofia-approved-studio.webp",import.meta.url));
export const citySofiaCanonicalPortraitPath="/city-civic-art/sofia-studio-"+createHash("sha256").update(sofiaImage).digest("hex").slice(0,20)+".webp";
export const citySofiaCanonicalPortraitUrl="https://telegram-groq-production-ee3f1a61.up.railway.app"+citySofiaCanonicalPortraitPath;
export const citySofiaCanonicalPortrait=()=>({bytes:Buffer.from(sofiaImage),contentType:"image/webp"});
const url="/city-civic-art/granov-"+createHash("sha256").update(image).digest("hex").slice(0,20)+".webp";
export const cityCivicArt={granov:{src:url,alt:"Виктор Гранов в офисе строительной компании"}};
const leraImage=readFileSync(new URL("../data/city-civic/valeria-serebryakova.webp",import.meta.url));
export const cityLeraPortraitPath="/city-civic-art/valeria-"+createHash("sha256").update(leraImage).digest("hex").slice(0,20)+".webp";
export const cityCivicAsset=path=>path===url?image:path===citySofiaCanonicalPortraitPath?sofiaImage:path===cityLeraPortraitPath?leraImage:null;
export const cityCivicPortrait=(id,value)=>id==="0ca79fba-9f4f-4b1f-b8c3-7ac530d9771d"?url:
 id==="a68131a1-65b5-4fcc-a948-6ac7bc136c70"&&value===citySofiaCanonicalPortraitUrl?citySofiaCanonicalPortraitPath:null;
