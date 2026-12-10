import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

// Static product art contains no world, story, or user information.
const catalogues = [
  ["coast", 1, ["gift_coast_voucher"]],
  ["boutique", 4, [
    "gift_coffee_set","gift_tea_set","gift_photo_album","gift_silk_scarf",
    "gift_perfume_set","gift_earrings","gift_watch","gift_headphones",
    "gift_instant_camera","gift_potted_plant","car_keys","car_compact",
    "car_business","car_luxury","flowers_order","chocolate_box",
  ]],
  ["classics", 3, [
    "fruit_basket","notebook","bracelet",
    "board_game","scented_candle","weekend_bag",
    "gift","book","flowers",
  ]],
];
const assets=new Map(), slots={};
for(const [name,grid,ids] of catalogues){
  if(ids.length!==grid*grid)throw new Error("Gift atlas has incomplete layout: "+name);
  const bytes=readFileSync(new URL("../data/city-gifts/"+name+".webp",import.meta.url));
  const digest=createHash("sha256").update(bytes).digest("hex").slice(0,20);
  const path="/city-gift-art/"+name+"-"+digest+".webp";
  assets.set(path,bytes);
  ids.forEach((id,index)=>{slots[id]=Object.freeze({path,grid,col:index%grid,row:Math.floor(index/grid)});});
}
export const cityGiftArt=Object.freeze(slots);
export function cityGiftAsset(path){return assets.get(path)??null;}
export const cityGiftArtCss=Object.entries(slots).map(([id,{path,grid,col,row}])=>
  '.commerce-gift-thumb[data-gift-art="'+id+'"]{background-image:url("'+path+'");background-size:'+(grid*100)+'% '+(grid*100)+'%;background-position:'+(grid===1?0:100*col/(grid-1))+'% '+(grid===1?0:100*row/(grid-1))+'%;}'
).join("\n");
