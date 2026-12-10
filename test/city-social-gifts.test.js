import {importAssetReceipt,applyCarGift,planOwnedCarRoute,recordConfirmedCarTrip} from "../src/living-world/property-assets.js";
import {advanceCityVacations} from "../src/living-world/vacation-flow.js";
import {createHash} from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import {advanceGiftSocialPosts} from "../src/city-social-gifts.js";
import {readCitySocial,changeCitySocialLike} from "../src/city-social.js";
import {applyCommerceAction} from "../src/living-world/city-inventory.js";
import {cityGiftArt,cityGiftArtCss} from "../src/city-gift-art.js";

const H=3600000, realMs=Date.UTC(2026,11,10,9,47),cityMs=realMs,worldId="gift-feed";
const sofia="a68131a1-65b5-4fcc-a948-6ac7bc136c70",giver="a68131a1-65b5-4fcc-a948-6ac7bc136c71";
const roster=[{id:sofia,name:"София",age:30},{id:giver,name:"Макс",age:35}];
const hash=(...args)=>createHash("sha256").update(JSON.stringify(args)).digest("hex").slice(0,32);
function fixture({sku="gift_photo_album",age=3*H,source="phone:5",status="accepted",select=true,credit=false,offset=0}={}){
 let itemId,receiptId;
 for(let i=0;i<1000;i++){
  receiptId=hash("test-receipt",i,sku,offset);
  itemId=hash(worldId,receiptId,sku);
  const id=hash(worldId,"gift-publication",itemId);
  if((parseInt(id.slice(0,8),16)%2===0)===select&&(parseInt(id.slice(-2),16)%2===0)===credit)break;
 }
 let inventory={version:1,worldId,orders:[],gifts:[],items:[{id:itemId,receiptId,sku,buyerId:giver,ownerId:giver,quantity:1,acquiredAt:cityMs-90*H}]};
 const offerAt=realMs-age-H;
 const run=(actorId,realMs,action,operationSource)=>applyCommerceAction({previous:inventory,worldId,characters:roster,actorId,cityMs,realMs,action,operationSource});
 const offered=run(giver,offerAt,{kind:"offer_gift",item_id:itemId,recipient_id:sofia},"worldlife:"+worldId+":"+source);
 assert.ok(offered.ok,offered.reason);
 inventory=offered.state;
 const gift=inventory.gifts[0];
 if(status!=="pending"){
  const resolved=run(sofia,realMs-age,{kind:status==="declined"?"decline_gift":"accept_gift",gift_id:gift.id},
   "worldlife:"+worldId+(sku==="gift_coast_voucher"?":vacation:":":gift-response:")+gift.id+(sku==="gift_coast_voucher"?":accept":""));
  assert.ok(resolved.ok,resolved.reason);
  inventory=resolved.state;
 }
 return {world:{living_world_city_inventory:inventory},worldId,roster,realMs,cityMs};
}
const photos=params=>readCitySocial(params).posts.filter(p=>p.giftArt);
test("City gift photo shows the specific item only after a persisted editorial decision",()=>{
 const f=fixture();
 assert.deepEqual(photos(f),[]);
 const world=advanceGiftSocialPosts(f);
 const posts=photos({...f,world});
 assert.equal(posts.length,1);
 const [p]=posts;
 assert.deepEqual(p,{id:p.id,characterId:sofia,at:Math.floor(cityMs/H)*H,title:"Фотоальбом",text:"Столько снимков в телефоне, а на бумаге почти ничего. Пора выбрать первые десять.",mature:false,liked:false,giftArt:"gift_photo_album"});
 assert.ok(cityGiftArt.gift_photo_album.path.includes("/city-gift-art/boutique-"));
 assert.deepEqual({col:cityGiftArt.gift_photo_album.col,row:cityGiftArt.gift_photo_album.row},{col:2,row:0});
 assert.match(cityGiftArtCss,/data-gift-art="gift_photo_album"[^}]+background-position:66\.66666666666667% 0%/u);
 assert.doesNotMatch(JSON.stringify(p),/Макс|руб|телефон:|receipt|gift-response|отдал/u);
 assert.equal(advanceGiftSocialPosts({...f,world,realMs:realMs+24*H}),world);
 assert.deepEqual(photos({...f,world,mature:true}),[]);
 assert.deepEqual(photos({...f,worldId:"different",world}),[]);
 const liked=changeCitySocialLike({...f,world},{id:p.id,liked:true});
 const reread=photos({...f,world:{...world,city_social_likes:liked.value,living_world_city_inventory:null}});
 assert.equal(reread[0].id,p.id);
 assert.equal(reread[0].liked,true);
});

test("unaccepted, private, stale, not chosen or unsupported gifts do not publish",()=>{
 for(const args of [{age:H},{age:73*H},{status:"declined"},{status:"pending"},{source:"scene:personal"},{sku:"gift_coast_voucher"},{sku:"gift"},{select:false}]){
  const f=fixture(args);
  assert.equal(advanceGiftSocialPosts(f),f.world,JSON.stringify(args));
 }
 const f=fixture();
 const notOwned=structuredClone(f);
 notOwned.world.living_world_city_inventory.items[0].ownerId=giver;
 assert.equal(advanceGiftSocialPosts(notOwned),notOwned.world);
});


test("a resident may credit the actual canonical phone donor without publishing the transfer",()=>{
 const f=fixture({credit:true});
 const world=advanceGiftSocialPosts(f);
 const [p]=photos({...f,world});
 assert.match(p.text,/Смотрите, что мне Макс подарил/);
 assert.equal(p.giftArt,"gift_photo_album");
 assert.doesNotMatch(JSON.stringify(p),new RegExp(giver));
 const mismatched={...f,world:{...f.world,living_world_finance_player_id:"somebody-else"}};
 assert.equal(advanceGiftSocialPosts(mismatched),mismatched.world);
});

test("Sofia's exact approved photo replaces the photo-album tile without changing the post ID",()=>{
 const f=fixture(),world=advanceGiftSocialPosts(f);
 const [fallback]=photos({...f,world});
 assert.equal(fallback.giftArt,"gift_photo_album");
 const mismatch=readCitySocial({...f,world,availableGiftScenes:new Set(["gift-perfume-set"])});
 assert.equal(mismatch.posts.find(p=>p.id===fallback.id).giftArt,"gift_photo_album");
 const [p]=readCitySocial({...f,world,availableGiftScenes:new Set(["gift-photo-album"])}).posts.filter(p=>p.id===fallback.id);
 assert.equal(p.scene,"gift-photo-album");
 assert.equal(p.giftArt,undefined);
 assert.equal(p.title,fallback.title);
 const [other]=photos({...f,world,roster:[{...roster[0],name:"Алина"},roster[1]],availableGiftScenes:new Set(["gift-photo-album"])});
 assert.equal(other.id,fallback.id);
 assert.equal(other.scene,undefined);
});


test("the car photo requires a gift and a finished public trip by Sofia in that exact model",()=>{
 const inventory={version:1,worldId,orders:[],items:[],gifts:[]};
 const sku="car_business", purchased=realMs-9*H;
 let receipt;
 for(let i=0;i<64;i++){
  const id=hash("car-receipt",i);
  if(parseInt(hash(worldId,"gift-publication","car:"+hash(worldId,id,sku)).slice(0,8),16)%2===0){receipt=id;break;}
 }
 assert.ok(importAssetReceipt(inventory,{id:receipt,cityAt:purchased,amount:150000},giver,[{sku,quantity:1}],purchased).ok);
 const assetId=inventory.assets[0].id;
 const offer=applyCarGift(inventory,{actorId:giver,recipientId:sofia,assetId,action:"offer",cityMs:purchased+H,realMs:purchased+H,confirmedLocationId:"homehall"});
 assert.ok(offer.ok,offer.reason);
 const accepted=applyCarGift(offer.state,{actorId:sofia,giftId:offer.state.assetGifts[0].id,action:"accept",cityMs:purchased+2*H,realMs:purchased+2*H});
 assert.ok(accepted.ok,accepted.reason);
 const params={world:{living_world_city_inventory:accepted.state},worldId,roster,realMs,cityMs,availableGiftScenes:new Set(["gift-car-business","gift-car-compact"])};
 assert.equal(advanceGiftSocialPosts(params),params.world);
 const route=planOwnedCarRoute(accepted.state,{actorId:sofia,assetId,fromId:"resparking",toId:"center",cityMs:purchased+3*H});
 const driven=recordConfirmedCarTrip(accepted.state,{...route,actorId:sofia,arriveCityAt:route.earliestArrivalAt,realAt:route.earliestArrivalAt,source:"worldlife:"+worldId+":own-drive:fixture"});
 assert.ok(driven.ok,driven.reason);
 params.world={living_world_city_inventory:driven.state};
 assert.equal(advanceGiftSocialPosts({...params,realMs:route.earliestArrivalAt+H}),params.world);
 const world=advanceGiftSocialPosts(params);
 const [p]=readCitySocial({...params,world}).posts.filter(p=>p.scene?.startsWith("gift-car"));
 assert.equal(p?.scene,"gift-car-business");
 assert.equal(p.giftArt,undefined);
 assert.doesNotMatch(JSON.stringify(p),/center|homehall|resparking|own-drive/);
 assert.equal(advanceGiftSocialPosts({...params,world}),world);
 assert.equal(readCitySocial({...params,world,availableGiftScenes:new Set(["gift-car-compact"])}).posts.some(p=>p.scene?.startsWith("gift-car")),false);
});

test("coast publication waits for actual return, then an independent delayed decision and matching image",()=>{
 let f;
 for(let offset=0;offset<64;offset++){
  f=fixture({sku:"gift_coast_voucher",status:"pending",offset});
  const g=f.world.living_world_city_inventory.gifts[0];
  if(parseInt(hash(worldId,"gift-publication","vacation:"+g.id).slice(0,8),16)%2===0)break;
 }
 let world={...f.world,per_character:{[sofia]:{public_location_id:"center",public_location_at:new Date(realMs).toISOString()}}};
 const transition=(world,at)=>advanceCityVacations({world,worldId,characters:roster,realMs:at,cityMs:at});
 world=transition(world,realMs);
 assert.equal(world.living_world_vacations.records[0].status,"accepted");
 world=transition(world,realMs+60000);
 const away=world.living_world_vacations.records[0];
 assert.equal(away.status,"away");
 assert.equal(advanceGiftSocialPosts({...f,world,realMs:away.dueCityAt+3*H,cityMs:away.dueCityAt+3*H}),world,"due time alone is not a return");
 world=transition(world,away.dueCityAt+1);
 assert.equal(world.living_world_vacations.records[0].status,"returned");
 assert.equal(advanceGiftSocialPosts({...f,world,realMs:away.dueCityAt+H,cityMs:away.dueCityAt+H}),world);
 const params={...f,world,realMs:away.dueCityAt+3*H,cityMs:away.dueCityAt+3*H};
 world=advanceGiftSocialPosts(params);
 assert.equal(readCitySocial({...params,world}).posts.some(p=>p.title==="Кадр с побережья"),false);
 const p=readCitySocial({...params,world,availableGiftScenes:new Set(["vacation-coast"])}).posts.find(p=>p.scene==="vacation-coast");
 assert.equal(p?.title,"Кадр с побережья");
 assert.doesNotMatch(JSON.stringify(p),/homeliving|center|returnId|recordedAt/);
});
