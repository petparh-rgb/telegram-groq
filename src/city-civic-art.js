import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";

const image=readFileSync(new URL("../data/city-civic/viktor-granov.webp",import.meta.url));
const url="/city-civic-art/granov-"+createHash("sha256").update(image).digest("hex").slice(0,20)+".webp";
export const cityCivicArt={granov:{src:url,alt:"Виктор Гранов в офисе строительной компании"}};
export const cityCivicAsset=path=>path===url?image:null;
export const cityCivicPortrait=id=>id==="0ca79fba-9f4f-4b1f-b8c3-7ac530d9771d"?url:null;
