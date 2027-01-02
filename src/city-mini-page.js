import {createCityStoryDrafts,filterCityJournal,cityStoryTemplates} from "./city-companion-ux.js";
import {cityCivicArt,cityLeraPortraitPath} from "./city-civic-art.js";
import {cityVictoriaHouseholdId} from "./city-victoria-household.js";
import {readCityPairInput} from "./city-web-install.js";
import {cityCastFloorCalibrations,cityCastHeightRatios,cityStandingScale,cityArchitecturalFloorReferences,projectCityArchitecturalFloor} from "./city-cast-placement.js";
import {chooseSofiaLivingComposition,sofiaLivingLooks,sofiaLivingRoom} from "./city-sofia-living-looks.js";
import {cityHolidayClubArt} from "./city-holiday-club-art.js";
import {cityHolidayArt} from "./city-holiday-art.js";
import {kiraProfileLook} from "./city-character-cutouts.js";
import {rankCityPhoneContacts} from "./city-phone-contact-order.js";
import {kiraId} from "./city-executive-assistant.js";
import {citySofiaAvatarLook,citySofiaCanonicalAvatarLook} from "./city-character-cutouts.js";
import {showerAngles} from "./city-shower-scene.js";
import {cityFriendWardrobe,defaultCityFriendLook} from "./city-friend-wardrobe.js";
import {defaultSofiaOutfit} from "./city-sofia-outfit-context.js";
import {CITY_COAST_VOUCHER} from "./living-world/vacation-config.js";
import { STRIP_CLUB_ROOM_IDS } from "./city-navigation.js";
import { cityDepthProfiles, defaultCityDepth } from "./city-depth.js";
import { cityGiftArt,cityGiftArtCss } from "./city-gift-art.js";
import { cityVenueArt } from "./city-venue-art.js";
import { cityNightTheme } from "./city-night-theme.js";
import { cityPersonSilhouettes, cityPersonColors } from "./city-person-silhouettes.js";
import { citySofiaId,citySofiaWardrobe,citySofiaPoseLooks,citySofiaGymLacesLook } from "./city-sofia-wardrobe.js";
import { sofiaDmitryBedroom, sofiaVictoriaFamilyBedroom, sofiaArtemBedroom, sofiaArtemVladBedroom, bedroomActionCompositions, bedroomStoryCompositions } from "./city-story-compositions.js";

const escapeWardrobeHtml=value=>String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const wardrobeGroups=new Map();
for(const [id,label,group] of citySofiaWardrobe){
  if(!wardrobeGroups.has(group))wardrobeGroups.set(group,[]);
  wardrobeGroups.get(group).push('<option value="wardrobe-'+escapeWardrobeHtml(id)+'">'+escapeWardrobeHtml(label)+'</option>');
}
const wardrobeMenu=[...wardrobeGroups].map(([group,options])=>'<optgroup label="'+escapeWardrobeHtml(group)+'">'+options.join("")+'</optgroup>').join("");

export const cityMiniHtml = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Новоленд · Memory AI</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<meta id="city-ui-build" name="city-ui-build" content="__CITY_UI_BUILD__">
<script defer src="/city-app.js"></script>
<style>
${cityGiftArtCss}
#city-quick-gift{width:min(94%,510px);max-width:94%;max-height:min(82dvh,640px);overflow:auto;border:1px solid #795a97;border-radius:16px;background:#1a1428;color:#fff4ea;padding:13px;overscroll-behavior:contain}
#city-quick-gift::backdrop{background:#0b0710bc}
#city-quick-gift .city-window-header h2{margin:0}
#city-quick-gift-list .commerce-row{padding:9px 0}
#city-quick-gift-list button{margin-top:5px}
#city-room-gift{margin-top:7px}
.quick-gift-trigger{white-space:normal;font-size:12px}
.commerce-gift-heading{display:flex;align-items:center;gap:12px;margin-bottom:5px}.commerce-gift-thumb{flex:0 0 64px;height:64px;border-radius:10px;border:1px solid #6c547e;background-color:#21152b;background-repeat:no-repeat}.commerce-gift-heading div{min-width:0}
*{box-sizing:border-box} :root{color-scheme:dark;--bg:#101820;--panel:#192630;--line:#30434d;--text:#f2f5f4;--muted:#a9bcc5;--accent:#65d9ad}
body{margin:0;padding:12px 12px calc(18px + env(safe-area-inset-bottom,0px));background:var(--bg);color:var(--text);font:14px/1.45 system-ui,-apple-system,sans-serif}
main{max-width:560px;margin:auto}header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:2px 2px 12px}h1{font-size:23px;line-height:1.15;margin:1px 0 0;letter-spacing:-.7px}small,.muted{color:var(--muted);font-size:12px}header small{font-weight:750;letter-spacing:1.5px;color:var(--accent);font-size:10px}
button{font:inherit;font-weight:650;border:1px solid transparent;border-radius:11px;padding:10px 12px;min-height:44px;background:var(--accent);color:#11251f;cursor:pointer}button:disabled{opacity:.52;cursor:default}button:focus-visible{outline:2px solid #fff;outline-offset:3px}.secondary,#refresh,#close{background:#23333f;color:var(--text);border-color:#3a4d58}#refresh{min-width:44px;font-size:20px;padding:0 12px}#close{font-size:12px;padding:9px 10px}
.actions{display:flex;gap:7px}.tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:4px;border:1px solid var(--line);border-radius:13px;background:#14212a;margin-bottom:10px}.tabs button{background:transparent;color:var(--muted);min-height:38px;padding:6px;border-radius:9px}.tabs button[aria-selected="true"]{background:#324653;color:#fff}
#status{font-size:12px;color:var(--muted);margin:7px 2px 10px;overflow-wrap:anywhere;min-height:18px}
.map-shell{border:1px solid #3b5055;border-radius:17px;overflow:hidden;background:#1a3335}
#map{display:block;width:100%;height:auto;max-height:47vh;touch-action:manipulation}#map text{font:650 10px system-ui,sans-serif;fill:#edf5ef;pointer-events:none}#map .district{font-size:7px;letter-spacing:1.2px;fill:#9db7ae}#map .road{stroke:#466060;stroke-width:11;stroke-linecap:round}#map .lane{stroke:#a4b8aa;stroke-width:.7;stroke-dasharray:3 5;opacity:.5}#map .route{stroke:#64d7ad;stroke-width:2;stroke-dasharray:4 4;opacity:.9}#map .tile{fill:#294448;stroke:#607b76;stroke-width:1}#map .node{cursor:pointer;outline:none}#map .node.selected .tile,#map .node:focus .tile{stroke:#f5e1a3;stroke-width:2}#map .node.current .tile{fill:#25584d;stroke:#65d9ad;stroke-width:2}#map .building{fill:none;stroke:#dae9db;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round}#map .current .building{stroke:#b6ffe1}#map .pin{fill:#65d9ad;stroke:#132b27;stroke-width:1.5}#map .pintext{fill:#112b24;font-size:7px;font-weight:900}#map .reachable .tile{stroke:#7cae96}#map .current.selected .tile{stroke:#f5e1a3}
.legend{display:flex;gap:12px;align-items:center;padding:8px 10px;background:#15282d;color:#b6c8c3;font-size:10px}.legend i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px;background:var(--accent)}.legend span:nth-child(2) i{background:#f5e1a3}.legend span:nth-child(3) i{border:1px solid #7cae96;background:transparent}
section{padding:13px;background:var(--panel);border:1px solid var(--line);border-radius:15px;margin-top:10px}h2{font-size:17px;letter-spacing:-.3px;line-height:1.25;margin:0 0 5px}p{margin:5px 0;line-height:1.4}#description{color:var(--muted);font-size:12px}#position{color:var(--accent);font-size:11px;font-weight:700;letter-spacing:.3px;margin:0 0 5px}#visitors:empty{display:none}#visitors{margin-top:9px}.person{display:flex;align-items:center;justify-content:space-between;gap:8px;border-top:1px solid var(--line);padding:8px 0}.person div{min-width:0}.person strong{display:block;font-size:13px}.person button{padding:7px 10px;min-height:38px;font-size:12px;flex-shrink:0}.invite{border:1px solid #497a69;background:#203d37;border-radius:11px;padding:10px;margin-bottom:8px}.invite .actions{margin-top:7px}.invite button{flex:1;font-size:12px}.list-note{color:var(--muted);font-size:12px}.entry{padding:10px 0;border-top:1px solid var(--line);font-size:13px} [hidden]{display:none!important}
@media(min-width:500px){#map{max-height:420px}}

:root{--bg:#090710;--panel:#1b1729;--line:#393047;--text:#fff;--muted:#b7afc6;--accent:#c6a0ff;--art:url(data:image/webp;base64,UklGRqAKAABXRUJQVlA4IJQKAACwRQCdASq0ALQAP2WiwVqzLC+lrLVdCmAsiWxs9jAMO0JqrnrbPz1k8uTtzDuweea7EjbzAvRD9hm5r5rhcnKkGLuzXFczFmnifW5SXrUTiuTa51/q8m2MlojlYA5o5x+ggBORGmm2Y8gCx/Wen0vly/Ng8PtqCOmaDAtjSQ2W2ElTemDFfWMl13q1jbnmHSHilllMsGEZeoEXq52yvyFVv2qlrVA5kFW069TitmmTXzs1f+TfLkmkt7YA918jbsAKpJe3j51Z00OKAenXDmuRcGMRl6FybnHQAlI23gDZywd/IMLcSr8IJUhV6PWHibUcJS+5T04Ho8f0NjFuVR/douQX1bAAFNfXNEuZHjqeyKCh1s3C0DVbfShCFJ4mD6zF4AWvZkLlVMg8GTGis9EYFySFIItkhwKdVk6fFGpWTSGYjXnyIESksUkZZ+z+wOMznbdY3BtUwTM+bwowD2ZkXPgHoouaxICa1Bx6oXVeSJLqs00xznEwGeUrgDCHcTTTM7D/95h1xub0A+cW4X0Ddx1QqpTEyhwTS+KkwQr0XYtNW53ulEY/IFBmaz6bURBDqv2JyINAQG6IcsB+S/LcUZs0I5W7YDg0dUltRL14otRllnZ8dDxEG9BPcF2Ck5xRmkPS3JReTasKkd/3meJGJNTUHdOAejSsJvf9qWtkZsX0evYU/wmq+IpEb1aP9vDoCp1rNQwDFQUWtAmJX+Ise/XBDdQrxtzasY8IPAuNFz2aVVkAAAD+6FOjkj8aOd/yN7L75IxeOEas0kAnaJF3EVQ8upSXFk4lf6SdGWdpN6OKTqobRoQet1qPW9S+4bgV+gacxSX01c3XITcT2Nl25QHq1pGwHTTFOUm9RQn7QyEvueDCQz8QZgb5P3RARUCP+P8RL+cyG/vShxcsSAnYBXN01ASTm+X56rvk4fCVux/KGGywuBjTVUvkwEPoFsQmsPn7hrteS5O7kcaM8u70rtTAoUZthDOTYy40erSa0JCKmRAUCEo6hHWdpLzjlQhJHBHCr78uR8/ks9Lge19xriUQY0imz/D1tv+OREVRcpaam8F6YZQe/9ZKmmPYYEK0v/vUtAKlIF8fV1RURszYYyEab8Sd88anIzN6CNtZtjNsTNyUvDA1AG60UoFWdReWQ3/Nc3hYgxA6SwPIYk/7iaaCm8BZ40jDc5Vaj/V8qHZTsMtk3rVz/tZU6bnSpMwZtz/m4fIOk0G2+rWPP95mDuxK9bdK6vUFuxd3K+GJ52+IphzjN8twJ3b81kOzMl9ixebi5sVvj5g7HYS6Pavb7Vt8BtJUUbYZcVXdfQWEp+ou1gidimnGxLircBtIQ0hAVZWgYfwY5WN2QxG5Agbuji7TNE0BoesKAaWFANIXU/4R7IeNoK1d8HlIvo/Yt9ivHj4VfwfVA+SuJ4XPcZPS/A5m+t/0x4S6wTMMWWLAtsuBSRO4241tX2QBtuLgcO/knsZOhB5GDXDBrMOg7KN1AMb568bhRIX1LD5yOMelhNZS+WCpB/8L5kMX/cZ2OiuSRWu0T1ccwnoABe8nxlxHYzdUZNwkRV53DXxjL5xKS7UDHGp+IO/6tRNcnbIMB1is+qK+xEQoyBhaVXcSBhmB7nVajzPYUIBojvs2BcRWnaSFTyuKfPWuHt5gIoxnaXHd3KtCj+/VgJ+kceEruKYXBDfYqSnkubkz8FmZUyb5qDFRIm6xDKBb7OeEYFHvrTrgephtrDV6qa/yYVAfpI320KrxNBMByzot4YNGJkU4V8zgKJU3GoJkpwWN9K//aEhRH8FHfu5JsYcItMOaPIsdTrK/LqqRpKFY3a2J7w/915NmFQI+vfZ5zkAEWGBVTdKLSXxgtpFKRchwEIqK8h8h2felgVkIYEgSI4skVBGZl4vKD7lcnjrd5Hr9ez/hZvzzuNsIDzB9h943PoYfN5JpvOMzFTOOVXDK+0b+0M0LuoC0Dkw8sku8/h3AgZKGMYKLnZUHNelAI0zRtd2EXnMVyp3rm9s8JDyt7OVovAjp+XoY6ELLba3of9RReZfrOIIDOR+aJoYAuuC5it0cmE57k5YbrgKjnnmKg9bgVfKoP/lBCyG7XNYoOl4yGb36NOblvkCbfxG5mbeTOpmOZdy4IGSRllkmyL2pu6PhckcDH+X1NvIZBWKRPh/6TFROT8uxAutSs+FF7ixFAkFiK10U6VYJ6L6tcipKh2LVXVfyrR4AsV3v5ZMK+VtTg6vv5Q7aFz4w1cIXMBKDo6u12drQRBMCmRw4vSVzBKzw6oYl9XLvZV3ETJDisHu23J3JswKodUnZbAtI5agHqQ6nYFUDjBjEDHJoFDiyMLklbfCkUyw4vWI9x2ZdUQSq+Kn6wcyBGuxlzywbjTptIg/y0PFmMgwFun892K0uHWHJmmkiQoCAghB5H36SGhCqdsGWse7K5581iWmnnnQHFc2CyUMrPCSKNZLhUN49R9Tr3T6hh5e3/p2wvW+3GmtfUd44KLePSBEWpQ0H/fnJa50C6wUwAEA4/Nz4ZK0bsBCVWfDKRUEh3rNXUfyEeue9B1PiR3YKPla8g47H3Y9z2jef0PvdsCOsMRhW6jpC/OFa4iEx6qSl2KWvTvn/XBbJeLVd+41YCk0IC/GGn3o4Za/JNLa9ii4vz3LTILUQ77yhwuNJq8+HXwspDu97O4UQy2X4BmzjYdtXZKWN9FAg9hxU8oA1iEtDN8moEPZ2vwpwhKHPv15EGNuH9xRPAY0HZqdppK4NBahD/ECba+2DQDermZhP+Xjxz6+ohXmwmHNoJqPsVokW3J4+nW3tVGjEEplJDZ5LBgElwpyuFLRJXlmuGdDScNGqlJM7Hh5o03kcr+8ndiK5ccNlNatCYQentKklsJ6b/PHFjiys8z1QM6zVbvHr9A9oQN1X1+gQhMQKHSWAYhsSYmQvWmVMc51ZbdNtBccRZHnYq4Hs08fAwMKMs1/2tZpoY3DcPXaCocUtBZ9FYHITL+BzZy7hf56gG1GtkijusYhmMdx6Vzr0irHxpZM3lSzFIiYHdboWCNei6UE2626u0i4wa+bXQBBThQNOmGshIGuVNNpDa/jSXSI37YwCk6BH3eHXGhN3pZ8jTWO5IuxM0LOat0j1bs/G2VX3ZPo8QXMyxZOJ0VlVSLGCFWz0tMp/UNAty0qLPHtwNLexpmANSKgeTkTStDi7UMjNRNWFfEjGALW3hW3J+NXC1mzFd8VS7QJYjVGxYlXV0+sTB24wTUKMHlu+rUG/ayCh2QVHB9ZKjKYmcjOPTu4oxqIbZfj1+RMBS3lC5L+LJN/op/hGTB0i2Y96XkOlewIEFqJxsQ/d4lywDP3lKndKkBDlIc7nWF6kalqjriBRYXr/cCAlgdtLh/Vp6hTTh0SI4GcG+SBJVXrRLO1kFHVE4uCcz56otn8NsqRPifnrbMPHj8OlpVGL5xg3Y2SYcyXxTiLbiJhVwNypKaT2OFb2npdsvSKi8EmFcvNZX7GEmjpcMJBmRwX6ffyk2scUDJ0t7YcQQXMflv3Bt7fnjEKhkfq9dpC9yhLTagl/9aav9erU4EOjw5U3hCLidV2tpliaHMFDwerNLvYpyfWf6re4NA5Yc7QAAA==)}
body{background:radial-gradient(ellipse at 68% 12%,#25133e 0%,transparent 42%),#090710;padding-bottom:calc(106px + env(safe-area-inset-bottom,0px))}
header{padding:9px 2px 6px}header small{color:#caa5fb}h1{font-size:36px;font-weight:650;letter-spacing:-1.3px}.subtitle{font-size:13px;color:var(--muted)}
.tabs{display:flex;overflow:auto;white-space:nowrap;gap:6px;border:0;background:transparent;padding:4px 0;margin:6px 0 11px;scrollbar-width:none}.tabs button{flex-shrink:0;border:1px solid #494055;background:#211a30;color:#d9d3e2;border-radius:99px;padding:8px 14px}.tabs button[aria-selected="true"]{background:linear-gradient(135deg,#6829ac,#a642d0);border-color:#b26cfa;color:#fff;box-shadow:0 3px 14px #9c3cf35c}
button{background:linear-gradient(135deg,#713abb,#9144bc);color:#fff;border-color:#9254ca}.secondary,#refresh,#close{background:#211b30;color:#eee;border-color:#483e58}
.hero{position:relative;overflow:hidden;border:1px solid #8261a8;border-radius:17px;min-height:145px;isolation:isolate;padding:15px;display:flex;flex-direction:column;justify-content:end;background:#281937;box-shadow:0 0 22px #6535ac30}.hero:before{content:"";position:absolute;inset:0;z-index:-2;background-image:var(--art);background-size:100% 180%;background-position:0 0}.hero:after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,#0b071bd9,#0b071b20),linear-gradient(0deg,#090611bd,transparent 70%)}.hero h2{font:700 29px/1.1 Georgia,serif;letter-spacing:-.7px}.hero p{max-width:250px;font-size:13px}.hero .position{display:inline-flex;color:#fff;font-size:11px;background:#1f142bba;border:1px solid #76618e;border-radius:12px;padding:6px 10px;align-self:start;margin-top:8px}
.section-head{display:flex;align-items:center;justify-content:space-between;margin:17px 0 9px;gap:8px}.section-head h2{font-size:19px;margin:0}.link{background:none;border:0;color:#d3afff;font-size:12px;min-height:36px;padding:4px 0;white-space:nowrap}
.catalog{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.place,.profile{min-width:0;text-align:left;background:linear-gradient(140deg,#292139,#171421);border:1px solid #50445c;border-radius:15px;overflow:hidden;padding:0;position:relative;box-shadow:0 6px 18px #0003}.place.active{border-color:#d29bff;box-shadow:0 0 11px #b958f17a}.place:disabled,.profile:disabled{opacity:.7}.art{height:88px;display:flex;align-items:center;justify-content:center;overflow:hidden;background:radial-gradient(ellipse at top,#6f497f,#29203e 60%,#191527);color:#eee}.art.gym,.art.restaurant,.art.waterfront{background-image:var(--art);background-repeat:no-repeat}.art.gym{background-size:200% 450%;background-position:0 71.4286%}.art.restaurant{background-size:200% 450%;background-position:100% 71.4286%}.art.waterfront{background-size:100% 450%;background-position:0 100%}.art svg{width:50px;height:50px;stroke:#e4c5ff;fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 8px #ad66ff)}.card-body{padding:10px;min-width:0}.card-body strong{display:block;color:white;font-size:14px;line-height:1.25}.card-body small{display:block;font-size:11px;margin-top:5px;color:#c1b6cf}.person-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.portrait{height:165px;background:radial-gradient(ellipse at 50% 20%,#74558c,#28213a 70%);display:flex;align-items:center;justify-content:center;color:#e8cfff;font-size:44px;overflow:hidden}.portrait img{width:100%;height:100%;object-fit:cover;object-position:center 25%}.profile .card-body{padding:10px}.badge-text{font-size:10px;color:#d3a9ff;margin-top:4px}
#map-shell{margin-top:12px}.map-shell{border-color:#645074}section{background:#1b1626;border-color:#443651}#position{color:#d5a9ff}.person{border-color:#443651}.invite{background:#30213f;border-color:#8151b2}
.bottom{position:fixed;z-index:5;left:50%;transform:translateX(-50%);bottom:calc(10px + env(safe-area-inset-bottom,0px));width:min(94%,540px);display:grid;grid-template-columns:repeat(5,minmax(0,1fr));padding:5px;border:1px solid #554564;border-radius:25px;background:#211a2ce8;-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);box-shadow:0 8px 30px #000a}.bottom button{background:none;border:0;border-radius:20px;color:#bdb2cf;display:flex;flex-direction:column;align-items:center;gap:2px;min-height:54px;padding:6px 0;font-size:10px;letter-spacing:-.25px}.bottom button span{font-size:21px;line-height:1.1}.bottom button[aria-selected="true"]{background:radial-gradient(ellipse,#633696,#36224d);color:#fff;box-shadow:0 0 10px #9c50d94d}.bottom button[aria-selected="true"] span{color:#e1b5ff}

.location-person{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid #443651}.mini-portrait{width:42px;height:48px;flex-shrink:0;display:grid;place-items:center;overflow:hidden;border-radius:10px;background:#423052;color:#e4c9ff}.mini-portrait img{width:100%;height:100%;object-fit:cover}.location-person strong{display:block;font-size:13px}.location-person small{display:block}.map-people{fill:#bda0ff;stroke:#271c38;stroke-width:1.2}.map-person-text{fill:#181123!important;font-size:9px!important;font-weight:800!important}.empty-state{grid-column:1/-1;color:var(--muted);padding:10px 0;font-size:12px}

.bottom{grid-template-columns:repeat(6,minmax(0,1fr));width:min(97%,560px)}.bottom button{font-size:clamp(8px,2.4vw,10px)}.bottom .phone-icon svg{height:22px;width:22px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}.phone-row{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid #443651}.phone-info{flex:1;min-width:0}.phone-info strong,.phone-info small{display:block}.phone-row button{font-size:12px;padding:7px 10px;min-height:44px}.phone-controls{display:flex;flex-wrap:wrap;gap:7px;margin:9px 0}.phone-controls button{flex:1;font-size:13px}.phone-hero{padding:18px;border:1px solid #76549c;background:radial-gradient(ellipse at 70% 0%,#503079,#1c162b 65%);border-radius:16px}.phone-hero h2{font-size:20px}#phone-status{min-height:20px;color:var(--muted);font-size:12px}

.dialogue{margin-top:12px;padding:12px;border:1px solid #6c4a8f;border-radius:16px;background:#171020}.dialogue h2{margin-bottom:8px}.dialogue-messages{display:flex;flex-direction:column;gap:8px;max-height:40vh;overflow:auto;overscroll-behavior:contain;padding:7px 2px}.bubble{max-width:90%;padding:10px 12px;border-radius:15px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.45;font-size:14px;background:#332744;align-self:flex-start}.bubble.mine{background:#7544aa;color:white;align-self:flex-end}.compose{display:flex;gap:8px;align-items:end;margin-top:8px}.compose textarea{width:100%;min-height:44px;max-height:120px;resize:vertical;border-radius:12px;padding:10px;background:#241b32;color:#fff;border:1px solid #5d4976;font:16px system-ui}.compose button{flex-shrink:0;min-height:44px}.compose textarea:disabled{opacity:.55}

#profile-wardrobe{display:flex;align-items:center;gap:8px;margin:6px 0 10px;color:#ecd3f3}
#profile-wardrobe[hidden]{display:none}
#profile-look{max-width:100%;min-height:44px;background:#1a1025;color:#fff;border:1px solid #765386;border-radius:8px;padding:0 10px;font:inherit}
.profile-detail{overflow:hidden;padding:0;border-color:#7855a1;box-shadow:0 12px 30px #0005}.profile-detail-art{height:clamp(240px,45vh,420px);background:radial-gradient(ellipse at 50% 30%,#5f427a,#21192f 75%);display:flex;align-items:center;justify-content:center;overflow:hidden}.profile-detail-art img{width:100%;height:100%;object-fit:contain;object-position:center;background:#191321}.profile-detail-art span{font-size:64px;color:#e5c7ff}.profile-detail-body{padding:16px}.profile-detail-body h2{font-size:25px;margin-bottom:8px}.profile-facts{display:grid;gap:8px;margin:12px 0}.profile-fact{background:#251d34;border:1px solid #443453;border-radius:12px;padding:12px}.profile-fact small{display:block;color:#b8a8ca;font-size:11px;margin-bottom:3px}.profile-fact strong{display:block;font-size:14px}.profile-detail-actions{display:grid;gap:8px}.profile-back{margin-top:5px;width:100%}.profile-detail-note{font-size:12px;line-height:1.5;color:var(--muted);margin:10px 0}

.profile-metrics{display:grid;gap:12px;margin:12px 0}.metric-caption{display:flex;justify-content:space-between;align-items:center;font-size:13px;color:#d9cbe8}.metric-track{height:6px;border-radius:20px;overflow:hidden;background:#3a2b48;margin-top:6px}.metric-fill{height:100%;border-radius:20px;background:linear-gradient(90deg,#7646bb,#d5a5ff)}.profile-fact strong{white-space:pre-wrap;overflow-wrap:anywhere}.profile-subheading{font-size:16px;margin:16px 0 6px}

.character-filter{margin:10px 0 14px;display:flex;gap:7px;overflow-x:auto;scrollbar-width:none}.character-filter button{white-space:nowrap;min-height:40px;padding:8px 13px;border-radius:22px;border:1px solid #554363;background:#251c35;color:#ddd0ee;font-size:12px}.character-filter button[aria-pressed="true"]{background:#713dab;color:#fff;border-color:#ad77e1}.character-presence{color:#c8afe9;font-size:11px;line-height:1.35}.character-list-summary{font-size:12px;color:#b9a5ce;margin:5px 0 12px}.profile-empty{grid-column:1/-1;background:#241a31;border:1px solid #473553;border-radius:15px;padding:16px;font-size:13px;color:#d0c0e0}

.calendar-filters{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.calendar-filter{width:100%;min-height:44px;background:#281d37;color:#eee;border:1px solid #67517c;border-radius:12px;padding:8px;font:14px system-ui}.calendar-day{font-size:14px;color:#d9b8ff;margin:18px 0 8px}.calendar-event{display:flex;gap:12px;padding:12px 0;border-top:1px solid #463450;align-items:flex-start}.calendar-time{min-width:78px;font-size:12px;color:#d9b8ff;line-height:1.55}.calendar-info{flex:1;min-width:0}.calendar-info strong,.calendar-info small{display:block;overflow-wrap:anywhere}.calendar-info small{margin-top:4px;color:#c1b2d2}.calendar-info button{font-size:12px;margin-top:8px;padding:7px 10px;min-height:36px}.calendar-portrait{width:42px;height:48px;flex-shrink:0;border-radius:10px;overflow:hidden;background:#3a294c}

.story-controls{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.story-controls button{min-height:44px;flex:1}.story-adult-option{display:flex;align-items:center;gap:8px;min-height:44px;width:fit-content}.story-adult-option input{width:20px;height:20px;accent-color:var(--accent)}.story-compose textarea{width:100%;box-sizing:border-box;border:1px solid #634a80;border-radius:12px;background:#281d36;color:#fff;padding:10px;font:16px system-ui;resize:vertical;margin:5px 0 10px}.story-people{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:10px 0}.story-people button{display:flex;align-items:center;gap:6px;min-width:0;padding:7px;font-size:12px}.story-people button[aria-pressed="true"]{border:1px solid #c395ff;background:#563282}.story-state{font-size:12px;color:#cebadf;min-height:20px;white-space:pre-wrap}

.story-transcript{margin:12px 0;padding:12px;background:#1f162d;border:1px solid #634a80;border-radius:16px}.story-transcript h3{margin:10px 0}.story-transcript-scene{white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;color:#cebadf}.story-transcript-messages{overflow-anchor:none;display:flex;flex-direction:column;gap:10px;max-height:58vh;overflow-y:auto;padding:10px 0}.story-message{align-self:flex-start;border-radius:14px;background:#31223f;padding:10px;max-width:90%;overflow-wrap:anywhere;white-space:pre-wrap;font-size:14px}.story-message.mine{align-self:flex-end;background:#573079}.story-message strong{display:block;color:#e3c9ff;font-size:12px;margin-bottom:5px}.story-message p{margin:0}.story-roster{display:flex;flex-wrap:wrap;gap:8px}.story-roster-person{display:flex;align-items:center;gap:6px;font-size:12px}

.story-send-row{display:flex;align-items:flex-end;gap:8px;margin-top:12px}.story-send-row textarea{flex:1;min-width:0;min-height:44px;background:#281d36;color:#fff;border:1px solid #634a80;border-radius:12px;font:16px system-ui;padding:10px;box-sizing:border-box;resize:vertical}.story-send-row button{min-height:44px;flex-shrink:0}
html[data-story-keyboard] .bottom{visibility:hidden}
html[data-story-keyboard] #story-transcript{padding-bottom:86px}
html[data-story-keyboard] #story-send-row{position:fixed;z-index:20;top:var(--story-compose-bottom);left:var(--story-compose-left);width:var(--story-compose-width);margin:0;padding:7px;transform:translateY(-100%);background:#20192c;border:1px solid #735991;border-radius:13px;box-shadow:0 6px 26px #090610ad}
html[data-story-keyboard] #story-draft{resize:none;max-height:min(65px,18dvh)}


.call-header{text-align:center}.call-topline{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;color:#d9c9ee;font-variant-numeric:tabular-nums}.call-connection{display:inline-flex;align-items:center;gap:6px;min-width:0}.call-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#79e0ad;box-shadow:0 0 9px #79e0ad88;flex:none}.call-dot.waiting{background:#e2bf7b;box-shadow:none}.call-topline button{padding:0;width:38px;min-height:36px;font-size:19px;flex-shrink:0}.call-avatar{display:flex;justify-content:center;margin:10px auto 6px}.call-avatar .mini-portrait{height:84px;width:84px;border-radius:50%;overflow:hidden;border:2px solid #aa7ad8;box-shadow:0 0 18px #9562c44d;background:#51316c;flex-shrink:0}.call-avatar .mini-portrait img{width:100%;height:100%;object-fit:cover;object-position:center 25%}.call-avatar .mini-portrait span{font-size:30px}.call-header h2{margin:4px 0;font-size:24px}.phone-hero.call-focused{padding:10px 14px;text-align:center}.call-focused #phone-status{min-height:0;margin:3px 0}.call-focused #phone-live .entry{text-align:left}.call-dock{position:sticky;bottom:calc(78px + env(safe-area-inset-bottom,0px));z-index:4;display:flex;gap:10px;padding:10px 0 6px;background:#100b19}.call-dock button{flex:1;min-height:46px;border-radius:24px;font-weight:650}.call-dock .call-hangup{background:#bc3047;border-color:#e35a6c;color:white}.call-dock .call-hold{background:#413052;border-color:#775797;color:white}#phone-panel .dialogue{margin-top:8px}#phone-panel .dialogue-messages{max-height:46vh;max-height:46dvh}
#city-visual-image button{display:block;width:100%;padding:0;border:0;background:#15101d;cursor:zoom-in}
#city-visual-image img{display:block;width:100%;max-height:360px;object-fit:contain}
#city-visual-viewer{box-sizing:border-box;width:calc(100% - 16px);max-width:none;height:calc(100% - 16px);height:calc(100dvh - 16px);max-height:none;margin:auto;padding:max(8px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));border:0;border-radius:12px;background:#100c17;color:#fff;overflow:hidden}
#city-visual-viewer[open]{display:grid;grid-template-rows:auto minmax(0,1fr);gap:8px}
#city-visual-viewer::backdrop{background:rgba(0,0,0,.82)}
#city-visual-close{justify-self:end}
#city-visual-large{display:block;width:100%;height:100%;object-fit:contain}
#operator-dialog{width:min(96%,650px);max-height:92dvh;background:#100b19;color:#f4f1fc;border:1px solid #554563;border-radius:16px;padding:14px;overflow:auto}#operator-dialog::backdrop{background:#000b}.operator-top{display:flex;align-items:center;justify-content:space-between;gap:8px}.operator-metrics,.operator-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:10px 0}.operator-tabs{grid-template-columns:repeat(3,minmax(0,1fr))}.operator-tabs button[aria-pressed=true]{border-color:#65d9ad;color:#65d9ad}.operator-metric{background:#20192c;border-radius:10px;padding:9px}.operator-metric strong{display:block;color:#65d9ad;font-size:23px}.operator-search{width:100%;margin:8px 0;padding:10px;border:1px solid #554563;background:#15101d;color:inherit;border-radius:8px}.operator-entry{border-top:1px solid #443751;padding:10px 0;overflow-wrap:anywhere}.operator-entry small{display:block}.operator-entry p{margin:3px 0}
.commerce-panel{padding:14px;border:1px solid #634a83;border-radius:16px;background:#1a1428;margin:12px 0}.commerce-panel h2,.commerce-panel h3{margin:0 0 6px}.commerce-panel p{margin:4px 0}.commerce-balance{font-size:clamp(23px,7vw,34px);font-weight:750;color:#c4edb9;font-variant-numeric:tabular-nums}.commerce-row{padding:8px 0;border-top:1px solid #423350;overflow-wrap:anywhere}.commerce-row small{display:block}.commerce-actions,.commerce-controls{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:4px 0}.commerce-controls>*{min-width:0}.commerce-actions span{min-width:16px;text-align:center}.commerce-panel button{min-height:44px;font-size:12px}.commerce-panel button[aria-pressed="true"]{border-color:#bf97ff;background:#4b326c}.commerce-field{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:5px 0;font-size:12px}.commerce-field input,.commerce-field select{min-width:0;max-width:100%;background:#281d38;color:#fff;border:1px solid #6d5589;border-radius:8px;padding:8px;min-height:44px}.commerce-field input{width:125px}.commerce-confirm{padding:8px;margin:6px 0;border:1px solid #cfa979;border-radius:9px;background:#30253c}.commerce-confirm strong{display:block;margin-bottom:5px}.commerce-confirm button{margin-right:5px}#commerce-status:empty{display:none}#commerce-refresh{margin-top:8px}
.venue-interior{margin:12px 0 15px;position:relative;overflow:hidden;border:1px solid var(--venue-edge,#726680);border-radius:14px;isolation:isolate;background:#191620;aspect-ratio:16/9}
.venue-interior[hidden]{display:none}
.venue-interior img{display:block;width:100%;height:100%;position:absolute;inset:0;object-fit:cover}
.venue-interior figcaption{position:absolute;inset:auto 0 0;padding:24px 12px 10px;background:linear-gradient(transparent,rgba(13,11,21,.93));font-size:12px;font-weight:650;color:#fff;letter-spacing:.025em}
.venue-interior.cityhall,.art.cityhall{--venue-edge:#9bc6d8}.venue-interior.bank,.art.bank{--venue-edge:#88d2af}.venue-interior.stripclub,.art.stripclub{--venue-edge:#eb80b6}
.art.cityhall,.art.bank,.art.stripclub{color:var(--venue-edge);background:linear-gradient(150deg,#2c2d44,#1b1828)}
.art.cityhall svg,.art.bank svg,.art.stripclub svg{color:inherit;stroke:currentColor}
.venue-visit{display:flex;align-items:center;justify-content:space-between;gap:8px 14px;flex-wrap:wrap;margin:0 0 12px}
.venue-visit[hidden],.venue-visit [hidden],#venue-people-title[hidden]{display:none}
.venue-tag{display:inline-flex;align-items:center;border-radius:20px;padding:4px 10px;font-size:12px;font-weight:650;background:#183c34;color:#b5eddb}
.venue-tag[data-state="closed"]{background:#462b3d;color:#ffd9e9}
.venue-tag[data-state="preview"]{background:#302846;color:#e5d7ff}
.venue-visit button{min-height:44px}
#venue-people-title{margin:16px 0 3px;padding-top:12px;border-top:1px solid #443651;font-size:15px}
.city-view-window{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;color:var(--text);background:#100b1b;overscroll-behavior:contain}
.city-view-window::backdrop{background:#100b1b}
#city-location-window{overflow:hidden;isolation:isolate;inset:auto;top:var(--city-view-top,0px);left:var(--city-view-left,0px);width:var(--city-view-width,100%);height:var(--city-view-height,100%);max-inline-size:100%}
#city-room-picker{pointer-events:auto;margin:8px 0 0;width:min(100%,620px);max-height:min(28dvh,160px);overflow:auto;overscroll-behavior:contain;color:#fff4ea;background:#1a1025ed;border:1px solid #765386;border-radius:12px;padding:8px}
#city-room-list{display:flex;flex-wrap:wrap;gap:6px;margin:0}
#city-room-list button{white-space:normal;min-height:44px;background:#2c1f3b;border-color:#785c94;color:#fff4ea}
#city-room-status{margin:0 0 5px;color:#e3cce9}
#city-room-status:empty{display:none}

#city-sofia-wardrobe{width:max-content;max-width:100%;margin-top:8px;padding:5px 8px;background:#1a1025ea;border:1px solid #765386;border-radius:10px;color:#fff}
#city-sofia-wardrobe label{display:block;color:#ecd3f3;font-size:12px}
#city-sofia-wardrobe select{max-width:100%;min-height:44px;background:transparent;color:inherit;font:inherit;border:0;border-radius:6px}
#city-sofia-wardrobe option{background:#24182e;color:#fff}
#city-sofia-wardrobe-note:empty{display:none}
#city-sofia-gym-pose{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:3px}
#city-sofia-gym-pose[hidden]{display:none}
#city-sofia-gym-pose button{min-height:44px;font-size:12px;padding:3px 8px}
#city-sofia-gym-pose button[aria-pressed="true"]{border-color:#e8cffa}

#city-location-background,.city-location-shade,.city-location-placeholder{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#city-gym-open{margin-top:8px;color:#0e2729;background:#74e9d8;border:1px solid #9af4df;box-shadow:0 6px 24px #151324b0}
#city-gym-note{font-size:12px;max-width:31ch;color:#fff}
#city-gym-dialog{max-width:none;max-height:none;width:100vw;height:100dvh;margin:0;padding:0;border:0;background:#131828;color:#f8f2e9;overflow:hidden}
#city-gym-dialog::backdrop{background:#121721}
.city-gym-stage{position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:none;cursor:grab}
.city-gym-stage:active{cursor:grabbing}.city-gym-stage:focus-visible{outline:2px solid #88f3e1;outline-offset:-3px}
.city-gym-top,.city-gym-bottom{position:absolute;z-index:1;left:0;right:0;padding-inline:max(14px,env(safe-area-inset-left));pointer-events:none}
.city-gym-top button,.city-gym-bottom button{pointer-events:auto}
.city-gym-top{top:0;padding-top:max(12px,env(safe-area-inset-top));padding-bottom:36px;background:linear-gradient(#0b1019ed,transparent)}
.city-gym-bottom{bottom:0;padding-top:22px;padding-bottom:max(13px,env(safe-area-inset-bottom));background:linear-gradient(transparent,#0b1019f5 38%)}
.city-gym-title{margin:8px 0 0;font:650 clamp(24px,6vw,36px)/1.07 Georgia,serif;text-shadow:0 2px 6px #000}
.city-gym-eyebrow{font-size:10px;font-weight:800;color:#85e7db;letter-spacing:1.9px;margin:12px 0 0}
.city-gym-help{margin:3px 0 8px;color:#e5e9f4;font-size:12px;text-shadow:0 1px 5px #000}
#city-gym-controls{display:flex;flex-wrap:wrap;gap:6px;max-width:580px}
#city-gym-controls button,#city-gym-close{background:#262438e8;border:1px solid #5b627d;color:#fff;min-height:44px;padding:8px 11px;font-size:13px;border-radius:12px}
#city-gym-controls button[aria-pressed=true]{background:#69ddca;color:#101724;border-color:#94f0df}
#city-gym-map{background:#262438e8;border:1px solid #5b627d;color:#fff;min-height:44px;padding:8px 11px;font-size:13px;border-radius:12px}
.city-gym-topline{display:flex;justify-content:space-between;align-items:center;gap:6px;max-width:680px}
.city-gym-people{display:flex;align-items:center;gap:6px;margin:6px 0;max-width:560px;pointer-events:auto}
.city-gym-people select{min-width:0;max-width:min(100%,290px);min-height:40px;padding:5px 8px;border:1px solid #627686;border-radius:9px;color:#fff;background:#1f2332;font:inherit;font-size:16px}
#city-gym-talk{min-width:44px;min-height:40px;padding:6px 10px;background:#74e9d8;color:#142222}
#city-gym-status-text{max-width:46ch}
@media (max-height:460px){.city-gym-stage{height:100%}.city-gym-bottom .city-gym-help{display:none}.city-gym-people{margin:2px 0}.city-gym-bottom{background:linear-gradient(transparent,#0b1019ed 50%)}}

#city-gym-status{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;color:#b9f4ee;padding:24px;text-align:center}
@media (max-height:460px){.city-gym-top{padding-bottom:17px}.city-gym-eyebrow{margin-top:4px}.city-gym-title{font-size:20px;margin-top:3px}.city-gym-bottom{padding-top:8px}}
#city-location-background{z-index:-3;object-fit:cover;object-position:center}
#city-location-background[src^="/city-venue-art/gymshower-"],#city-location-background[src^="/city-venue-art/homebathroom-"]{object-position:93% center}
@media (orientation:portrait){#city-location-background[src^="/city-venue-art/stripclubrestroom-"]{object-position:17% center}}
.city-location-placeholder{z-index:-4;background:radial-gradient(ellipse at 48% 46%,hsl(var(--place-hue,257) 30% 31%),transparent 65%),linear-gradient(155deg,#150d21,#0c101b)}
#city-location-symbol{position:absolute;width:min(56vw,350px);height:min(56vw,350px);left:50%;top:45%;transform:translate(-50%,-50%);opacity:.28;fill:none;stroke:#e2d6ff;stroke-width:.7;stroke-linecap:round;stroke-linejoin:round}
.city-location-shade{z-index:-2;background:linear-gradient(180deg,#0b0615db 0%,transparent 34%,transparent 45%,#080510e8 100%)}
.city-location-screen{height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:max(14px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) max(14px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left))}
.city-window-tools,.city-window-header{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.city-window-tools{justify-content:flex-end}
#city-location-window .city-window-header,#city-location-window .city-window-tools,.city-location-top,.city-location-lower{min-width:0;max-width:100%}
#city-location-window .city-window-header button{max-width:100%;overflow-wrap:anywhere}
.city-window-tools button,.city-window-header button{background:#181023f0;border-color:#857394;color:#fff}
.city-location-lower{width:min(100%,720px);margin:0 auto}
#city-npc-panel{position:relative;z-index:5;max-height:42dvh;overflow:auto;pointer-events:auto;background:#170d27f5;border:1px solid #80639b;border-radius:14px;padding:10px;margin:0 0 8px}
#city-npc-panel form{display:grid;gap:5px}#city-npc-panel textarea{width:100%;min-height:44px;font-size:16px}#city-npc-panel button{min-height:44px}#city-npc-lines p{white-space:pre-wrap}
@media(orientation:landscape) and (max-height:520px){#city-npc-panel{max-height:57dvh}}

#city-full-location-actions .invite button{min-height:44px}
.city-location-kicker{color:#e2c8fc;font-size:11px;font-weight:750;letter-spacing:.13em;text-transform:uppercase}
#city-full-location-title{font:650 clamp(25px,6vw,43px)/1.08 Georgia,serif;text-shadow:0 2px 6px #000;margin:0 0 7px}
#city-full-location-note{font-size:12px;color:#d9cce9}
#city-full-location-actions{max-height:39vh;max-height:39dvh;overflow:auto;overscroll-behavior:contain;border:1px solid #6b547e;border-radius:15px;background:#120d20ed;padding:0 11px 6px}
#city-full-location-actions .person button{min-height:44px}
#city-full-location-actions #city-bank-open{margin:8px 0}
#city-map-window{padding:max(14px,env(safe-area-inset-top)) 12px max(16px,env(safe-area-inset-bottom));overflow-y:auto;background:radial-gradient(circle at 60% 20%,#2c2141,#100b1a 72%)}
.city-map-contents{width:min(100%,680px);margin:0 auto}
#city-map-window #map{max-height:min(51vh,480px)}
#city-map-window .city-window-header{margin-bottom:10px}
#city-map-window #map-shell .map-shell{margin-top:8px}
#city-map-destinations{display:flex;flex-wrap:wrap;gap:6px;max-height:124px;overflow:auto;margin-top:8px}
#city-map-destinations button{font-size:12px;padding:7px 10px;background:#241a34;border-color:#5c4b71}
#city-map-destinations button[aria-pressed="true"]{border-color:#e1c0ff;background:#4b286d}
#city-map-route{margin-top:10px;padding:11px;border:1px solid #574365;border-radius:13px;background:#1a1428}
#city-map-route-text{overflow-wrap:anywhere}
#city-map-step{margin-top:6px;width:100%}
#map .planned-route{stroke:#f9d991;stroke-width:3;stroke-linecap:round}
#city-location-open{align-self:flex-start;margin-top:8px}
#city-location-controls{flex-wrap:wrap;margin:8px 0}
.city-location-screen{gap:7px}
.city-location-top,.city-location-lower{position:relative;z-index:2;pointer-events:none}
.city-location-top button,.city-location-lower #city-full-location-actions{pointer-events:auto}
.city-location-identity{margin-top:9px;max-width:min(100%,555px);text-shadow:0 1px 5px #090511}
.city-location-identity #city-full-location-title{margin:0 0 3px}
.city-location-identity #city-full-location-kicker{margin:0 0 3px}
.city-location-identity #city-full-location-note{margin:0}
#city-full-location-actions{max-height:24vh;max-height:24dvh}
#city-location-window{--city-floor:68%;--city-cast-h:min(24vh,175px);--city-cast-h:min(24dvh,175px);--city-depth-base:min(24dvh,175px);--city-depth-unit:min(4dvh,32px);--city-cast-w:min(94%,760px);--city-cast-x:50%}
.city-cast-layer{position:absolute;z-index:1;top:calc(var(--city-floor) - .948 * var(--city-depth-base) - var(--city-depth-unit));left:var(--city-cast-x);transform:translateX(-50%);display:flex;align-items:flex-start;justify-content:center;justify-content:safe center;gap:clamp(2px,2vw,16px);overflow-x:auto;overflow-y:hidden;width:var(--city-cast-w);padding:0 3px 4px;scrollbar-width:thin}
.city-cast-layer:empty{pointer-events:none}
.city-cast-layer{padding-top:0;min-height:calc(var(--city-depth-base) * 1.15 + var(--city-depth-unit) + 32px);max-width:var(--city-cast-w)}
/* In portrait the actions always start below the calibrated contact plane. */
.city-location-lower{max-height:max(56px,calc(100% - var(--city-floor) - 33px));overflow:auto;overscroll-behavior:contain}
.city-location-lower>*{pointer-events:auto}
#city-location-window{--city-cast-x:var(--floor-x,50%);--city-cast-w:min(var(--floor-w,94%),760px);--city-floor:var(--floor-y,68%)}
.city-cast-layer{--cast-art-scale:var(--floor-scale,1)}
@media(orientation:portrait){
 #city-location-window[data-compact-floor] .city-cast-layer{gap:3px}
 #city-location-window[data-compact-floor] .city-cast-sprite{min-width:0;grid-template-columns:minmax(0,1fr);flex-basis:calc((100% - 9px) / var(--cast-visible-count,1))}
 #city-location-window[data-compact-floor] .city-cast-name{padding-inline:3px}
}
#city-location-window[data-architectural-plate]{--city-cast-x:var(--ref-x);--city-cast-w:var(--ref-width);--city-floor:var(--ref-y);--city-depth-base:var(--ref-base)}
#city-location-window[data-architectural-plate] .city-cast-layer{--cast-art-scale:1;gap:3px}
#city-location-window[data-architectural-plate] .city-cast-sprite{min-width:0;grid-template-columns:minmax(0,1fr);flex-basis:calc((100% - 9px) / var(--cast-visible-count,1))}
#city-location-window[data-architectural-plate] .city-cast-name{padding-inline:4px;font-size:10px}
#city-location-window[data-architectural-plate] .city-cast-sprite :is(img.city-cutout,svg){max-width:none;justify-self:center}
#city-location-window[data-architectural-plate][data-fit-group] .city-cast-layer{overflow:visible}
@media(orientation:portrait){
 #city-location-window[data-architectural-plate] #city-sofia-wardrobe label{display:none}
 #city-location-window[data-architectural-plate] #city-sofia-wardrobe{padding-block:3px;margin-top:5px}
 /* Preserve the measured figure height: a long/translated room header
    scrolls above the cast instead of covering faces or scaling people down. */
 #city-location-window[data-fit-architectural-header] .city-location-top{max-height:calc(var(--ref-header-max) - max(14px,env(safe-area-inset-top)));overflow:auto;overscroll-behavior:contain;pointer-events:auto}
 #city-location-window[data-fit-architectural-header] :is(.city-window-header,.city-window-tools){gap:4px}
 #city-location-window[data-fit-architectural-header] .city-window-header button{font-size:12px;padding-inline:7px;min-height:44px}
 #city-location-window[data-fit-architectural-header] .city-location-identity{margin-top:5px}
 #city-location-window[data-fit-architectural-header] #city-full-location-title{font-size:clamp(20px,5.6vw,27px)}
}
@media(orientation:portrait) and (max-height:680px){
 #city-location-window .city-location-identity{max-height:24dvh;overflow:auto;pointer-events:auto;overscroll-behavior:contain}
}
#city-venue-condition{max-width:min(100%,520px);padding:4px 7px;background:#100b1de8;color:#f5e8ff;border-radius:6px;margin-top:5px;font-size:12px}
#city-quiet-presence{display:flex;flex-wrap:wrap;gap:4px 8px;max-width:min(100%,520px);margin-top:5px;font-size:12px;color:#f5e8ff}
#city-quiet-presence p{margin:0;padding:2px 6px;border-radius:6px;background:#100b1de8}
.city-cast-layer .city-cast-sprite{--city-cast-h:calc(var(--city-depth-base) * var(--sprite-depth-scale,1) * var(--cast-art-scale,1));margin-top:calc(var(--city-depth-unit) + .948 * var(--city-depth-base) - .948 * var(--city-cast-h) + var(--sprite-depth-offset,0px));position:relative;z-index:1}
.city-cast-layer .city-cast-sprite img.city-cutout{filter:brightness(var(--sprite-depth-light,1)) saturate(.95) drop-shadow(0 1px 2px #10091466)}
.city-cast-layer .city-cast-sprite:has(img.city-cutout):before{height:clamp(4px,1.4dvh,10px);width:60%;left:20%;transform:translateY(-28%);background:radial-gradient(ellipse,#0e0919c4 0%,#1e142572 47%,transparent 75%);filter:blur(1px)}
#city-location-window[data-location-depth] .city-location-shade{background:linear-gradient(180deg,#0b0615db 0%,transparent 30%,transparent 44%,rgb(8 5 16 / var(--city-ground-shade,.3)) 78%,#080510e8 100%),radial-gradient(ellipse at 50% 46%,transparent 40%,rgb(14 10 21 / var(--city-edge-shade,.12)) 100%)}
.story-stage[data-location-depth]:not([data-depth]):not([data-framing]) .story-stage-cast{inset:calc(7% + (1 - var(--story-scale,1)) * 14%) 3% calc(100% - var(--story-floor,87%))}
.story-stage[data-location-depth]:not([data-depth]):not([data-framing]) .story-stage-person{height:calc(100% * var(--story-person-scale,1));margin-bottom:var(--story-person-offset,0px)}
.story-stage[data-location-depth]:not([data-depth]):not([data-framing]) .story-stage-person:before{bottom:var(--story-contact-bottom,16px);height:8px;filter:blur(1.2px);background:radial-gradient(ellipse,#0f0918be 0%,#140d236d 47%,transparent 76%)}
.story-stage[data-location-depth]:not([data-depth]):not([data-framing]) .story-stage-cast[data-count="1"] .story-stage-person:before{--story-contact-bottom:-1px}
.story-stage[data-location-depth]:not([data-depth]):not([data-framing]):after{background:linear-gradient(0deg,#100914a8 0%,transparent 31%),radial-gradient(ellipse at 50% 42%,transparent 56%,rgb(14 10 21 / var(--city-edge-shade,.12)))}

.city-cast-sprite{flex:0 0 auto;min-width:52px;min-height:44px;max-width:122px;display:grid;justify-items:center;gap:1px;padding:0 1px;border:0;border-radius:10px;background:none;color:#fff;box-shadow:none}
.city-cast-sprite svg{display:block;width:calc(.51 * var(--city-cast-h));height:var(--city-cast-h);overflow:visible;filter:drop-shadow(0 3px 6px #170e2799)}
.city-cast-sprite .city-cast-name{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#100b1de8;color:#fff;border:1px solid #736086;border-radius:14px;padding:2px 8px;font-size:12px}
.city-cast-sprite:focus-visible .city-cast-name,.city-cast-sprite:hover .city-cast-name{border-color:#f5ddff}
.city-cast-sprite:disabled{opacity:.68}
#city-full-location-actions .mini-portrait{display:none}
.city-location-placeholder:after{content:"";position:absolute;inset:64% 0 0;background:linear-gradient(180deg,#100b1b06,#100b1b 92%);border-top:1px solid #c9abef19}
@keyframes city-cast-arrives{from{opacity:0}to{opacity:1}}
@media(prefers-reduced-motion:no-preference){.city-cast-sprite{animation:city-cast-arrives .22s ease-out both}}
@media(orientation:landscape) and (max-height:520px){
  #city-location-window{--city-cast-w:var(--floor-land-w,49%);--city-cast-x:var(--floor-land-x,73%);--city-floor:var(--floor-land-y,85%);--city-cast-h:min(30dvh,118px);--city-depth-base:min(30dvh,118px);--city-depth-unit:min(4dvh,16px)}
  .city-cast-layer{--cast-art-scale:var(--floor-land-scale,1)}
 #city-location-window[data-architectural-plate] .city-cast-layer{--cast-art-scale:1}
  #city-location-window .city-location-identity{width:44%;max-height:34dvh;overflow:auto;pointer-events:auto;overscroll-behavior:contain}
  .city-location-lower{align-self:flex-start;margin-left:0;margin-right:auto;width:44%;max-height:48dvh;overflow:auto}
  #city-full-location-actions{max-height:42dvh}
}
.city-cast-layer[data-approach="true"]{overflow:visible}
.city-cast-sprite[data-approaching="true"]{position:relative;z-index:10;opacity:1;transform-origin:50% 87%}
#city-location-meet-note{max-width:max-content;border:1px solid #6b547e;border-radius:11px;background:#120d20ed;color:#fff;padding:6px 9px;margin:0 0 6px}
.story-nearby-speaker{display:flex;align-items:center;gap:10px;border:1px solid #604b76;border-radius:12px;padding:8px 11px;background:#241833;margin:8px 0}
.story-nearby-speaker svg,.story-nearby-speaker img.city-cutout{width:37px;height:40px;flex-shrink:0;object-fit:cover;object-position:50% 14%}
.story-nearby-speaker strong,.story-nearby-speaker small{display:block}
.story-stage{position:relative;isolation:isolate;overflow:hidden;margin:12px 0;border-radius:14px;border:1px solid #6c4e7a;background:#221a2b;height:clamp(235px,39dvh,405px)}
.story-stage-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center}
.story-stage[data-framing]{height:auto;min-height:0;aspect-ratio:4 / 3;max-height:min(68dvh,560px);background:#15101a}
.story-stage[data-framing] .story-stage-bg{object-fit:contain}
.story-stage[data-framing]:after{display:none}
.story-stage-depth{position:absolute;inset:0;pointer-events:none;z-index:0;overflow:hidden}
.story-stage-depth[hidden]{display:none}
.story-stage-depth img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center}
.story-stage[data-depth="hall"]{touch-action:pan-y}
.story-stage[data-depth="hall"] .story-stage-bg,
.story-stage[data-depth="hall"] .story-stage-depth img{transform:translateX(var(--hall-middle,0px)) scale(1.038);transition:transform 150ms ease-out}
.story-stage[data-depth="hall"] .story-stage-depth .hall-far{transform:translateX(var(--hall-far,0px)) scale(1.038);filter:blur(1.8px) brightness(.93) saturate(.88);mask-image:radial-gradient(ellipse 32% 38% at 65% 49%,#000 10%,#000d 48%,transparent 94%)}
.story-stage[data-depth="hall"] .story-stage-depth .hall-near{transform:translateX(var(--hall-near,0px)) scale(1.038);filter:brightness(.86) saturate(1.12);mask-image:linear-gradient(90deg,#000 0%,#000d 7%,transparent 26%,transparent 81%,#000d 93%,#000 100%)}
.story-stage[data-depth="hall"] .story-stage-cast{transform:translateX(var(--hall-actor,0px));transition:transform 150ms ease-out}
@media(prefers-reduced-motion:reduce){.story-stage[data-depth="hall"] .story-stage-bg,.story-stage[data-depth="hall"] .story-stage-depth img,.story-stage[data-depth="hall"] .story-stage-cast{transition:none}}
.story-stage:after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,#100914a8 0%,transparent 34%);pointer-events:none;z-index:1}
.story-stage-cast{position:absolute;inset:6% 3% 12%;z-index:2;display:flex;align-items:end;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x proximity;scrollbar-width:thin}
.story-stage-cast:not(.story-stage-overflow){justify-content:center;overflow:hidden}
.story-stage-person{position:relative;isolation:isolate;flex:0 0 42%;min-width:0;height:100%;display:grid;grid-template-rows:minmax(0,1fr) auto;justify-items:center;align-items:end;scroll-snap-align:center}
.story-stage-cast[data-count="1"] .story-stage-person{flex-basis:52%;height:100%;grid-template-rows:minmax(0,1fr)}
/* Keep the resident on the left pavement instead of the foreground lamp. */
.story-stage[data-layout="residential-single"]:not([data-depth]):not([data-framing]) .story-stage-cast[data-count="1"]{inset:23% 0 17% 0;overflow:visible}
.story-stage[data-layout="residential-single"]:not([data-depth]):not([data-framing]) .story-stage-cast[data-count="1"] .story-stage-person{position:absolute;left:28%;bottom:0;width:38%;height:100%;transform:translateX(-50%);margin:0}
.story-stage[data-layout="residential-single"] .story-stage-person:before{left:50%;width:35%;transform:translateX(-50%);height:7px;opacity:.72}
.story-stage[data-layout="residential-single"] .story-stage-person img{filter:drop-shadow(0 1px 2px #16121c71)}

/* The home hall image is a perspective plate, not a generic card.
   Anchor Sofia on the visible runner, clear of the bench and wall lights. */
.story-stage[data-composition="home-sofia"] .story-stage-cast{inset:7.5% 3% 7.5% 27%;overflow:visible}
.story-stage[data-composition="home-sofia"] .story-stage-label{top:8px;bottom:auto}
.story-stage[data-composition="home-sofia"] .story-stage-person img{position:relative;z-index:1;filter:brightness(.91) saturate(.89) sepia(.15)}
.story-stage[data-composition="home-sofia"] .story-stage-person:before{bottom:-2px;left:50%;width:clamp(28px,29%,55px);height:7px;transform:translateX(-50%);background:radial-gradient(ellipse,#1b0e08dc 0%,#2c170ca0 38%,transparent 77%);filter:blur(.9px);z-index:0}
.story-stage[data-composition="home-sofia"] .story-stage-person:after{content:"";position:absolute;bottom:-6px;left:50%;width:clamp(42px,48%,76px);height:17px;border-radius:50%;transform:translateX(-32%) rotate(9deg);background:radial-gradient(ellipse,#28170b78 0%,#2d1a0e30 55%,transparent 76%);filter:blur(2px);pointer-events:none;z-index:-1}
@media(max-width:520px){
.story-stage[data-composition="home-sofia"] .story-stage-cast{left:23%;right:3%}
.story-stage[data-composition="home-sofia"] .story-stage-label{gap:4px;font-size:10px;max-width:51%}
.story-stage[data-composition="home-sofia"] .story-stage-label span{padding:3px 6px}
}
.story-stage-cast[data-count="1"] .story-stage-name{display:none}
.story-stage-cast[data-count="3"] .story-stage-person{flex-basis:32%}
.story-stage-person:before{content:"";position:absolute;bottom:15px;width:50%;height:5px;border-radius:50%;background:#130b19b0;filter:blur(3px);z-index:-1}
.story-stage-cast[data-count="1"] .story-stage-person:before{bottom:0}
.story-stage-person img,.story-stage-person svg{width:100%;height:100%;min-height:0;object-fit:contain;object-position:center bottom;filter:drop-shadow(0 3px 4px #130a2899)}
.story-stage-name{font-size:11px;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:1px 5px;color:#fff4ea;text-shadow:0 1px 4px #100914;background:#1a1025ce;border-radius:8px}
.story-stage-label{position:absolute;z-index:3;left:9px;bottom:8px;display:flex;gap:6px;max-width:95%;align-items:center;font-size:11px;color:#fff4ea}
.story-transcript:has(#city-story-stage:not([hidden])) .story-roster-featured{display:none}
.story-stage-label span{padding:4px 8px;border-radius:20px;background:#1a1025ce;border:1px solid #765386;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* A story can remain in the scene instead of shrinking the room into a card. */
html[data-city-full-story],html[data-city-full-story] body{overflow:hidden}
html[data-city-full-story] .bottom{visibility:hidden}
#story-transcript[data-full]{position:fixed;z-index:16;top:var(--story-view-top,0px);left:var(--story-view-left,0px);width:var(--story-view-width,100%);height:var(--story-view-height,100dvh);max-width:100%;margin:0;padding:0;border:0;border-radius:0;display:grid;grid-template-rows:auto minmax(0,1fr) auto auto;overflow:hidden;isolation:isolate;background:#110d18}
#story-transcript[data-full] .story-stage{position:absolute;inset:0;z-index:0;height:auto;max-height:none;min-height:0;aspect-ratio:auto;margin:0;border:0;border-radius:0}
#story-transcript[data-full] .story-stage .story-stage-bg{object-fit:cover}
/* Keep both bedroom actors in the picture area, not behind the chat overlay. */
.story-stage[data-layout="bedroom-duo"] .story-stage-bg{object-position:center 67%}
/* Match the generic depth rule's exclusions so the bedroom foreground wins.
   The figures' feet belong on the lower floor, not the bed behind them. */
.story-stage[data-layout="bedroom-duo"][data-location-depth]:not([data-depth]):not([data-framing]) .story-stage-cast{inset:13% 6% 3%;gap:3%}
.story-stage[data-layout="bedroom-duo"][data-location-depth]:not([data-depth]):not([data-framing]) .story-stage-person{flex-basis:37%;margin-bottom:0}
.story-stage[data-layout="bedroom-duo"][data-location-depth]:not([data-depth]):not([data-framing]) .story-stage-person:before{bottom:15px;left:50%;width:44%;transform:translateX(-50%);height:7px;filter:blur(1px);background:radial-gradient(ellipse,#20110bbf 0%,#301b105e 48%,transparent 78%)}
.story-stage[data-layout="bedroom-duo"] .story-stage-person img{filter:brightness(.91) saturate(.91) sepia(.12) drop-shadow(0 2px 3px #20110b65)}
#story-transcript[data-full] .story-stage:is([data-layout="bedroom-duo"],[data-layout="bedroom-duo-seated"]){position:relative;grid-row:2;inset:auto;min-width:0}
#story-transcript[data-full] .story-stage[data-layout="bedroom-duo-seated"] .story-stage-bg{object-fit:contain;object-position:center}
#story-transcript[data-full] .story-stage[data-framing="homebedroom-sofia-victoria-family"] .story-stage-bg{object-fit:contain;object-position:center}
#story-transcript[data-full] .story-stage[data-layout="bedroom-duo-seated"]:after{display:none}
@media(orientation:portrait){
 #story-transcript[data-full]:has(.story-stage:is([data-layout="bedroom-duo"],[data-layout="bedroom-duo-seated"])) .story-top .story-controls{flex-wrap:wrap;gap:4px;overflow-x:visible}
 #story-transcript[data-full]:has(.story-stage:is([data-layout="bedroom-duo"],[data-layout="bedroom-duo-seated"])) .story-top .story-controls button{padding-inline:7px;min-width:0;max-width:100%;white-space:normal}
 #story-transcript[data-full]:has(.story-stage:is([data-layout="bedroom-duo"],[data-layout="bedroom-duo-seated"])) .story-conversation{max-height:calc(var(--story-view-height,100dvh) * .32)}
}

.story-stage[data-after-shower]{aspect-ratio:16/9}
.story-stage[data-living-photo]{aspect-ratio:4/5}
#story-transcript[data-full] .story-stage[data-living-photo] .story-stage-bg{object-fit:contain;object-position:center}
@media(orientation:landscape) and (max-height:600px){
 #story-transcript[data-full] .story-stage:is([data-framing="homebedroom-sofia-artem-kiss"],[data-framing="homebedroom-sofia-artem-bed-lean"],[data-framing="homebedroom-sofia-artem-kneel"]) .story-stage-bg{inset:79px 0 52px;height:calc(100% - 131px);object-fit:contain;object-position:center}
}
#story-transcript[data-full] .story-stage[data-after-shower] .story-stage-bg{object-fit:contain}
#story-shower-angle{min-height:44px;max-width:100%;margin:4px 0;padding:5px 8px;color:#fff4ea;background:#21182c;border:1px solid #765386;border-radius:9px}
#story-transcript[data-full] .story-stage:after{display:block;background:linear-gradient(180deg,#100914a8,transparent 24%,transparent 53%,#100914b8)}
#story-transcript[data-full] .story-stage-label{display:none}
#story-transcript[data-full] .story-top{grid-row:1;z-index:3;min-width:0;padding:max(8px,env(safe-area-inset-top,0px)) max(12px,env(safe-area-inset-right,0px)) 8px max(12px,env(safe-area-inset-left,0px));background:linear-gradient(#130c20ec,#130c2044)}
#story-transcript[data-full] .story-top .story-controls{margin:0;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin}
#story-transcript[data-full] .story-top .story-controls button{flex:0 0 auto;white-space:nowrap;min-height:44px;padding:8px 11px;font-size:12px;background:#1a1025ea}
#story-transcript[data-full] .story-top h3{margin:6px 0 0;color:#fff4ea;text-shadow:0 2px 6px #000}
#story-transcript[data-full] .story-conversation{grid-row:3;z-index:3;overflow:auto;overscroll-behavior:contain;max-height:calc(var(--story-view-height,100dvh) * .40);min-height:0;width:min(100%,720px);justify-self:center;padding:8px 13px;background:#160e21dc;border-radius:13px 13px 0 0}
#story-transcript[data-full] .story-transcript-messages{max-height:unset;overflow:visible}
#story-transcript[data-full] .story-transcript-scene{display:none}
#story-transcript[data-full] .story-send-row{grid-row:4;z-index:4;width:min(100%,720px);justify-self:center;margin:0;padding:7px max(12px,env(safe-area-inset-right,0px)) max(8px,env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px));background:#160e21f5}
html[data-story-keyboard] #story-transcript[data-full]{padding-bottom:0}
html[data-story-keyboard] #story-transcript[data-full] #story-send-row{position:relative;top:auto;left:auto;transform:none;width:min(100%,720px);border:0;border-radius:0;padding-bottom:7px}
@media(max-height:460px){#story-transcript[data-full] .story-top h3{font-size:13px}#story-transcript[data-full] .story-conversation{max-height:calc(var(--story-view-height,100dvh) * .32)}}

@media(max-height:500px) and (orientation:landscape){.story-stage{height:250px}}

.city-web-gate{max-width:480px;margin:12vh auto 0;padding:24px;border:1px solid #6b547e;border-radius:20px;background:#1a1428;box-shadow:0 12px 50px #110b1b80}
.city-web-gate h1{margin:8px 0 12px;font-size:30px}
.city-web-gate p{color:#d8cde7}
.city-web-gate button{margin-top:12px}
#city-web-pair-settings{margin-top:14px;padding-top:12px;border-top:1px solid var(--line)}
#city-web-pair-open{display:inline-flex;align-items:center;min-height:44px;padding:8px 12px;margin:6px 0;color:#fff;background:#5a3281;border:1px solid #996fbc;border-radius:11px;text-decoration:none}
#city-web-logout{margin-top:10px}
.city-cast-step-left,.city-cast-step-right{transform-box:fill-box;transform-origin:50% 4%}
@keyframes city-cast-step-left{
  0%,100%{transform:none}
  27%{transform:translate(1px,-5px) rotate(5deg)}
  68%{transform:translate(-1px,1px) rotate(-2deg)}
}
@keyframes city-cast-step-right{
  0%,100%{transform:none}
  27%{transform:translate(1px,1px) rotate(-2deg)}
  68%{transform:translate(-1px,-5px) rotate(5deg)}
}
@media(prefers-reduced-motion:no-preference){
  .city-cast-sprite[data-approaching="true"] .city-cast-step-left{animation:city-cast-step-left .38s ease-in-out}
  .city-cast-sprite[data-approaching="true"] .city-cast-step-right{animation:city-cast-step-right .38s ease-in-out}
}
${cityNightTheme}
.city-resident-dialog{width:min(calc(100% - 24px),520px);max-height:calc(100% - 32px);max-height:calc(100dvh - 32px);overflow:auto;border:1px solid #47707f;background:#101f2a;color:#ecf8fa;border-radius:18px;padding:17px}
.city-resident-dialog::backdrop{background:#07101ccb}
#city-social-dialog{width:min(calc(100% - 24px),520px);max-height:calc(100dvh - 28px);box-sizing:border-box;overflow:auto;border:1px solid #6f4a62;border-radius:20px;padding:14px;background:#1a1120;color:#fff4fb}
#city-news-dialog{width:min(calc(100% - 24px),680px);max-height:calc(100dvh - 28px);box-sizing:border-box;overflow:auto;border:1px solid #536a85;border-radius:20px;padding:14px;background:#111b2b;color:#edf4ff}
#city-social-dialog::backdrop,#city-news-dialog::backdrop{background:#080b13dc}
#city-news-dialog .city-social-post{background:#19263a;border-color:#354962}
#city-news-dialog .city-social-byline span{color:#b4d7ff;font-weight:700}
.city-news-tools{display:flex;align-items:end;flex-wrap:wrap;gap:8px;margin:12px 0}
.city-news-tools label{display:grid;gap:3px;flex:1;min-width:12rem}
.city-news-tools select{width:100%;min-height:44px}
#city-news-outlet-note{margin:0 0 12px}
#city-news-dialog .city-social-head{align-items:flex-start}
.city-social-head,.city-social-bar,.city-social-byline{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.city-social-head,.city-social-byline{justify-content:space-between}
.city-news-gallery{display:grid;grid-auto-flow:column;grid-auto-columns: min(94%,560px);gap:10px;overflow-x:auto;scroll-snap-type:x mandatory}
.city-news-gallery figure{scroll-snap-align:start;min-width:0}
.city-news-gallery figcaption,.city-news-gallery-hint{padding:5px 0;font-size:.86em;opacity:.85}
.city-max-comment-avatar{width:26px;height:26px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-right:8px}
.city-social-head h2,.city-social-feature h3{margin:0}
.city-social-head p{margin:4px 0}
.city-social-feature{margin:12px 0;padding:16px;border:1px solid #92536e;border-radius:16px;background:linear-gradient(120deg,#5b273f,#211a35)}
.city-social-feature p{margin:6px 0 12px;color:#ffe1ed}
.city-social-avatar{float:right;width:60px;height:60px;border-radius:50%;overflow:hidden;margin:0 0 8px 8px;background:#281833}
.city-social-avatar>*{width:100%;height:100%;object-fit:cover}
.city-social-post{padding:12px;margin:9px 0;border-radius:14px;border:1px solid #51374d;background:#251830;overflow-wrap:anywhere}
.city-social-post h3{margin:8px 0 6px}
.city-social-post p{margin:0 0 12px}
.city-social-post time{color:#dbc5df;font-size:.8rem}
.city-social-look{aspect-ratio:4/3;max-height:48dvh;margin:8px 0 12px;border-radius:12px;overflow:hidden;background:radial-gradient(ellipse at 42% 34%,#723952 0,#35263f 58%,#231a31 100%);display:flex;justify-content:center;align-items:center}
.city-social-gift-photo{aspect-ratio:1;max-width:min(100%,360px);height:auto;margin:8px 0 12px;border-radius:12px}
.city-social-comments{margin:10px 0;display:grid;gap:8px}.city-social-comments .social-thread-reply{margin:0 0 0 12px;padding-left:9px;border-left:2px solid #976181}.city-social-comments textarea{width:100%;min-height:60px;font-size:16px;box-sizing:border-box}.city-social-actions{display:flex;flex-wrap:wrap;gap:8px}
.city-social-look img{width:100%;height:100%;object-fit:contain}
.city-social-locked{color:#ffb8d5}
#city-social-dialog button[aria-pressed=true]:not([disabled]){border-color:#f092b4;background:#582e4b;color:#fff2f8}

.city-resident-form{display:grid;gap:10px}
.city-resident-form label{display:grid;gap:4px;color:#d6e8ed;font-size:12px}
.city-resident-form input,.city-resident-form textarea,.city-resident-form select{min-width:0;width:100%;border:1px solid #3c606e;border-radius:9px;padding:8px;color:#fff;background:#142b36;font:inherit;font-size:16px}
.city-resident-form textarea{resize:vertical}
.city-resident-form .city-resident-hours{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.city-resident-form .city-resident-submit{min-height:44px;background:#a3eadf;color:#11292c;border-color:#b9f4e9}
.city-silhouette-frame{display:grid;place-items:center;overflow:hidden}
.city-silhouette-frame svg{width:93%;height:93%;max-width:100%;display:block}
.profile-detail-art.city-silhouette-frame{height:clamp(155px,36vh,255px);min-height:0;background:radial-gradient(ellipse at 50% 70%,#254654,#142732 62%,#12202d)}
#character-cards .portrait.city-silhouette-frame,#nearby-cards .portrait.city-silhouette-frame{background:linear-gradient(152deg,#25444d,#101c28)}
#city-resident-open{margin:4px 0 7px;min-height:44px}
.city-silhouette-frame img.city-cutout{width:93%;height:93%;max-width:100%;object-fit:contain;display:block}
.city-silhouette-frame img.city-cutout-head{height:100%;width:100%;object-fit:cover;object-position:50% 12%}
.city-cast-sprite img.city-cutout{display:block;width:calc(.51 * var(--city-cast-h));height:var(--city-cast-h);padding-bottom:calc(.052 * var(--city-cast-h));object-fit:contain;object-position:center bottom;filter:drop-shadow(0 3px 4px #130a2899)}
.city-cast-sprite:has(img.city-cutout){position:relative}
.city-cast-sprite:has(img.city-cutout):before{content:"";position:absolute;top:calc(.948 * var(--city-cast-h) - 2px);bottom:auto;left:25%;width:50%;height:5px;border-radius:50%;background:#130b26a6;pointer-events:none;filter:blur(2px)}
@media(prefers-reduced-motion:no-preference){.city-cast-sprite[data-approaching="true"] img.city-cutout{animation:city-photo-sway .38s ease-in-out}}
@keyframes city-photo-sway{0%,100%{transform:none}30%{transform:rotate(-1.6deg)}67%{transform:rotate(1.5deg)}}
#phone-tab[data-ringing="true"]{color:#fcd5a5;box-shadow:inset 0 0 0 1px #e6a759;background:#402d36}#phone-tab[data-ringing="true"] .phone-icon::after{content:"";position:absolute;width:7px;height:7px;border-radius:50%;background:#ffbf69;right:0;top:0}#phone-tab .phone-icon{position:relative}
#city-simulation-status[data-phone-page="true"]{display:none!important}
.phone-screen{width:min(100%,720px);margin:0 auto}
.phone-screen-heading{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:8px 0 14px}
.phone-screen-heading h1{font-size:clamp(24px,6vw,36px);margin:0}
.phone-screen-heading p{margin:0 0 4px}
.phone-sections{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;border:1px solid #523d70;border-radius:16px;background:#1a1428;padding:5px;margin:0 0 14px}
.phone-sections button{min-height:44px;background:transparent;border-color:transparent;color:#ddd0ee;box-shadow:none}
.phone-sections button[aria-pressed="true"]{color:#fff;background:#4f3177;border-color:#9468ca}
.phone-sections small{margin-left:7px;background:#fcd5a5;color:#35243c;padding:1px 5px;border-radius:40px}
#phone-calls-pane>*+*{margin-top:12px}
#city-text-inbox .compose textarea{min-width:0}
.city-chat-money-tools{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
.city-chat-money-tools button,.city-chat-money-card button{min-height:42px}
.city-chat-money-card{border:1px solid #6d527f;border-radius:12px;padding:8px;margin:6px 0}
.city-chat-money-card .commerce-field{width:100%;margin:5px 0}
.city-text-thread{max-height:min(48dvh,520px);overflow:auto;display:grid;gap:8px;margin:12px 0}
 .city-chat-list{display:flex;gap:8px;overflow-x:auto;padding:3px 1px 9px;overscroll-behavior-x:contain}
.city-chat-button{min-width:144px;max-width:205px;text-align:left;display:flex;gap:7px;align-items:center;padding:7px 8px;min-height:44px;background:#231a32;border:1px solid #55436b}
.city-chat-button[aria-current="true"]{background:#3a2b51;border-color:#a078c8}
.city-chat-button>div:last-child{min-width:0;flex:1}
.city-chat-button strong,.city-chat-button small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.city-chat-button small,.city-chat-header small{color:#d7c6e7;font-size:11px}
.city-chat-button .mini-portrait,.city-chat-header .mini-portrait{height:36px;width:36px;flex:0 0 36px;border-radius:50%;overflow:hidden}
.city-chat-header{display:flex;align-items:center;gap:10px;padding:8px 11px;background:#271c39;border-radius:12px 12px 0 0}
.city-chat-header[hidden]{display:none}
.city-chat-header strong,.city-chat-header small{display:block}
.city-text-select{display:flex;gap:8px;align-items:center;margin-bottom:8px}
.city-text-select select{max-width:85%;min-width:0}
.city-chat-day{justify-self:center;color:#e3d3ee;background:#2e233e;border-radius:999px;padding:3px 9px;font-size:11px}
.city-text-note{margin:0;max-width:90%;padding:8px 11px;background:#28213a;border-radius:12px;overflow-wrap:anywhere;white-space:pre-wrap}
.city-text-note[data-side="max"]{justify-self:end;background:#40335e}
.city-text-note small{display:block;color:#cebedc;margin-top:3px}
#city-text-peer{max-width:100%;margin-left:6px}

#phone-missed-count:not([hidden]){display:inline-flex;position:absolute;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 3px;box-sizing:border-box;top:-5px;right:-10px;border-radius:20px;background:#a83252;color:#fff;font-size:10px;font-weight:700}
#city-incoming-call{position:fixed;inset:max(12px,env(safe-area-inset-top,0px)) 0 auto;margin:0 auto;width:min(calc(100% - 24px),390px);max-width:100%;padding:14px;border:1px solid #8e6db0;border-radius:20px;background:#241932;color:#fff;box-shadow:0 12px 32px #000b}
#city-incoming-call::backdrop{background:#09061066}
.city-ring-caller{display:flex;align-items:center;gap:12px;margin-bottom:12px}
.city-ring-caller .mini-portrait{width:53px;height:53px;border-radius:50%;overflow:hidden;flex:none}
.city-ring-caller img{width:100%;height:100%;object-fit:cover}
.city-ring-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}.city-ring-actions button{min-height:44px}
#city-call-accept{background:#225e42;border-color:#76d4a0}
.city-missed-call{border-color:#a83252;color:#ffe5ed;background:#4b2134;text-align:left;overflow-wrap:anywhere}
#city-missed-call:not([hidden]){width:100%;margin-bottom:10px}
#city-location-missed-call:not([hidden]){max-width:100%;margin-top:5px}
/* Keep the most-used screens within one tap, including on narrow iPhones. */
.bottom{grid-template-columns:repeat(5,minmax(0,1fr));width:min(calc(100% - 14px),560px)}
.bottom button{min-height:48px;font-size:clamp(9px,2.6vw,12px);touch-action:manipulation}
.bottom #city-more-toggle[aria-expanded="true"]{background:#49346a;border-color:#9672ca}
.city-quick-menu{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:9px 0}
.city-quick-menu button{min-height:44px;padding:8px 7px;line-height:1.15;touch-action:manipulation;font-size:clamp(13px,3.8vw,15px)}
.city-quick-menu #calendar[aria-selected="true"]{border-color:#a780de}
.city-diagnostic-settings{margin:12px 0;color:var(--muted)}
.city-diagnostic-settings summary{min-height:38px;cursor:pointer}
#city-more-scrim{position:fixed;inset:0;z-index:6;width:100%;height:100%;padding:0;border:0;border-radius:0;background:#090710b8}
#city-more-panel{position:fixed;z-index:7;left:50%;transform:translateX(-50%);bottom:calc(68px + env(safe-area-inset-bottom,0px));width:min(calc(100% - 20px),540px);max-height:58dvh;overflow:auto;box-sizing:border-box;padding:12px;background:#1e172c;border:1px solid #8162ae;border-radius:18px;box-shadow:0 12px 48px #080611a8}
#city-more-panel .section-head{margin:0 0 8px}
#city-more-panel>button{display:flex;align-items:center;gap:12px;width:100%;min-height:48px;margin-top:6px;padding:8px 12px;text-align:left;background:#2c2140}
#city-more-panel>button[aria-selected="true"]{background:#4f3177}
@media(min-width:620px){.city-quick-menu{grid-template-columns:repeat(4,minmax(0,1fr))}}
</style></head>
<body><section id="city-web-gate" class="city-web-gate" hidden aria-labelledby="city-web-title"><small class="city-location-kicker">MEMORY CITY / ЛИЧНЫЙ ДОСТУП</small><h1 id="city-web-title">Вход в Новоленд</h1><p id="city-web-gate-status" role="status">Проверяем вход…</p><p>Чтобы войти с нового устройства, открой «Город» в Telegram и выбери «Настройки → Получить код для входа».</p><button id="city-web-recheck" type="button" class="secondary" hidden>Проверить ещё раз</button></section><main id="city-shell">
<header id="screen-header"><div><h1 id="screen-title">Новоленд</h1><div class="subtitle">Живой мир Memory AI</div></div><div class="actions"><button id="refresh" aria-label="Обновить">↻</button><button id="close" hidden>В бот</button></div></header>
<p id="status" role="status">Подключение к Telegram…</p>
<aside id="city-ui-update" class="entry" hidden><p>Доступна новая версия Новоленда. Можно обновить страницу, когда закончишь текущий разговор.</p><button id="city-ui-update-button" type="button" class="secondary">Открыть новую версию</button></aside>
<button id="city-missed-call" class="city-missed-call" type="button" aria-live="polite" hidden></button>

<div id="map-panel" role="tabpanel" aria-labelledby="map-tab">
<div class="hero atlas-hero" aria-labelledby="hero-position"><img id="city-hero-image" class="atlas-hero-image" alt="" decoding="async" hidden><div class="atlas-heading"><p class="atlas-kicker">Новоленд / Где Макс</p><h2 id="hero-position">Местоположение уточняется</h2><p id="city-hero-context" class="atlas-hero-context"></p></div><div class="atlas-hero-actions"><button id="city-location-open" type="button" class="secondary" disabled aria-label="Открыть локацию на весь экран">Войти в локацию</button><button id="show-map" type="button" class="secondary" disabled>Карта и помещения</button></div></div>
<nav class="city-quick-menu" aria-label="Быстрые действия города">
  <button id="calendar" type="button" class="secondary" aria-selected="false">События</button>
  <button id="open-city-social" type="button" class="secondary" aria-haspopup="dialog">Соцсеть</button>
  <button id="open-city-news" type="button" class="secondary" aria-haspopup="dialog">Новости</button>
  <button id="city-wallet-open" class="secondary" type="button" hidden>Игровой банк</button>
  <button id="city-keys-open" class="secondary" type="button" hidden>🔑 Ключи Макса</button>
  <button id="city-bank-case-open" class="secondary" type="button" hidden>Сюжеты</button>
  <button id="city-business-open" class="secondary" type="button" hidden>Бизнес</button>
  <button id="city-car-toggle" class="secondary" aria-expanded="false" aria-controls="city-car-panel">Машина</button>
</nav>
<section id="city-car-panel" hidden aria-label="Машина Макса">
  <p id="city-car-state" role="status"></p>
  <progress id="city-car-progress" max="100" value="0" aria-label="Ход поездки" hidden></progress>
  <label id="city-car-destination-label" for="city-car-destination" hidden>Куда поедем</label>
  <select id="city-car-destination" class="calendar-filter" hidden></select>
  <p id="city-car-estimate" class="muted"></p>
  <div class="story-controls">
    <button id="city-car-seat" hidden>Сесть в машину</button>
    <button id="city-car-drive" hidden>Поехать</button>
    <button id="city-car-exit" hidden>Выйти из машины</button>
  </div>
</section>

<section id="sofia-city-status" class="entry" hidden aria-labelledby="sofia-city-title">
  <h2 id="sofia-city-title">София сейчас</h2>
  <p><strong id="sofia-city-location"></strong></p>
  <p id="sofia-city-activity"></p>
  <p id="sofia-city-nearby"></p>
  <p id="sofia-city-reputation" hidden></p>
</section>
<details id="city-background-population" class="entry" hidden><summary id="city-background-title">Фоновое население</summary>
  <p id="city-background-counts"></p><small class="muted">Это общая статистика. Эти жители не отображаются на карте и не попадают в журнал перемещений.</small>
</details>
<section id="city-holiday-banner" class="entry" hidden><strong id="city-holiday-title"></strong><p id="city-holiday-text" class="muted"></p></section>
<section id="city-clock-panel" hidden><h2>Время города</h2><p id="city-clock-label"></p><p id="city-clock-rate" class="muted"></p><div class="story-controls"><button id="clock-skip-1" class="secondary">+1 ч</button><button id="clock-skip-3" class="secondary">+3 ч</button><button id="clock-skip-6" class="secondary">+6 ч</button><button id="clock-skip-12" class="secondary">+12 ч</button></div><p id="clock-skip-status" class="muted" role="status"></p></section>
<nav class="tabs" aria-label="Фильтры города"><button id="all-filter" aria-selected="true">Все</button><button id="places-filter" aria-selected="false">Локации</button><button id="people-filter" aria-selected="false">Персонажи</button><button id="meetings-filter" aria-selected="false">Встречи</button></nav>

<div id="places-section" class="atlas-block"><div class="section-head"><h2 id="places-title">Ближайшие локации</h2><span class="atlas-section-index" id="city-places-count"></span></div><div class="catalog" id="place-cards"></div></div>

<section id="player-invitations-panel" hidden><h2>Приглашения на встречи</h2><p id="player-invitations-status" class="muted" role="status"></p><div id="player-invitations-list"></div></section><section id="location-panel"><p id="position">Местоположение уточняется</p><h2 id="location">Выберите место</h2><p id="description"></p><figure id="venue-interior" class="venue-interior" hidden><img id="venue-interior-image" alt="" width="960" height="540" decoding="async" loading="lazy"><figcaption id="venue-interior-label"></figcaption></figure><div id="venue-visit" class="venue-visit" hidden><span id="venue-entry-status" class="venue-tag" role="status"></span><button id="venue-travel" type="button" hidden>Войти</button></div><div class="actions" id="city-location-controls"><button id="city-location-panel-open" type="button" hidden>На весь экран</button><button id="city-observations-toggle" type="button" class="secondary" aria-pressed="false" hidden>Кадры событий</button></div><div id="city-location-actions-home"><div id="city-location-actions"><button id="city-bank-open" class="secondary" hidden>Открыть игровой банк</button><div id="city-witnessed-encounter" class="entry" role="status" hidden></div><p id="sofia-encounter-invitation" class="entry" hidden></p><div class="actions"><button id="advance-encounter-observation" class="secondary" hidden>Обновить сцену</button><button id="join-current-encounter" hidden>Присоединиться</button></div><p id="encounter-observation-status" class="muted" role="status" hidden></p><h3 id="venue-people-title" hidden>С кем поговорить</h3><div id="visitors"></div></div></div><div id="city-visual-card" hidden><h3 style="margin:12px 0 6px;font-size:15px">Кадры событий</h3><div id="city-visual-image" style="border-radius:12px;overflow:hidden"></div><p id="city-visual-caption" class="muted" role="status"></p><button id="city-visual-refresh" class="secondary" style="width:100%;margin-top:5px">Обновить наблюдение</button></div></section>
<div id="people-section"><div class="section-head"><h2>Персонажи рядом</h2><button class="link" id="show-people">Все персонажи ›</button></div><div class="person-grid" id="nearby-cards"></div></div>
</div>
<div id="characters-panel" hidden><div id="character-list"><div class="section-head"><h2>Персонажи мира</h2><button class="link" id="open-rel-map">Связи ›</button></div><p class="muted">Последние подтверждённые позиции и прогнозы расписания.</p><button id="city-resident-open" type="button" class="secondary" hidden>＋ Добавить жителя</button><nav class="character-filter" aria-label="Фильтры персонажей"><button id="char-all" aria-pressed="true">Все</button><button id="char-near" aria-pressed="false">Рядом</button><button id="char-city" aria-pressed="false">В городе</button><button id="char-unknown" aria-pressed="false">Нет локации</button></nav><p id="character-summary" class="character-list-summary" aria-live="polite"></p><div class="person-grid" id="character-cards"></div></div><section id="relationship-map" hidden><div class="section-head"><h2>Карта отношений</h2><button id="close-rel-map" class="link">‹ Персонажи</button></div><p class="muted">Сохранённые отношения мира. Стрелка показывает направление, неизвестные значения не заменяются нулями.</p><div id="relationship-nodes" class="character-filter"></div><svg id="relationship-graph" viewBox="0 0 320 280" role="img" aria-label="Связи выбранного персонажа" style="width:100%;max-height:300px"></svg><div id="relationship-details"></div></section><div id="character-detail" hidden><button id="profile-back" class="secondary profile-back">‹ Все персонажи</button><section class="profile-detail"><div id="profile-photo" class="profile-detail-art"></div><div class="profile-detail-body"><h2 id="profile-name"></h2><label id="profile-wardrobe" hidden>Образы <select id="profile-look" aria-label="Образ персонажа"></select></label><p id="profile-note" class="profile-detail-note"></p><div class="profile-facts"><div class="profile-fact"><small>Возраст</small><strong id="profile-age"></strong></div><div class="profile-fact"><small>Профессия</small><strong id="profile-profession"></strong></div><div class="profile-fact"><small>Жильё в Городе</small><strong id="profile-home-address"></strong><small id="profile-home-id"></small><details id="profile-home-rooms"><summary>Помещения · ID</summary><small id="profile-home-room-ids"></small></details></div><div class="profile-fact"><small>Рабочее место в Городе</small><strong id="profile-work-address"></strong><small id="profile-work-id"></small></div><div class="profile-fact"><small>Характер</small><strong id="profile-personality"></strong></div><div class="profile-fact"><small>Последнее сохранённое настроение</small><strong id="profile-mood"></strong></div><div class="profile-fact"><small>Местоположение по расписанию</small><strong id="profile-location"></strong></div><div class="profile-fact"><small>Текущее занятие по расписанию</small><strong id="profile-activity"></strong></div><div class="profile-fact"><small>Последнее публичное место · симуляция</small><strong id="profile-observed-location"></strong><button id="profile-observed-map" class="secondary" hidden>На карте</button></div><div id="profile-movement" class="profile-fact" hidden><small>Недавняя смена публичной локации</small><strong id="profile-movement-title"></strong><p id="profile-movement-route" class="muted"></p></div><div class="profile-fact"><small>Возможность встречи</small><strong id="profile-availability"></strong></div></div><h3 class="profile-subheading">Личное состояние</h3><div id="profile-desire" class="profile-fact"></div><p id="desire-status" class="muted" aria-live="polite"></p><h3 class="profile-subheading">Отношения с Максом</h3><div id="profile-metrics" class="profile-metrics"></div><div class="profile-detail-actions"><button id="profile-show-place">Посмотреть локацию</button><button id="profile-quick-gift" class="secondary" hidden>Подарить подарок</button><button id="profile-open-phone" class="secondary">Открыть телефон</button></div><div id="profile-invite" class="profile-fact" hidden></div><p id="profile-invite-status" class="muted" role="status"></p></div></section></div></div>
<div id="stories-panel" hidden><section><h2>Истории Макса</h2><p id="story-status" class="story-state" role="status"></p><div id="story-list"></div><div id="story-transcript" class="story-transcript" hidden><div class="story-top"><div class="story-controls"><button id="story-full-toggle" class="secondary" aria-pressed="false" hidden>Во весь экран</button><button id="story-full-chat-toggle" class="secondary" aria-expanded="true" aria-controls="story-conversation" hidden>Скрыть переписку</button><button id="story-transcript-back" class="secondary">‹ К списку</button><button id="story-career-phone" type="button" class="secondary" aria-expanded="false" aria-controls="story-career-store" hidden>Телефон · Бизнес</button><button id="story-business-phone" type="button" class="secondary" hidden>Бизнес</button><button id="story-quick-gift" class="secondary" hidden>Подарить подарок</button><button id="story-transcript-refresh" class="secondary">Обновить</button><button id="story-adult-mode" class="secondary" aria-pressed="false" hidden>Режим 18+</button><button id="story-transcript-finish" class="secondary" hidden>Завершить и сохранить</button></div><select id="story-shower-angle" aria-label="Ракурс после душа" hidden>${Object.entries(showerAngles).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join("")}</select><h3 id="story-transcript-title"></h3></div><figure id="city-story-stage" class="story-stage" hidden aria-labelledby="city-story-stage-place"><img id="city-story-stage-bg" class="story-stage-bg" alt="" decoding="async"><div id="city-story-stage-depth" class="story-stage-depth" aria-hidden="true" hidden><img class="hall-far" alt="" decoding="async"><img class="hall-near" alt="" decoding="async"></div><div id="city-story-stage-cast" class="story-stage-cast"></div><figcaption class="story-stage-label"><span id="city-story-stage-place"></span><span>Глазами Макса</span></figcaption></figure><div id="story-conversation" class="story-conversation"><div id="story-nearby-speaker" class="story-nearby-speaker" hidden></div><div id="story-transcript-roster" class="story-roster"></div><div id="story-participation-actions" class="story-controls" hidden></div><div id="story-invitations" class="story-controls" hidden></div><div id="story-invite-panel" hidden><button id="story-invite-toggle" class="secondary">Пригласить персонажа</button><div id="story-invite-people" class="story-people" hidden></div></div><p id="story-transcript-scene" class="story-transcript-scene"></p><p id="story-transcript-note" class="muted" role="status"></p><div id="scene-travel-confirm-panel" hidden><p id="scene-travel-confirm-text" class="muted"></p><div class="story-controls"><button id="scene-travel-confirm">Подтвердить согласованный переход</button><button id="scene-travel-cancel" class="secondary">Отмена</button></div></div><section id="story-career-store" class="entry" hidden aria-label="Телефон Макса: покупка бизнеса"><h3>Телефон · Витрина бизнеса</h3><p id="story-career-asset"></p><p id="story-career-details" class="muted"></p><button id="story-career-buy" type="button" hidden>Купить и подарить Софии</button><p id="story-career-note" class="muted" role="status"></p></section><div id="story-transcript-messages" class="story-transcript-messages"></div></div><div id="story-send-row" class="story-send-row" hidden><textarea id="story-draft" rows="2" maxlength="2000" placeholder="Реплика или действие Макса" aria-label="Реплика Макса"></textarea><button id="story-send">Отправить</button></div></div><div class="story-controls"><button id="new-mini-story">Новая история</button><button id="open-stories" class="secondary">Продолжить диалог в Telegram</button></div><div id="story-compose" class="story-compose" hidden><h3>Новая история</h3><label for="mini-story-template">Готовый сценарий</label><select id="mini-story-template" class="calendar-filter"><option value="">Своя история</option>${cityStoryTemplates.map(t=>'<option value="'+t.id+'">'+t.title+'</option>').join("")}</select><label for="mini-story-title">Название</label><textarea id="mini-story-title" maxlength="120" rows="1" placeholder="Название истории"></textarea><label for="mini-story-scene">Начальная обстановка</label><textarea id="mini-story-scene" maxlength="2000" rows="4" placeholder="Где и что происходит?"></textarea><label class="story-adult-option" for="mini-story-adult"><input id="mini-story-adult" type="checkbox"> Режим 18+</label><p>Участники</p><div id="story-people" class="story-people"></div><div class="story-controls"><button id="mini-story-create">Создать</button><button id="mini-story-cancel" class="secondary">Отмена</button></div></div></section></div>
<div id="list-panel" role="tabpanel" aria-labelledby="journal" hidden><section><h2 id="list-title">Журнал города</h2><div id="calendar-filters" class="calendar-filters" hidden><label for="calendar-person" class="muted">Персонаж</label><select id="calendar-person" class="calendar-filter"><option value="">Все персонажи</option></select></div><div id="journal-search-panel" hidden><label for="journal-search" class="muted">Поиск по журналу</label><input id="journal-search" type="search" class="calendar-filter" maxlength="120" placeholder="Имя, место, событие"><p id="journal-search-count" class="muted" role="status"></p></div><div id="city-list" aria-live="polite"></div></section></div>
<div id="phone-panel" class="phone-screen" hidden>
  <div id="phone-screen-heading" class="phone-screen-heading"><div><p class="atlas-kicker">Связь</p><h1>Телефон Макса</h1></div><button id="phone-reload" class="secondary" type="button" aria-label="Обновить телефон">↻</button></div>
  <nav id="phone-sections" class="phone-sections" aria-label="Разделы телефона"><button id="phone-calls-toggle" type="button" aria-pressed="true" aria-controls="phone-calls-pane">Звонки<small id="phone-section-missed" hidden></small></button><button id="city-text-toggle" type="button" aria-pressed="false" aria-controls="city-text-inbox">Сообщения</button><button id="phone-bank-open" type="button" class="secondary" hidden>Банк</button><button id="phone-shop-open" type="button" class="secondary" hidden>Магазин</button></nav>
  <div id="phone-calls-pane" aria-labelledby="phone-calls-toggle">
<div id="phone-hero" class="phone-hero"><div id="phone-intro"><p class="muted">Входящие и активные звонки</p></div><div id="call-header" class="call-header" hidden><div class="call-topline"><span class="call-connection"><i id="call-dot" class="call-dot"></i><span id="call-indicator">Активный звонок</span></span><span id="call-duration" aria-label="Время с начала звонка">—</span><button id="call-refresh" class="secondary" aria-label="Обновить звонок">↻</button></div><div id="call-avatar" class="call-avatar"></div><h2 id="call-name"></h2><button id="callback-speak" class="secondary" type="button" hidden>Озвучить повод</button><button id="call-quick-gift" class="secondary" hidden>Подарить подарок</button></div><div id="phone-status" role="status">Загрузка…</div><div id="phone-live"></div></div><section id="phone-dialogue" class="dialogue" hidden><h2 id="dialogue-title">Разговор</h2><div id="dialogue-messages" class="dialogue-messages" role="log" aria-live="polite"></div><p id="dialogue-note" class="muted"></p><div class="compose"><textarea id="dialogue-draft" rows="2" maxlength="2000" aria-label="Сообщение" placeholder="Написать персонажу…"></textarea><button id="dialogue-send">Отправить</button></div></section><div id="call-dock" class="call-dock" hidden></div><section id="phone-contacts-section"><div class="section-head"><h2>Контакты</h2><button id="phone-all-contacts" class="secondary" type="button" aria-pressed="false">Все жители</button></div><div id="phone-contacts"></div></section><section id="phone-recent-section"><h2>Недавние звонки</h2><div id="phone-recent"></div></section><button id="phone-return" class="secondary" style="width:100%;margin-top:12px">Открыть Telegram-чат</button></div>
<section id="city-text-inbox" hidden aria-labelledby="city-text-toggle"><div class="section-head"><h2>Сообщения</h2><button id="city-text-new" class="secondary" type="button" aria-pressed="false">Новый чат</button></div><div id="city-text-body"><div id="city-text-chats" class="city-chat-list" aria-label="Недавние чаты"></div><label class="city-text-select">Чат <select id="city-text-peer" aria-label="Собеседник"></select></label><div id="city-text-header" class="city-chat-header" hidden><div id="city-text-avatar"></div><div><strong id="city-text-name"></strong><small>Игровой чат</small></div></div><p id="city-text-status" class="muted" role="status"></p><button id="city-text-retry" type="button" class="secondary" hidden>Повторить запрос ответа</button><div id="city-chat-money-tools" class="city-chat-money-tools" hidden><button id="city-chat-transfer-open" class="secondary" type="button">Перевести деньги</button><button id="city-chat-gift-open" class="secondary" type="button">Купить и подарить</button></div><div id="city-chat-money-requests"></div><div id="city-chat-money-form" class="city-chat-money-card" hidden></div><div id="city-text-thread" class="city-text-thread" role="log" aria-live="polite"></div><div class="compose"><textarea id="city-text-draft" rows="2" maxlength="1200" aria-label="Личное сообщение" placeholder="Написать сообщение…"></textarea><button type="button" id="city-text-send">Отправить</button></div></div></section></div>
<div id="city-bank-panel" hidden><div class="section-head"><h2>Игровой банк</h2><button id="city-bank-back" class="secondary" type="button">Назад</button></div><p id="city-bank-status" class="muted" role="status"></p><section id="commerce-panel" class="commerce-panel" hidden><div class="section-head"><div><h2>Экономика города</h2><p class="muted">Игровые кредиты. Реальных списаний нет.</p></div><button id="commerce-toggle" class="secondary" aria-expanded="false" aria-controls="commerce-body">Открыть</button></div><div id="commerce-body" hidden><nav id="commerce-nav" class="commerce-actions" aria-label="Разделы экономики"></nav><p id="commerce-status" class="muted" role="status"></p><p id="commerce-block" class="muted" role="status" hidden></p><div id="commerce-confirm" class="commerce-confirm" aria-live="polite" hidden></div><div id="commerce-content"></div><button id="commerce-refresh" class="secondary">Обновить игровой кошелёк</button></div></section></div>
<div id="settings-panel" hidden><section><h2>Настройки приложения</h2><p class="muted">Настройки персонажей и мира остаются в меню бота.</p><button id="auto-refresh" aria-pressed="false">Автообновление: выкл.</button><p><button id="open-operator" class="secondary" hidden>Living World · Управление миром</button></p><p><button id="settings-bank-open" class="secondary" type="button" hidden>Игровой банк</button></p><details class="city-diagnostic-settings"><summary>Диагностика города</summary><p id="city-simulation-status" class="muted" role="status" hidden></p></details><p><button id="open-settings" class="secondary">Вернуться в бот</button></p><div id="city-web-pair-settings" hidden><h3>Вход в браузере</h3><button id="city-web-pair-request" type="button" class="secondary">Получить код для входа</button><button id="city-web-pair-copy" type="button" class="secondary" hidden>Скопировать код для иконки iPhone</button><textarea id="city-web-pair-code" rows="2" readonly hidden aria-label="Одноразовый код" spellcheck="false"></textarea><p class="muted" id="city-web-pair-status" role="status"></p><a id="city-web-pair-open" hidden rel="noopener noreferrer" target="_blank">Открыть веб-версию</a></div><button id="city-web-logout" type="button" class="secondary" hidden>Выйти из веб-версии</button><p class="muted" id="city-web-logout-status" role="status"></p></section></div>
<nav class="bottom" aria-label="Главное меню"><button id="map-tab" aria-selected="true"><span>⌂</span>Город</button><button id="characters-tab" aria-selected="false"><span>♧</span>Персонажи</button><button id="stories-tab" aria-selected="false"><span>◉</span>Истории</button><button id="phone-tab" aria-selected="false"><span class="phone-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3H3c-1 0-1 2-1 3 1 8 8 15 16 16 1 0 3 0 3-1v-3l-5-3-3 3a15 15 0 0 1-7-7l3-3Z"/></svg><small id="phone-missed-count" aria-hidden="true" hidden></small></span>Телефон</button><button id="city-more-toggle" type="button" aria-expanded="false" aria-controls="city-more-panel"><span aria-hidden="true">⋯</span>Ещё</button></nav>
<button id="city-more-scrim" type="button" aria-label="Закрыть дополнительное меню" hidden></button>
<nav id="city-more-panel" aria-label="Разделы города" hidden>
  <div class="section-head"><h2>Ещё</h2><button id="city-more-close" class="secondary" type="button" aria-label="Закрыть меню">Закрыть</button></div>
  <button id="journal" type="button" aria-selected="false"><span aria-hidden="true">▤</span><strong>Журнал</strong></button>
  <button id="settings-tab" type="button" aria-selected="false"><span aria-hidden="true">⚙</span><strong>Настройки</strong></button>
</nav>
</main>
<dialog id="city-incoming-call" aria-labelledby="city-ring-title">
  <div class="city-ring-caller"><div id="city-ring-avatar"></div><div><small id="city-ring-title">Входящий звонок</small><br><strong id="city-ring-name"></strong></div></div>
  <div class="city-ring-actions"><button type="button" class="secondary" id="city-call-decline">Отклонить</button><button type="button" id="city-call-accept">Ответить</button></div>
  <p id="city-ring-status" role="status" hidden></p>
</dialog>
<dialog id="city-social-dialog" aria-labelledby="city-social-title">
  <header class="city-social-head"><div><h2 id="city-social-title">Соцсеть Новоленда</h2><p id="city-social-subtitle" class="muted">Посты и фото жителей</p></div><button id="close-city-social" class="secondary" aria-label="Закрыть ленту">Закрыть</button></header>
  <div id="city-social-feature" class="city-social-feature" hidden>
    <div id="city-social-avatar" class="city-social-avatar" aria-hidden="true"></div><p class="city-social-locked">✦ Звезда ленты</p><h3 id="city-social-creator">София</h3><p>Стиль, настроение и город после заката.</p>
    <div class="city-social-bar"><button id="city-social-profile" class="secondary" aria-pressed="false">Посты Софии</button><button id="city-social-mature" class="secondary" aria-pressed="false">Показать 18+</button></div>
  </div>
  <div class="city-social-bar"><button id="city-social-all" class="secondary" aria-pressed="true">Все публикации</button><button id="city-social-refresh" class="secondary">Обновить ленту</button></div>
  <p id="city-social-notice" class="muted" role="status"></p><div id="city-social-posts"></div>
</dialog>
<dialog id="city-news-dialog" aria-labelledby="city-news-title">
  <header class="city-social-head"><div><h2 id="city-news-title">Новости Новоленда</h2><p class="muted">Репортажи, интервью и события города</p></div><button id="close-city-news" class="secondary" aria-label="Закрыть новости">Закрыть</button></header>
  <div class="city-news-tools"><label id="city-news-outlet-wrap" hidden>Издание<select id="city-news-outlet" aria-label="Издание"></select></label><button id="city-news-refresh" class="secondary">Обновить новости</button></div>
  <p id="city-news-outlet-note" class="muted"></p><p id="city-news-notice" class="muted" role="status"></p><div id="city-news-posts"></div>
</dialog>
<dialog id="city-quick-gift" aria-labelledby="city-quick-gift-title">
  <div class="city-window-header"><h2 id="city-quick-gift-title">Подарить подарок</h2><button id="city-quick-gift-close" class="secondary" type="button">Закрыть</button></div>
  <div id="city-quick-gift-recipient"></div><p id="city-quick-gift-status" class="muted" role="status"></p><div id="city-quick-gift-list"></div>
</dialog>
<dialog id="city-location-window" class="city-view-window" aria-labelledby="city-full-location-title">
  <div class="city-location-placeholder"><svg id="city-location-symbol" viewBox="-20 -20 40 40" aria-hidden="true"><path id="city-location-symbol-path"></path></svg></div>
  <img id="city-location-background" alt="" decoding="async" hidden>
  <div class="city-location-shade"></div>
  <div class="city-location-screen">
    <div class="city-location-top"><div class="city-window-header"><button id="city-location-close" type="button" autofocus>‹ К городу</button><button id="city-location-missed-call" class="city-missed-call" type="button" hidden></button><div class="city-window-tools"><button id="city-location-refresh" type="button">Обновить</button><button id="city-room-toggle" type="button" aria-expanded="false" aria-controls="city-room-picker" hidden>Помещения</button><button id="city-location-map" type="button">Карта</button></div></div>
      <div class="city-location-identity"><p id="city-full-location-kicker" class="city-location-kicker">Макс здесь</p><h2 id="city-full-location-title"></h2><p id="city-full-location-note"></p><button id="city-home-sofia" class="secondary" type="button" hidden>Позвать Софию</button><button id="city-home-family" type="button" hidden>Позвать Софию и Викторию вместе</button><p id="city-venue-condition" aria-label="Обстановка в заведении" hidden></p><div id="city-quiet-presence" aria-label="Что происходит рядом" hidden></div><button id="city-room-gift" class="secondary" type="button" hidden>Подарить подарок</button><button id="city-gym-open" type="button" hidden>Открыть в 3D</button><p id="city-gym-note" hidden role="status"></p><div id="city-sofia-wardrobe" hidden><label for="city-sofia-look">Образ Софии</label><select id="city-sofia-look"><option value="">По локации</option>${wardrobeMenu}</select><p id="city-sofia-wardrobe-note" role="status"></p><div id="city-sofia-gym-pose" role="group" aria-label="Положение Софии в кадре" hidden><button type="button" id="city-sofia-gym-standing" aria-pressed="true">Стоит</button><button type="button" id="city-sofia-gym-laces" aria-pressed="false">Завязывает шнурки</button></div></div></div>
    </div>
    <div id="city-cast-layer" class="city-cast-layer" aria-label="Подтверждённое присутствие персонажей"></div>
    <div class="city-location-lower"><nav id="city-room-picker" aria-label="Помещения поблизости" hidden><p id="city-room-status" role="status"></p><div id="city-room-list"></div></nav><p id="city-location-meet-note" hidden role="status"></p>
      <section id="city-npc-panel" hidden aria-labelledby="city-npc-speaker">
        <strong id="city-npc-speaker"></strong><div id="city-npc-lines" aria-live="polite"></div>
        <form id="city-npc-reply"><label for="city-npc-text">Реплика Макса</label>
          <textarea id="city-npc-text" maxlength="2000" rows="2"></textarea>
          <div class="actions"><button id="city-npc-send" type="submit">Ответить</button><button id="city-npc-later" type="button">Не сейчас</button></div>
        </form><p id="city-npc-status" role="status"></p>
      </section><div id="city-full-location-actions"></div></div>
  </div>
</dialog>
<dialog id="city-gym-dialog" aria-labelledby="city-gym-title">
  <canvas id="city-gym-canvas" class="city-gym-stage" aria-label="Объёмная локация, персонажи и управляемая камера" tabindex="0"></canvas>
  <div class="city-gym-top"><div class="city-gym-topline"><button id="city-gym-close" type="button" autofocus>‹ В 2D</button><button id="city-gym-map" type="button">Карта и помещения</button></div><p class="city-gym-eyebrow">MEMORY CITY / ПРОСТРАНСТВО 3D</p><h2 id="city-gym-title" class="city-gym-title">Локация</h2><p id="city-gym-status-text" class="city-gym-help" role="status"></p></div>
  <p id="city-gym-status" role="status">Загружается 3D…</p>
  <div class="city-gym-bottom"><p class="city-gym-help">Проведи пальцем, чтобы повернуть. Сведи два пальца, чтобы отдалить.</p>
    <div class="city-gym-people"><label for="city-gym-resident" class="city-gym-help">Смотреть:</label><select id="city-gym-resident" aria-label="Посмотреть персонажа"><option value="">Кто здесь</option></select><button id="city-gym-talk" type="button" hidden>Подойти</button></div>
    <div id="city-gym-controls" aria-label="Управление камерой">
      <button type="button" data-gym-action="left" aria-label="Камера влево">←</button><button type="button" data-gym-action="right" aria-label="Камера вправо">→</button>
      <button type="button" data-gym-action="orbit" aria-label="Обойти камерой" aria-pressed="false">Обойти</button>
      <button type="button" data-gym-action="closer" aria-label="Приблизить">Ближе</button><button type="button" data-gym-action="reset">Сброс</button>
    </div>
  </div>
</dialog>
<dialog id="city-map-window" class="city-view-window" aria-labelledby="city-map-title"><div class="city-map-contents">
  <div class="city-window-header"><div><p class="city-location-kicker">MEMORY CITY / НОЧНОЙ АТЛАС</p><h2 id="city-map-title">Карта города</h2></div><button id="city-map-close" type="button" autofocus>Закрыть карту</button></div>
<p class="atlas-map-position"><strong>Макс сейчас:</strong> <span id="city-map-current"></span></p>
<div id="map-shell"><button class="secondary" id="map-scale">Общая карта города</button><div class="map-shell"><svg id="map" viewBox="0 0 360 350" role="group" aria-label="Интерактивная карта города"></svg><div class="legend"><span><i></i>Макс</span><span><i></i>Выбрано</span><span><i></i>Доступный путь</span><span><i></i>Маршрут</span></div></div></div>
  <div id="city-map-route"><strong id="city-map-destination"></strong><p id="city-map-route-text" class="muted" role="status"></p><button id="city-map-step" type="button" hidden>Перейти</button></div>
  <div id="city-map-destinations" aria-label="Доступные помещения и улицы"></div>
</div></dialog>
<dialog id="city-visual-viewer" aria-label="Просмотр кадра"><button type="button" id="city-visual-close" autofocus>Закрыть</button><img id="city-visual-large" alt=""></dialog>
<dialog id="city-resident-dialog" class="city-resident-dialog" aria-labelledby="city-resident-title"><div class="city-window-header"><div><p class="city-location-kicker">Memory City / Состав города</p><h2 id="city-resident-title">Новый житель</h2></div><button id="city-resident-cancel" class="secondary" type="button">Закрыть</button></div>
<p class="muted">После сохранения житель появится в этом городе. Для него будет показан силуэт.</p>
<form id="city-resident-form" class="city-resident-form" autocomplete="off">
<label>Имя<input id="city-resident-name" required maxlength="64" autofocus></label>
<label>Возраст (18–120)<input id="city-resident-age" type="number" inputmode="numeric" min="18" max="120" value="25" required></label>
<label>Занятие<input id="city-resident-profession" maxlength="80"></label>
<label>Характер<textarea id="city-resident-personality" maxlength="400" rows="2"></textarea></label>
<label>Описание внешности<textarea id="city-resident-appearance" maxlength="240" rows="2"></textarea></label>
<label>Где бывает каждый день<select id="city-resident-location" required></select></label>
<div class="city-resident-hours"><label>С (час города)<input id="city-resident-start" type="number" min="0" max="23" value="10" inputmode="numeric" required></label><label>До (час города)<input id="city-resident-end" type="number" min="0" max="23" value="18" inputmode="numeric" required></label></div>
<p id="city-resident-status" class="muted" role="status"></p><button id="city-resident-submit" class="city-resident-submit" type="submit">Добавить в город</button>
</form></dialog><dialog id="operator-dialog" aria-label="Управление миром"><div class="operator-top"><div><small>MEMORY AI / ADMIN</small><h2>Living World</h2></div><button id="operator-close" class="secondary">Закрыть</button></div><p class="muted">Только диагностика. Приватные события не отображаются.</p><button id="operator-refresh" class="secondary">Обновить данные</button><p id="operator-status" role="status" class="muted"></p><div id="operator-metrics" class="operator-metrics"></div><nav id="operator-tabs" class="operator-tabs" aria-label="Разделы диагностики"></nav><input id="operator-search" class="operator-search" type="search" aria-label="Поиск по записям" placeholder="Поиск по имени, коду, месту"><div id="operator-rows"></div><button id="operator-more" class="secondary" hidden>Показать ещё</button></dialog>
</body></html>`;

export const cityMiniWebHtml = cityMiniHtml
  .replace('<script src="https://telegram.org/js/telegram-web-app.js"></script>','')
  .replace('<main id="city-shell">','<main id="city-shell" hidden>')
  .replace('Подключение к Telegram…','Загрузка Новоленда…')
  .replace('Продолжить диалог в Telegram','Продолжить диалог')
  .replace('Открыть Telegram-чат','Открыть чат')
  .replace('class="city-web-gate" hidden','class="city-web-gate"')
  .replace("<body>",'<body class="city-web-surface">')
  .replace('<title>Новоленд · Memory AI</title>',`<meta name="theme-color" content="#130d20">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Новоленд">
<link rel="manifest" href="/city-web/manifest.webmanifest"><link rel="apple-touch-icon" href="/city-web/icon-180.png">
<title>Новоленд · Memory AI</title>
<style>
body.city-web-surface{padding-top:max(12px,env(safe-area-inset-top,0px));padding-left:max(12px,env(safe-area-inset-left,0px));padding-right:max(12px,env(safe-area-inset-right,0px))}
.city-web-install-guide,.city-web-pair-form{margin:12px 0}
.city-web-surface .city-web-gate{margin-top:clamp(12px,7vh,60px);padding:clamp(16px,5vw,24px)}
.city-web-pair-form label{display:block;font-weight:650}
.city-web-pair-form input{display:block;box-sizing:border-box;width:100%;margin-top:6px;min-height:44px;font-size:16px}
.city-web-pair-form button{width:100%;min-height:48px}
.city-web-pair-form p:empty,.city-web-gate #city-web-gate-status:empty{display:none}
.city-web-gate #city-web-recheck{margin-top:0}
</style>`)
  .replace('<p>Чтобы войти с нового устройства, открой «Город» в Telegram и выбери «Настройки → Получить код для входа».</p>', '')
  .replace('<button id="city-web-recheck"',`<form id="city-web-paste-form" class="city-web-pair-form" novalidate>
<label for="city-web-paste">Код доступа</label>
<input id="city-web-paste" type="password" maxlength="512" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" aria-describedby="city-web-paste-help city-web-paste-status" required>
<button id="city-web-paste-submit" type="submit">Войти в Новоленд</button>
<p class="muted" id="city-web-paste-status" role="status"></p>
<p id="city-web-paste-help">Введи личный код доступа к Новоленду. Telegram не нужен.</p>
</form><button id="city-web-recheck"`)
  .replace('<button id="city-web-logout"',`<details class="city-web-install-guide" id="city-web-install-guide" hidden>
<summary>Добавить Новоленд на экран iPhone</summary>
<p>В Safari нажми «Поделиться» → «На экран Домой». Если есть переключатель «Открывать как веб-приложение», оставь его включённым.</p>
<p>Установленный «Город» работает через интернет и использует те же сохранения.</p>
</details><button id="city-web-logout"`);

export const cityMiniScript = `
const readCityPairInput=${readCityPairInput.toString()};
const rankCityPhoneContacts=${rankCityPhoneContacts.toString()};
  const holidayArt=new Map(Object.entries(${JSON.stringify({...cityHolidayArt,...cityHolidayClubArt,...cityCivicArt})}));
  const venueArt = new Map(Object.entries(${JSON.stringify(cityVenueArt)}));
  const architecturalFloors=${JSON.stringify(cityArchitecturalFloorReferences)},projectArchitecturalFloor=${projectCityArchitecturalFloor.toString()};
  const castRatios=${JSON.stringify(cityCastHeightRatios)},floorCalibrations=${JSON.stringify(cityCastFloorCalibrations)},standingScale=${cityStandingScale.toString()};
  const locationDepth = ${JSON.stringify(cityDepthProfiles)}, depthFallback = ${JSON.stringify(defaultCityDepth)};
  const sofiaId=${JSON.stringify(citySofiaId)}, victoriaId=${JSON.stringify(cityVictoriaHouseholdId)}, pairBedroom=${JSON.stringify(sofiaArtemBedroom)};
  const trioBedroom=${JSON.stringify(sofiaArtemVladBedroom)};
  const livingLooks=${JSON.stringify(sofiaLivingLooks)},livingRoom=${JSON.stringify(sofiaLivingRoom)};
  const livingComposition=${chooseSofiaLivingComposition.toString()};
  const seatedDuoBedroom=${JSON.stringify(sofiaDmitryBedroom)};
  const bedroomCasts=${JSON.stringify(bedroomStoryCompositions)};
  const familyBedroom=${JSON.stringify(sofiaVictoriaFamilyBedroom)};
  const bedroomMoments=${JSON.stringify(bedroomActionCompositions)};
  const showerViews=${JSON.stringify(showerAngles)};
  const defaultCitySofiaOutfit=${defaultSofiaOutfit.toString()};
  const friendWardrobe=${JSON.stringify(cityFriendWardrobe)};
  const defaultFriendLook=${defaultCityFriendLook.toString()};
  const sofiaWardrobeLooks=new Set(${JSON.stringify(citySofiaWardrobe.map(([id])=>"wardrobe-"+id))});
  const signaturePoses=${JSON.stringify(citySofiaPoseLooks)};
  const spriteShapes = ${JSON.stringify(cityPersonSilhouettes)};
  const spriteColors = ${JSON.stringify(cityPersonColors)};
(() => {
  "use strict";
  const storyDrafts=(${createCityStoryDrafts.toString()})();
  const filterJournal=${filterCityJournal.toString()};
  const templates=${JSON.stringify(cityStoryTemplates)};
  const webSurface=window.location?.pathname==="/city-web";
  const app = window.Telegram?.WebApp;
  let webAuthenticated=false,webAuthenticating=false,webPairPending=false,webLoggingOut=false;
  const hasCityIdentity=()=>webSurface?webAuthenticated:Boolean(app?.initData);
  const cityAuthHeaders=()=>webSurface?{}:{"X-Telegram-Init-Data":app?.initData||""};
  const byId = id => document.getElementById(id);
  async function cityFetch(path,options){
    const response=await fetch(path,options);
    if(webSurface&&webAuthenticated&&response.status===401){
      webAuthenticated=false;storyDrafts.clear();
      byId("city-shell").hidden=true;
      closeLocationWindow();
      if(residentDialog.open)residentDialog.close();
      if(mapWindow.open){mapResume=false;mapWindow.close();}
      window.location.replace("/city-web");
    }
    return response;
  }
  async function openStandaloneCity(pastedProof=null){
    if(!webSurface||webAuthenticating||webAuthenticated)return;
    const hint=byId("city-web-gate-status"),retry=byId("city-web-recheck");
    const button=byId("city-web-paste-submit"),input=byId("city-web-paste"),status=byId("city-web-paste-status");
    const fragment=String(window.location.hash||"");
    const proof=pastedProof||/^#pair=([A-Za-z0-9_-]{43})$/.exec(fragment)?.[1];
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),12000);
    webAuthenticating=true;button.disabled=true;input.readOnly=true;
    button.textContent=proof?"Проверяем код…":"Войти в Новоленд";
    status.textContent=proof?"Проверяем код…":"";
    hint.textContent=proof?"":"Проверяем вход…";retry.hidden=true;
    let exchanged=false;
    try{
      if(fragment)window.history.replaceState(null,"","/city-web");
      if(proof){
        const result=await fetch("/city-web-exchange",{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({proof}),credentials:"same-origin",cache:"no-store",signal:controller.signal});
        if(!result.ok&&result.status!==401)throw Error(String(result.status));
        exchanged=result.ok;
      }
      const session=await fetch("/city-web-session",{credentials:"same-origin",cache:"no-store",signal:controller.signal});
      if(!session.ok){
        if(session.status!==401&&session.status!==403)throw Error(String(session.status));
        if(proof){
          input.value="";
          status.textContent=exchanged?"Код принят, но вход не сохранился. Попробуй войти ещё раз.":"Код неверный или одноразовый код уже использован либо истёк. Проверь личный код доступа и попробуй снова.";
        }else hint.textContent="Для этого устройства пока нет входа.";
        return;
      }
      webAuthenticated=true;
      input.value="";
      byId("city-web-gate").hidden=true;byId("city-shell").hidden=false;
      void load();
    }catch{
      const failure="Не удалось проверить вход. Проверь интернет и попробуй ещё раз.";
      if(proof)status.textContent=failure;else hint.textContent=failure;
    }finally{
      clearTimeout(timeout);
      webAuthenticating=false;button.disabled=false;input.readOnly=false;
      button.textContent="Войти в Новоленд";retry.hidden=webAuthenticated;
    }
  }
  const isCityPairPath=path=>typeof path==="string"&&path.startsWith("/city-web#pair=")&&
    /^[A-Za-z0-9_-]{43}$/.test(path.slice("/city-web#pair=".length));
  let webPairTimer;
  let webPairExpires=0,webPairAuto=false;
  const canRefreshWebPair=()=>!webSurface&&!document.hidden&&!byId("settings-panel").hidden&&!byId("city-web-pair-settings").hidden;
  function clearWebPair(){
    const link=byId("city-web-pair-open"),copy=byId("city-web-pair-copy"),code=byId("city-web-pair-code");
    clearTimeout(webPairTimer);webPairExpires=0;link.hidden=true;link.removeAttribute("href");
    copy.hidden=true;code.hidden=true;code.value="";
  }
  function refreshWebPairIfDue(){
    if(!webPairAuto||webPairPending||Date.now()<webPairExpires||!canRefreshWebPair())return;
    return requestWebPair();
  }
  async function requestWebPair(){
    if(webSurface||!hasCityIdentity()||data?.webAvailable!==true||webPairPending)return;
    webPairPending=true;
    const button=byId("city-web-pair-request"),hint=byId("city-web-pair-status"),link=byId("city-web-pair-open");
    button.disabled=true;clearWebPair();
    hint.textContent="Готовим одноразовый код…";
    try{
      const response=await cityFetch("/city-web-pair-link",{method:"POST",headers:cityAuthHeaders(),cache:"no-store"});
      if(!response.ok)throw Error(String(response.status));
      const {path,expiresIn}=await response.json();
      if(!isCityPairPath(path)||!Number.isInteger(expiresIn)||expiresIn<1||expiresIn>300)throw Error("Invalid link");
      link.setAttribute("href",path);link.hidden=false;
      byId("city-web-pair-copy").hidden=false;webPairAuto=true;
      hint.textContent="Код одноразовый и действует 5 минут. Пока эти настройки открыты, он обновится сам. Для входа с иконки iPhone скопируй код, не открывая веб-версию.";
      webPairExpires=Date.now()+expiresIn*1000;
      webPairTimer=setTimeout(()=>{
        clearWebPair();
        hint.textContent="Срок кода истёк.";
        return refreshWebPairIfDue();
      },expiresIn*1000);
    }catch{
      webPairAuto=false;
      hint.textContent="Не удалось получить код. Нажми «Получить код для входа» ещё раз.";
    }finally{webPairPending=false;button.disabled=false;}
  }
  byId("city-web-recheck").addEventListener("click",()=>void openStandaloneCity());
  if(webSurface)byId("city-web-paste-form").addEventListener("submit",event=>{
    event.preventDefault();
    if(webAuthenticating)return;
    const input=byId("city-web-paste"),proof=readCityPairInput(input.value,window.location.origin);
    if(!proof){
      byId("city-web-paste-status").textContent=input.value.trim()?"В этом тексте нет действительного кода доступа.":"Сначала введи код доступа.";
      input.focus();
      return;
    }
    void openStandaloneCity(proof);
  });
  if(webSurface)window.addEventListener("hashchange",()=>{
    if(webAuthenticated){if(window.location.hash)window.history.replaceState(null,"","/city-web");}
    else void openStandaloneCity();
  });
  if(!webSurface)document.addEventListener?.("visibilitychange",refreshWebPairIfDue);
  byId("city-web-pair-request").addEventListener("click",requestWebPair);
  byId("city-web-pair-copy").addEventListener("click",async()=>{
    const link=byId("city-web-pair-open"),field=byId("city-web-pair-code"),hint=byId("city-web-pair-status");
    const path=link.getAttribute("href");
    if(!isCityPairPath(path))return;
    if(Date.now()>=webPairExpires){refreshWebPairIfDue();return;}
    const code=path.slice("/city-web#pair=".length);
    try{
      await navigator.clipboard.writeText(code);
      if(link.getAttribute("href")===path)hint.textContent="Код скопирован. Открой Новоленд с иконки, вставь код и нажми «Войти в Новоленд».";
    }catch{
      if(link.getAttribute("href")!==path)return;
      field.value=code;field.hidden=false;field.focus();field.select();
      hint.textContent="Выделен код. Нажми «Скопировать», затем вставь в Новоленде с иконки.";
    }
  });
  byId("city-web-pair-open").addEventListener("click",event=>{
    if(webSurface||typeof app?.openLink!=="function")return;
    const path=byId("city-web-pair-open").getAttribute("href");
    if(isCityPairPath(path)){
      if(Date.now()>=webPairExpires){event.preventDefault();refreshWebPairIfDue();return;}
      try{app.openLink(window.location.origin+path);event.preventDefault();}catch{ /* The link still works as a normal anchor. */ }
    }
  });
  byId("city-web-logout").addEventListener("click",async()=>{
    if(!webSurface||!webAuthenticated||webLoggingOut)return;
    webLoggingOut=true;
    const button=byId("city-web-logout");
    button.disabled=true;byId("city-web-logout-status").textContent="";
    try{
      const result=await fetch("/city-web-logout",{method:"POST",credentials:"same-origin",cache:"no-store"});
      if(!result.ok&&result.status!==401)throw Error(String(result.status));
      webAuthenticated=false;storyDrafts.clear();byId("city-shell").hidden=true;window.location.replace("/city-web");
    }catch{byId("city-web-logout-status").textContent="Не удалось выйти. Попробуй ещё раз.";}
    finally{webLoggingOut=false;button.disabled=false;}
  });

  const outdoorCoords = {
    home:[56,40], residential:[56,109], park:[56,182], waterfront:[56,267],
    center:[180,182], office:[180,40], businesscenter:[60,42], modelagency:[304,40], cafe:[180,109], restaurant:[180,267],
    mall:[304,182], gym:[304,267], reception:[238,322], gymlounge:[310,322],nightclub:[304,109],
    cityhall:[41,322],bank:[106,322],stripclub:[171,322]
  };
  const indoorCoords={center:[180,30],nightclub:[180,82],clubfoyer:[180,134],clubcloakroom:[56,134],clubdance:[56,200],clubbar:[56,267],clublounge:[180,200],clubvip:[180,267],clubhall:[304,134],clubrestroom:[304,200],clubstallone:[245,315],clubstalltwo:[294,315],clubstallthree:[343,315]};
  const labels = {home:"Дом",residential:"Квартал",park:"Парк",waterfront:"Набережная",center:"Центр",cityhall:"Мэрия",bank:"Банк",stripclub:"Клуб 18+",stripclubvip:"VIP-зал",stripclubprivate:"Приват",stripclubrestroom:"Туалет",stripclubstall:"Закрыто",office:"Деловой квартал",businesscenter:"Бизнес-центр",businesscenteroffice:"Кабинет Макса",modelagency:"Агентство","modelagencystudio":"Студия",cafe:"Кафе",restaurant:"Ресторан",mall:"ТЦ",gym:"Фитнес",reception:"Ресепшен",gymlounge:"Отдых",nightclub:"Клуб",clubfoyer:"Фойе",clubcloakroom:"Гардероб",clubdance:"Танцпол",clubbar:"Бар",clublounge:"Лаунж",clubvip:"VIP",clubhall:"Коридор",clubrestroom:"Туалет",clubstallone:"1",clubstalltwo:"2",clubstallthree:"3"};
  const symbols = {
    home:"M-13 0 L0 -13 13 0 M-10 -2 V13 H10 V-2 M-3 13 V5 H3 V13",
    residential:"M-14 12 V-7 H-2 V12 M2 12 V-12 H14 V12 M-10 -3 H-6 M-10 2 H-6 M6 -7 H10 M6 -2 H10 M6 3 H10",
    park:"M-12 8 L-5 -9 2 8 Z M-5 8 V14 M1 5 L8 -11 15 5 Z M8 5 V14",
    waterfront:"M-14 -7 Q-10 -11 -6 -7 T2 -7 T10 -7 T18 -7 M-14 0 Q-10 -4 -6 0 T2 0 T10 0 T18 0 M-14 7 Q-10 3 -6 7 T2 7 T10 7 T18 7",
    center:"M-15 12 V-3 H-5 V12 M-5 12 V-13 H6 V12 M6 12 V-7 H15 V12 M-1 -8 H2 M-1 -3 H2 M-1 2 H2",
    cityhall:"M-15 -4 L0 -14 15 -4 Z M-12 12 H12 M-9 -2 V10 M0 -2 V10 M9 -2 V10",
    bank:"M-14 -7 H14 V11 H-14 Z M-14 -2 H14 M-9 5 H-3 M6 5 H10",
    stripclub:"M0 -14 L4 -4 15 -3 7 4 9 14 0 8 -9 14 -7 4 -15 -3 -4 -4 Z",
    office:"M-11 13 V-13 H11 V13 M-6 -8 H-3 M3 -8 H6 M-6 -2 H-3 M3 -2 H6 M-6 4 H-3 M3 4 H6 M-3 13 V9 H3 V13",
    cafe:"M-11 -7 H7 V4 Q7 11 -2 11 Q-11 11 -11 4 Z M7 -5 H11 Q17 -5 14 2 Q12 6 7 5 M-14 14 H13 M-5 -11 L-3 -15 M2 -11 L4 -15",
    restaurant:"M-13 -13 V-3 Q-13 1 -9 1 V14 M-9 -13 V1 M-5 -13 V-3 Q-5 1 -9 1 M3 14 V-3 Q3 -13 10 -13 V14",
    mall:"M-13 -5 H13 L11 13 H-11 Z M-6 -5 V-8 A6 6 0 0 1 6 -8 V-5",
    gym:"M-15 -4 H-10 V4 H-15 Z M10 -4 H15 V4 H10 Z M-10 -8 H-5 V8 H-10 Z M5 -8 H10 V8 H5 Z M-5 0 H5",
    reception:"M-13 8 H13 M-10 5 A10 10 0 0 1 10 5 Z M0 -5 V-9 M-2 -9 H2",
    gymlounge:"M-14 2 V-5 Q-14 -8 -9 -8 H9 Q14 -8 14 -5 V2 M-14 2 H14 V10 H-14 Z M-11 10 V13 M11 10 V13"
  };
  let data, selected, busy = false;
  let visualVersion=0,visualUrl=null,visualTimer=null,visualFrame=null;
  let cityFilter="all", autoTimer=null, overviewMap=false;
  const ignoredOffers=new Set();
  const svg = (tag, attrs = {}) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg",tag);
    for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,String(value));
    return node;
  };
  function element(tag,text,cls){
    const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;
  }
  const locationWindow=byId("city-location-window");
  const mapWindow=byId("city-map-window");
  const gymDialog=byId("city-gym-dialog"),gymButton=byId("city-gym-open"),gymStatus=byId("city-gym-status"),gymNote=byId("city-gym-note");
  const gymResident=byId("city-gym-resident"),gymTalk=byId("city-gym-talk");
  const player3D={id:"player:max",name:"Макс",player:true};
  let gymSession=null,gymSequence=0,gymPlace=null,gymPreferred=false,gymGalleryId="",gymRosterSignature="";
  function cityRoster3D(){
    const items=new Map([[player3D.id,player3D]]);
    for(const person of data?.characters||[]){
      if(typeof person.characterId==="string"&&typeof person.name==="string"&&person.name.trim()&&!["макс","max"].includes(person.name.trim().toLowerCase())){
        items.set(person.characterId,{id:person.characterId,name:person.name,age:person.profile?.age});
      }
    }
    return items;
  }
  function cityLive3D(registry=cityRoster3D()){
    const people=new Map([[player3D.id,player3D]]);
    for(const p of confirmedCast()){
      if(p.characterId&&typeof p.name==="string"&&!["макс","max"].includes(p.name.trim().toLowerCase())){
        people.set(p.characterId,registry.get(p.characterId)??{id:p.characterId,name:p.name});
      }
    }
    return [...people.values()];
  }
  function updateGymPeople(){
    if(!gymDialog.open)return;
    const registry=cityRoster3D(),nearby=cityLive3D(registry);
    for(const p of nearby)registry.set(p.id,p);
    const signature=JSON.stringify([...registry.values()].map(({id,name})=>[id,name]));
    if(signature!==gymRosterSignature){
      gymRosterSignature=signature;
      if(gymGalleryId&&!registry.has(gymGalleryId))gymGalleryId="";
      gymResident.replaceChildren();
      const base=document.createElement("option");base.value="";base.textContent="Кто здесь";gymResident.append(base);
      for(const person of registry.values()){
        const opt=document.createElement("option");opt.value=person.id;opt.textContent=person.name;gymResident.append(opt);
      }
      gymResident.value=gymGalleryId;
    }
    const selected=registry.get(gymGalleryId);
    const allowedMeet=!busy&&!data?.paused&&!data?.cityTime?.pending&&selected&&selected.id!==player3D.id&&nearby.some(p=>p.id===selected.id);
    gymTalk.hidden=!allowedMeet;
    const here=nearby.slice(1);
    byId("city-gym-status-text").textContent=selected?"Просмотр модели · "+selected.name:
      here.length?"Рядом: "+here.slice(0,4).map(p=>p.name).join(", ")+(here.length>4?" и ещё "+(here.length-4):""):
      "Макс здесь. Других подтверждённых персонажей рядом нет.";
    if(selected){
      if(gymSession&&byId("city-gym-canvas").dataset.galleryId!==selected.id){
        gymSession.setGallery(selected);byId("city-gym-canvas").dataset.galleryId=selected.id;
      }
    }else{
      gymSession?.setLive(nearby);
      delete byId("city-gym-canvas").dataset.galleryId;
    }
  }
  function resetGym(){
    gymSequence++;
    gymSession?.destroy();gymSession=null;gymPlace=null;gymGalleryId="";gymRosterSignature="";
    const canvas=byId("city-gym-canvas");
    canvas?.replaceWith(canvas.cloneNode(false));
    gymButton.disabled=false;
  }
  function closeGym(keepPreference=false){
    if(keepPreference!==true)gymPreferred=false;
    if(gymDialog.open)gymDialog.close();
    resetGym();
  }
  const twoDOnlyRooms=new Set(${JSON.stringify(STRIP_CLUB_ROOM_IDS)});
  const canOpenGym=location=>Boolean(location&&data?.gym3DAvailable===true&&!twoDOnlyRooms.has(location.id));
  async function openGym(){
    const location=data?.locations.find(l=>l.id===data.currentId);
    if(!locationWindow.open||!canOpenGym(location)||gymDialog.open||!hasCityIdentity())return;
    gymNote.hidden=true;gymStatus.hidden=false;gymButton.disabled=true;gymPlace=location.id;gymPreferred=true;
    byId("city-gym-title").textContent=location.name;
    gymDialog.showModal();updateGymPeople();
    const sequence=++gymSequence;
    const live=()=>sequence===gymSequence&&gymDialog.open&&locationWindow.open&&data?.currentId===location.id&&hasCityIdentity();
    const fail=()=>{
      if(!live())return;
      closeGym();
      gymNote.textContent="Не удалось открыть 3D. Обычная локация по-прежнему доступна.";
      gymNote.hidden=false;
    };
    try{
      const mod=await import("/city-gym-3d/scene.js");
      if(!live())return;
      gymSession=mod.mountCityGym3D({canvas:byId("city-gym-canvas"),controls:byId("city-gym-controls"),location,residents:cityLive3D(),onError:fail});
      gymStatus.hidden=true;updateGymPeople();
    }catch{fail();}
  }
  gymButton.addEventListener("click",()=>void openGym());
  byId("city-gym-close").addEventListener("click",()=>closeGym());
  byId("city-gym-map").addEventListener("click",()=>{closeGym(true);openMapWindow(true);});
  gymResident.addEventListener("change",()=>{gymGalleryId=gymResident.value;updateGymPeople();});
  gymTalk.addEventListener("click",()=>{
    if(gymTalk.hidden||!confirmedCast().some(p=>p.characterId===gymGalleryId))return;
    const person=gymGalleryId;closeGym();void meet(person);
  });
  gymDialog.addEventListener("cancel",e=>{e.preventDefault();closeGym();});
  gymDialog.addEventListener("close",()=>{if(!gymDialog.open&&gymSession)resetGym();});
  const locationBackground=byId("city-location-background");
  const locationActions=byId("city-location-actions");
  let locationShownId=null,locationAssetUrl=null,locationVersion=0,observationsOpen=false,verifiedArchitecturalArt=false;
  let mapTarget=null,mapResume=false,mapStepBusy=false,mapStepIssue="";
  const mapStepButton=byId("city-map-step");
  function dropLocationAsset(){
    locationVersion++;
    if(locationAssetUrl!==null){URL.revokeObjectURL(locationAssetUrl);locationAssetUrl=null;}
    locationBackground.removeAttribute("src");locationBackground.hidden=true;
    locationShownId=null;verifiedArchitecturalArt=false;
    locationWindow.removeAttribute("data-architectural-plate");
    locationWindow.removeAttribute("data-fit-architectural-header");
    locationBackground.style?.removeProperty?.("object-position");
  }
  function updateArchitecturalFloor(){
    const place=locationShownId,ref=Object.hasOwn(architecturalFloors,place)?architecturalFloors[place]:null;
    const w=locationWindow.clientWidth,h=locationWindow.clientHeight;
    if(!verifiedArchitecturalArt||!ref||!locationWindow.open||locationBackground.hidden||!w||!h)return;
    const projection=projectArchitecturalFloor(ref,w,h,locationBackground.naturalWidth,locationBackground.naturalHeight);
    locationWindow.removeAttribute("data-fit-architectural-header");
    if(!projection){locationWindow.removeAttribute("data-architectural-plate");return;}
    locationBackground.style?.setProperty("object-position",String((w<=h?ref.portraitFocus:ref.landscapeFocus)*100)+"% center");
    for(const [key,value] of [["x",projection.x],["width",projection.width],["y",projection.y],["base",projection.standingHeight/.948]]){
      locationWindow.style?.setProperty("--ref-"+key,value.toFixed(2)+"px");
    }
    locationWindow.setAttribute("data-architectural-plate",place);
    if(Number.isFinite(ref.minFloor)&&w<=h){
      const groupClearance=projection.y - projection.standingHeight*1.16 - 8;
      locationWindow.style?.setProperty("--ref-header-max",Math.max(72,groupClearance).toFixed(2)+"px");
      locationWindow.setAttribute("data-fit-architectural-header","");
    }

  }
  locationBackground.addEventListener("load",updateArchitecturalFloor);
  locationBackground.addEventListener("error",()=>{
    if(locationWindow.open)locationBackground.hidden=true;
    locationWindow.removeAttribute("data-architectural-plate");
    locationWindow.removeAttribute("data-fit-architectural-header");
  });
  async function renderLocationBackground(loc){
    if(locationShownId===loc.id)return;
    dropLocationAsset();
    locationShownId=loc.id;
    const version=locationVersion;
    const color=[...loc.id].reduce((value,c)=>(value*31+c.charCodeAt(0))%360,0);
    locationWindow.style?.setProperty("--place-hue",String(color));
    byId("city-location-symbol-path").setAttribute("d",symbols[loc.id]||symbols[loc.parent]||symbols.center);
    const art=venueArt.get(loc.id);
    const depth=getLocationDepth(loc.id);
    const authored=Object.hasOwn(floorCalibrations,loc.id)?floorCalibrations[loc.id]:null;
    if(loc.id==="homehall"&&authored)locationWindow.setAttribute("data-compact-floor","");
    else locationWindow.removeAttribute("data-compact-floor");
    const floor=authored??[50,94,art?.floorPercent??depth.floor,1,73,49,85,1];
    ["x","w","y","scale","land-x","land-w","land-y","land-scale"].forEach((key,i)=>
      locationWindow.style?.setProperty("--floor-"+key,String(floor[i])+(key.endsWith("scale")?"":"%")));
    applyLocationDepth(locationWindow,depth);
    const landmark=Object.hasOwn(architecturalFloors,loc.id)?architecturalFloors[loc.id]:null;
    if(art){
      verifiedArchitecturalArt=Boolean(landmark&&art.src.endsWith("-"+landmark.digest.slice(0,20)+".webp"));
      locationBackground.src=art.src;locationBackground.hidden=false;updateArchitecturalFloor();return;
    }
    try{
      const response=await cityFetch("/city-location-backdrop",{headers:{...cityAuthHeaders(),"X-City-Location":loc.id},cache:"no-store"});
      const stillHere=()=>version===locationVersion&&locationWindow.open&&data?.currentId===loc.id;
      if(!response.ok||!stillHere())return;
      const blob=await response.blob();
      if(!stillHere()||!["image/png","image/jpeg","image/webp"].includes(blob.type)||!blob.size||blob.size>8*1024*1024)return;
      if(landmark&&globalThis.crypto?.subtle){
        try{
          const bytes=await crypto.subtle.digest("SHA-256",await blob.arrayBuffer());
          const digest=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
          if(!stillHere())return;
          verifiedArchitecturalArt=digest===landmark.digest;
        }catch{/* An unverified or replaced plate uses the ordinary floor settings. */}
      }
      if(!stillHere())return;
      locationAssetUrl=URL.createObjectURL(blob);
      locationBackground.src=locationAssetUrl;locationBackground.hidden=false;updateArchitecturalFloor();
    }catch{ /* The current location is still playable without a catalog image. */ }
  }
  function getLocationDepth(locationId){return Object.prototype.hasOwnProperty.call(locationDepth,locationId)?locationDepth[locationId]:depthFallback;}
  function applyLocationDepth(node,profile){
    node.setAttribute("data-location-depth",profile.kind);
    node.style?.setProperty("--city-ground-shade",String(profile.shade));
    node.style?.setProperty("--city-edge-shade",String(profile.edge));
  }
  const castLayer=byId("city-cast-layer");
  const castNodes=new Map();
  const loadedCharacterCutouts=new Map();
  function cityCutoutId(person){
    const id=person?.characterId||person?.id;
    return typeof id==="string"&&(person?.hasCutout===true||data?.characters?.some(c=>c.characterId===id&&c.hasCutout===true))?id:null;
  }
  function legacySofiaLook(id,location){
    if(id!==sofiaId||!location)return null;
    const district=location.parent||location.id;
    if(district==="home")return "home";
    if(["gym","reception","gymlounge"].includes(district))return "gym";
    if(["cafe","restaurant"].includes(district))return "cafe";
    return null;
  }

  let selectedSofiaLook="",sofiaSelectionVersion=0,showSofiaGymLaces=false,gymPoseVersion=0;
  const gymLacesLook=${JSON.stringify(citySofiaGymLacesLook)};
  const sofiaGymPose=byId("city-sofia-gym-pose"),sofiaGymStanding=byId("city-sofia-gym-standing"),sofiaGymLaces=byId("city-sofia-gym-laces");
  const sofiaWardrobePanel=byId("city-sofia-wardrobe"),sofiaSelect=byId("city-sofia-look"),sofiaNote=byId("city-sofia-wardrobe-note");
  function sofiaCutoutLook(id,location){
    if(id!==sofiaId||!location)return null;
    return selectedSofiaLook||defaultCitySofiaOutfit(location);
  }
  // Outfit art revision: Sofia studio face 23. Refresh already loaded sprite images.
  function pictureForCityCharacter(person,frame,change,location,turned=false,override,unavailable){
    // Victoria's verified profile photo is the avatar, not the legacy full-body sprite.
    if(frame==="head"&&(person?.characterId||person?.id)===victoriaId&&override===undefined){
      if(!hasCityIdentity()){unavailable?.();return;}
      const portrait=data?.characters?.find(c=>c.characterId===victoriaId)?.portraitUrl;
      if(typeof portrait!=="string"||!portrait.startsWith("https://")){unavailable?.();return;}
      const img=element("img",null,"city-cutout city-cutout-head");
      img.alt="";img.decoding="async";img.style.objectPosition="50% 50%";img.src=portrait;
      change(img);return;
    }


    const kiraHead=frame==="head"&&(person?.characterId||person?.id)===phonePins[1];
    const kiraProfile=(person?.characterId||person?.id)===phonePins[1]&&override===${JSON.stringify(kiraProfileLook)};
    const id=kiraHead||kiraProfile?phonePins[1]:cityCutoutId(person);
    if(!id||!hasCityIdentity()||typeof URL.createObjectURL!=="function"){unavailable?.();return;}
    const style=sofiaCutoutLook(id,location);
    const avatar=frame==="head"&&(id===sofiaId||kiraHead)&&override===undefined;
    const look=avatar?(id===sofiaId?${JSON.stringify(citySofiaCanonicalAvatarLook)}:${JSON.stringify(citySofiaAvatarLook)}):override!==undefined?override:(style&&turned?style+"-turn":style)||defaultFriendLook(friendWardrobe,id,location);
    const key=look?id+":"+look:id;
    if(!loadedCharacterCutouts.has(key)){
      if(loadedCharacterCutouts.size>=132){unavailable?.();return;}
      const request=(async()=>{
        try{
          const response=await cityFetch("/city-character-cutout",{headers:{...cityAuthHeaders(),"X-City-Character":id,...(look?{"X-City-Outfit-Look":look}:{})},cache:"no-store"});
          if(!response.ok)return null;
          const blob=await response.blob();
          if(!["image/webp","image/png"].includes(blob.type)||!blob.size||blob.size>512*1024)return null;
          return URL.createObjectURL(blob);
        }catch{return null;}
      })();
      loadedCharacterCutouts.set(key,request);
      void request.then(url=>{if(!url&&loadedCharacterCutouts.get(key)===request)loadedCharacterCutouts.delete(key);});
    }
    void loadedCharacterCutouts.get(key).then(url=>{
      if(!url||!hasCityIdentity()){
        if(!url&&avatar&&!kiraHead&&hasCityIdentity())pictureForCityCharacter(person,frame,change,location,turned,null,unavailable);
        else unavailable?.();
        return;
      }
      const img=element("img",null,"city-cutout"+(frame==="head"?" city-cutout-head":""));
      img.alt="";img.decoding="async";img.src=url;
      change(img);
    });
  }
  let castLocation=null,castPoll=null,castPosePoll=null;
  const reducedCastMotion=()=>window.matchMedia?.("(prefers-reduced-motion: reduce)").matches===true;
  let approachMotion=null,nearbyConversation=null;
  let castClipSequence=0;
  function locationMeetNote(text){
    const status=byId("city-location-meet-note");
    status.hidden=!text;
    status.textContent=text;
  }
  async function bringSpeakerCloser(characterId,locationId){
    if(!locationWindow.open||castLocation!==locationId)return;
    const sprite=castNodes.get(characterId)?.button;
    if(!sprite)return;
    if(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches||typeof sprite.animate!=="function")return;
    sprite.setAttribute("data-approaching","true");
    castLayer.setAttribute("data-approach","true");
    let timer;
    try{
      const motion=sprite.animate([
        {transform:"translateY(0) scale(1)",offset:0},
        {transform:"translateY(0px) scale(1.13)",offset:.52},
        {transform:"translateY(0px) scale(1.22)",offset:1},
      ],{duration:380,easing:"ease-out",fill:"forwards"});
      approachMotion=motion;
      await Promise.race([motion.finished.catch(()=>{}),new Promise(resolve=>{timer=setTimeout(resolve,480);})]);
    }catch{ /* Opening the confirmed conversation must not depend on animation support. */ }
    finally{if(timer!==undefined)clearTimeout(timer);}
  }
  function showNearbySpeaker(story){
    const panel=byId("story-nearby-speaker"),near=nearbyConversation;
    if(!near||!story?.active||story.id!==near.storyId||!story.participants.some(person=>person.characterId===near.characterId)){
      panel.hidden=true;panel.replaceChildren();return;
    }
    const {shape,color}=spriteStyle(near.characterId);
    const figure=svg("svg",{viewBox:"20 1 54 57","aria-hidden":"true"});
    figure.append(svg("path",{d:shape.outline,fill:"#1b1225",stroke:color,"stroke-width":"2.2","stroke-linejoin":"round"}));
    const label=element("div");
    label.append(element("strong",near.name),element("small","Собеседник этой встречи"));
    panel.replaceChildren(figure,label);panel.hidden=false;
    const person=data?.characters?.find(c=>c.characterId===near.characterId);
    if(person)pictureForCityCharacter(person,"head",img=>{
      if(panel.hidden||nearbyConversation!==near||!Array.from(panel.children).includes(figure))return;
      img.addEventListener("error",()=>panel.replaceChildren(figure,label));
      panel.replaceChildren(img,label);
    });
  }

  function spriteStyle(id){
    let hash=2166136261;
    for(const ch of id)hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0;
    return {shape:spriteShapes[hash%spriteShapes.length],color:spriteColors[(hash>>>8)%spriteColors.length]};
  }
  function confirmedCast(){
    return (data?.visitors||[]).filter(v=>v.present===true&&typeof v.characterId==="string"&&v.characterId&&typeof v.name==="string"&&v.name);
  }
  function makeLocationSprite(person,location){
    const {shape,color}=spriteStyle(person.characterId);
    const button=element("button",null,"city-cast-sprite");
    button.type="button";
    const figure=svg("svg",{viewBox:"0 0 94 188","aria-hidden":"true"});
    figure.append(
      svg("ellipse",{cx:47,cy:179,rx:31,ry:5,fill:"#100b1b",opacity:".32"}),
      svg("ellipse",{cx:47,cy:178,rx:23,ry:3,fill:"#09050f",opacity:".62"}),
    );
    // Reuse the same authored silhouette in three clipped pieces, so that
    // individual legs can step locally without video or a generation request.
    const defs=svg("defs");
    const clipPrefix="city-person-part-"+(++castClipSequence)+"-";
    const knee=shape.stepAt??128;
    const slices=[
      {x:0,y:knee-1,width:47,height:190-knee,cls:"city-cast-step-left"},
      {x:47,y:knee-1,width:47,height:190-knee,cls:"city-cast-step-right"},
      {x:0,y:0,width:94,height:knee+1,cls:"city-cast-torso"},
    ];
    figure.append(defs);
    for(const [index,slice] of slices.entries()){
      const clipId=clipPrefix+index,clip=svg("clipPath",{id:clipId});
      // Shape geometry uses an internal path rather than a rectangular image.
      clip.append(svg("path",{d:"M"+slice.x+" "+slice.y+" h"+slice.width+" v"+slice.height+" h-"+slice.width+" Z"}));
      defs.append(clip);
      const moving=svg("g",{class:slice.cls});
      const paint=svg("g",{"clip-path":"url(#"+clipId+")"});
      paint.append(
        svg("path",{d:shape.outline,fill:"#24182e",stroke:color,"stroke-width":"2.2","stroke-linejoin":"round"}),
        svg("path",{d:shape.detail,fill:"none",stroke:color,"stroke-width":"1.55","stroke-linecap":"round","stroke-linejoin":"round",opacity:".72"}),
      );
      moving.append(paint);figure.append(moving);
    }
    const name=element("span",person.name,"city-cast-name");
    const id=person.characterId;
    button.append(figure,name);
    let primary=null,poses=[],poseIndex=0;
    const activeSprite=()=>locationWindow.open&&castLocation===location.id&&castNodes.get(id)?.button===button;
    const showPose=index=>{
      if(!primary||!poses.length)return;
      poseIndex=index%(poses.length+1);
      primary.hidden=poseIndex!==0;
      poses.forEach((entry,i)=>{entry.img.hidden=poseIndex!==i+1;});
      button.dataset.pose=poseIndex===0?"front":poses[poseIndex-1].look;
    };
    const install=(img,look)=>{
      if(!activeSprite())return;
      primary=img;button.dataset.pose="front";
      img.addEventListener("error",()=>{
        primary=null;poses=[];poseIndex=0;button.replaceChildren(figure,name);
      },{once:true});
      button.replaceChildren(img,name);
      if(!look||reducedCastMotion())return;
      const variants=look==="wardrobe-signature-black"?signaturePoses:
        id===sofiaId&&!look.startsWith("wardrobe-")?[look+"-turn"]:[];
      variants.forEach((pose,i)=>pictureForCityCharacter(person,"full",other=>{
        const ready=()=>{
          if(!activeSprite()||primary!==img||!other.naturalWidth)return;
          other.hidden=true;
          poses.push({img:other,look:pose,order:i});
          // Keep the intended turn/profile/look-back order as images finish asynchronously.
          poses.sort((a,b)=>a.order-b.order);
          showPose(0);
          button.insertBefore(other,name);
        };
        if(other.complete)ready();
        else other.addEventListener("load",ready,{once:true});
      },location,false,pose));
    };
    const look=id===sofiaId&&showSofiaGymLaces&&canShowSofiaGymPose(location)?gymLacesLook:sofiaCutoutLook(id,location);
    pictureForCityCharacter(person,"full",img=>install(img,look),location,false,look,()=>{
      if(!activeSprite()||!look?.startsWith("wardrobe-"))return;
      const fallback=look===gymLacesLook?sofiaCutoutLook(id,location):legacySofiaLook(id,location);
      pictureForCityCharacter(person,"full",img=>install(img,fallback),location,false,fallback);
    });
    button.addEventListener("click",()=>{
      if(!locationWindow.open||data?.currentId!==castLocation||!confirmedCast().some(v=>v.characterId===id))return;
      if(id===sofiaId&&showSofiaGymLaces){
        showSofiaGymLaces=false;gymPoseVersion++;castNodes.delete(id);renderLocationCast(location);
      }
      void meet(id);
    });
    return {button,name,flip:()=>showPose(poseIndex+1),faceForward:()=>showPose(0)};
  }
  function canShowSofiaGymPose(current,list=confirmedCast()){
    return current?.id==="gym"&&data?.currentId==="gym"&&locationWindow.open&&
      !data?.paused&&!busy&&!data?.cityTime?.pending&&list.length===1&&list[0].characterId===sofiaId&&
      cityCutoutId(list[0])&&locationBackground.getAttribute("src")===venueArt.get("gym")?.src&&
      sofiaCutoutLook(sofiaId,current)==="wardrobe-v2-sport-black";
  }
  function changeGymPose(laces){
    const current=data?.locations.find(v=>v.id===castLocation);
    if(!canShowSofiaGymPose(current))return;
    const person=confirmedCast()[0],version=++gymPoseVersion;
    const stillCurrent=()=>version===gymPoseVersion&&canShowSofiaGymPose(current);
    const apply=()=>{
      if(!stillCurrent())return;
      showSofiaGymLaces=laces;castNodes.delete(sofiaId);sofiaNote.textContent="";renderLocationCast(current);
    };
    if(!laces){apply();return;}
    const fail=()=>{if(stillCurrent())sofiaNote.textContent="Не удалось загрузить позу. Оставил прежнюю.";};
    pictureForCityCharacter(person,"full",img=>{
      if(typeof img.decode==="function")void img.decode().then(apply,fail);
      else if(img.complete&&img.naturalWidth)apply();
      else {img.addEventListener("load",apply,{once:true});img.addEventListener("error",fail,{once:true});}
    },current,false,gymLacesLook,fail);
  }
  sofiaGymStanding.addEventListener("click",()=>changeGymPose(false));
  sofiaGymLaces.addEventListener("click",()=>changeGymPose(true));
  function renderQuietPresence(list){
    const panel=byId("city-quiet-presence");
    const observations=list.filter(person=>typeof person.quietActivity==="string"&&person.quietActivity.trim()).slice(0,4)
      .map(person=>person.name+" "+person.quietActivity+".");
    if(JSON.stringify(Array.from(panel.children).map(node=>node.textContent))!==JSON.stringify(observations)){
      panel.replaceChildren(...observations.map(line=>element("p",line)));
    }
    panel.hidden=observations.length===0;
  }
  function renderLocationCast(current){
    const list=confirmedCast(),gymPoseAllowed=canShowSofiaGymPose(current,list);
    renderQuietPresence(data?.paused||data?.cityTime?.pending?[]:list);
    byId("city-room-gift").hidden=!data?.commerceAvailable||!list.length;
    sofiaGymPose.hidden=!gymPoseAllowed;
    if(!gymPoseAllowed&&showSofiaGymLaces){showSofiaGymLaces=false;gymPoseVersion++;castNodes.delete(sofiaId);}
    sofiaGymStanding.setAttribute("aria-pressed",String(!showSofiaGymLaces));
    sofiaGymLaces.setAttribute("aria-pressed",String(showSofiaGymLaces));
    const sofiaHere=list.some(person=>person.characterId===sofiaId&&cityCutoutId(person));
    sofiaWardrobePanel.hidden=!sofiaHere;
    if(!sofiaHere||castLocation!==current.id){
      sofiaSelectionVersion++;sofiaSelect.value=selectedSofiaLook;sofiaNote.textContent="";
    }
    if(castLocation!==current.id){
      castLayer.replaceChildren();castNodes.clear();castLocation=current.id;
    }
    const seen=new Set(),nodes=[],depth=getLocationDepth(current.id);
    for(const person of [...list].sort((a,b)=>a.characterId.localeCompare(b.characterId))){
      if(seen.has(person.characterId))continue;
      seen.add(person.characterId);
      const sprite=castNodes.get(person.characterId)||makeLocationSprite(person,current);
      castNodes.set(person.characterId,sprite);
      sprite.button.disabled=busy||data.paused||Boolean(data.cityTime?.pending);
      const label="Поговорить: "+person.name;
      if(sprite.name.textContent!==person.name)sprite.name.textContent=person.name;
      if(sprite.button.getAttribute("aria-label")!==label)sprite.button.setAttribute("aria-label",label);
      const pose=showSofiaGymLaces&&gymPoseAllowed&&person.characterId===sofiaId ? .62 : 1;
      sprite.button.style?.setProperty("--sprite-depth-scale",standingScale(person.characterId,castRatios,depth.scale*pose).toFixed(3));
      nodes.push(sprite.button);
    }
    for(const id of castNodes.keys())if(!seen.has(id))castNodes.delete(id);
    if(nodes.length<=4)locationWindow.setAttribute("data-fit-group","");
    else locationWindow.removeAttribute("data-fit-group");
    castLayer.style?.setProperty("--cast-visible-count",String(Math.max(1,Math.min(nodes.length,4))));
    const currentNodes=Array.from(castLayer.children);
    if(nodes.length!==currentNodes.length||nodes.some((node,i)=>node!==currentNodes[i]))castLayer.replaceChildren(...nodes);
  }
  sofiaSelect.addEventListener("change",()=>{
    if(!locationWindow.open||sofiaWardrobePanel.hidden)return;
    const choice=sofiaSelect.value;
    if(choice!==""&&!sofiaWardrobeLooks.has(choice))return;
    const current=data?.locations.find(location=>location.id===castLocation);
    const person=confirmedCast().find(person=>person.characterId===sofiaId);
    if(!current||!person)return;
    const version=++sofiaSelectionVersion;
    const currentSelection=()=>version===sofiaSelectionVersion&&locationWindow.open&&castLocation===current.id&&confirmedCast().some(person=>person.characterId===sofiaId);
    const applied=()=>{
      if(!currentSelection())return;
      selectedSofiaLook=choice;showSofiaGymLaces=false;gymPoseVersion++;sofiaNote.textContent="";castNodes.delete(sofiaId);renderLocationCast(current);
    };
    const failed=()=>{
      if(!currentSelection())return;
      sofiaSelect.value=selectedSofiaLook;sofiaNote.textContent="Образ не загрузился. Предыдущий сохранён.";
    };
    if(!choice){applied();return;}
    sofiaNote.textContent="Загружается…";
    pictureForCityCharacter(person,"full",image=>{
      if(typeof image.decode==="function")void image.decode().then(applied,failed);
      else applied();
    },current,false,choice,failed);
  });
  let npcOpening=null,npcProbeBusy=false,npcSending=false,npcTimer=null,npcVisibleSince=null,npcEpoch=0,serverClockOffset=0;
  const npcPanel=byId("city-npc-panel"),npcInput=byId("city-npc-text"),npcLater=byId("city-npc-later"),
    npcSend=byId("city-npc-send"),npcLines=byId("city-npc-lines"),npcStatus=byId("city-npc-status");
  function npcVisible(){
    return locationWindow.open&&!document.hidden&&activeTab==="map-tab"&&!mapWindow.open&&!gymDialog.open;
  }
  function resetNpcOpening(){
    npcEpoch++;npcOpening=null;npcVisibleSince=null;
    if(npcTimer!==null){clearTimeout(npcTimer);npcTimer=null;}
    npcPanel.hidden=true;npcInput.value="";npcStatus.textContent="";
    approachMotion?.cancel();approachMotion=null;castLayer.removeAttribute("data-approach");
    for(const entry of castNodes.values())entry.button.removeAttribute("data-approaching");
  }
  const observeNpcRoom=()=>{npcVisibleSince=Math.round(Date.now()+serverClockOffset);};
  document.addEventListener?.("visibilitychange",()=>{
    if(document.hidden){npcVisibleSince=null;return;}
    if(npcVisible())observeNpcRoom();
  });
  function showNpcMessages(records){
    npcLines.replaceChildren(...records.slice(-12).map(row=>element("p",row.name+": "+row.text)));
  }
  function npcButtons(disabled){
    npcInput.disabled=disabled;npcSend.disabled=disabled;npcLater.disabled=disabled&&npcSending;
    npcLater.textContent=npcOpening?.active?"Завершить разговор":"Не сейчас";
  }
  async function checkNpcOpening(){
    if(!npcVisible()||!npcVisibleSince||npcOpening||npcProbeBusy||busy||!data?.npcOpeningAvailable||
      data.paused||data.cityTime?.pending||!confirmedCast().length)return;
    const epoch=npcEpoch,location=data.currentId;
    npcProbeBusy=true;
    try{
      const response=await cityFetch("/city-npc-opening",{method:"POST",cache:"no-store",headers:{
        ...cityAuthHeaders(),"X-City-Location":location,"X-City-Visible-Since":String(npcVisibleSince)}});
      if(!response.ok||!npcVisible()||epoch!==npcEpoch||location!==data.currentId||data.paused)return;
      const open=(await response.json())?.opening;
      if(!open||epoch!==npcEpoch||!npcVisible()||location!==data.currentId||npcOpening||
         !confirmedCast().some(v=>v.characterId===open.characterId))return;
      npcOpening={...open,location,active:false};npcPanel.hidden=false;
      byId("city-npc-speaker").textContent=open.characterName+" обращается к Максу";
      showNpcMessages([{name:open.characterName,text:open.text}]);npcButtons(false);
      void bringSpeakerCloser(open.characterId,location);
    }catch{}finally{npcProbeBusy=false;}
  }
  async function refreshNpcTranscript(entry){
    if(npcOpening!==entry||!npcVisible())return;
    try{
      const response=await cityFetch("/city-story-transcript",{cache:"no-store",headers:{...cityAuthHeaders(),"X-Story-Id":entry.storyId}});
      if(!response.ok)throw Error("transcript");
      const t=await response.json();
      if(npcOpening!==entry||!npcVisible())return;
      entry.active=t.active;
      if(t.lastId)entry.lastId=t.lastId;
      if(Array.isArray(t.messages))showNpcMessages(t.messages);
      if(t.processing||t.finalizing){
        npcButtons(true);npcStatus.textContent="Ответ готовится…";
        npcTimer=setTimeout(()=>{npcTimer=null;void refreshNpcTranscript(entry);},2200);
        return;
      }
      npcStatus.textContent=t.blockReason||(!t.active?"Разговор сохранён в историях.":"");
      npcButtons(Boolean(t.blocked||!t.active));
    }catch{if(npcOpening===entry){npcButtons(false);npcStatus.textContent="Не удалось обновить переписку. Проверь сохранённую историю.";}}
  }
  async function npcPost(path,payload){
    const response=await cityFetch(path,{method:"POST",cache:"no-store",
      headers:{...cityAuthHeaders(),"Content-Type":"application/json"},body:JSON.stringify(payload)});
    return response.json();
  }
  byId("city-npc-reply").addEventListener("submit",async event=>{
    event.preventDefault();
    const entry=npcOpening,message=npcInput.value.trim();
    if(!entry||npcSending||npcSend.disabled||!message||!npcVisible()||data.currentId!==entry.location)return;
    npcSending=true;npcButtons(true);
    try{
      if(!entry.active){
        const opened=await npcPost("/city-story-action",{action:"resume_npc",id:entry.storyId,locationId:entry.location});
        if(!opened.ok){if(npcOpening===entry)npcStatus.textContent=opened.message||"История недоступна.";return;}
        entry.active=true;
      }
      if(npcOpening!==entry||!npcVisible()||data.currentId!==entry.location)return;
      const result=await npcPost("/city-story-message",{id:entry.storyId,lastId:entry.lastId,message});
      if(result.ok&&npcOpening===entry)npcInput.value="";
      if(npcOpening===entry)npcStatus.textContent=result.message||"";
      await refreshNpcTranscript(entry);
    }catch{
      if(npcOpening===entry){
        npcStatus.textContent="Связь прервалась. Проверь сохранённые реплики перед повтором.";
        await refreshNpcTranscript(entry);
      }
    }finally{npcSending=false;if(npcOpening===entry&&npcTimer===null){npcInput.disabled=false;npcSend.disabled=false;npcLater.disabled=false;npcLater.textContent=entry.active?"Завершить разговор":"Не сейчас";}}
  });
  npcLater.addEventListener("click",async()=>{
    const entry=npcOpening;
    if(!entry||npcSending)return;
    if(entry.active){
      npcSending=true;npcButtons(true);
      try{
        const result=await npcPost("/city-story-action",{action:"finish",id:entry.storyId});
        if(!result.ok){if(npcOpening===entry)npcStatus.textContent=result.message||"Не удалось завершить.";return;}
      }catch{if(npcOpening===entry)npcStatus.textContent="Не удалось завершить разговор.";return;}
      finally{npcSending=false;if(npcOpening===entry)npcButtons(false);}
    }
    if(npcOpening===entry){resetNpcOpening();observeNpcRoom();void load();}
  });
  function watchLocationCast(on){
    if(on&&castPoll===null&&typeof window.setInterval==="function"){
      castPoll=window.setInterval(()=>{
        if(locationWindow.open&&!document.hidden&&!data?.paused&&!busy&&autoTimer===null)void load();
      },30000);
      castPosePoll=window.setInterval(()=>{
        if(!locationWindow.open||document.hidden||mapWindow.open)return;
        if(reducedCastMotion()||busy||data?.paused||castLayer.hasAttribute("data-approach")){
          for(const node of castNodes.values())node.faceForward();
          return;
        }
        for(const node of castNodes.values())node.flip();
      },10000);
    }else if(!on&&castPoll!==null){
      window.clearInterval(castPoll);window.clearInterval(castPosePoll);
      castPoll=null;castPosePoll=null;
    }
  }
  let roomPickerOpen=false,roomPickerBusy=false,roomPickerStatus="";
  function roomDestinations(current){
    const places=new Map((data?.locations||[]).map(loc=>[loc.id,loc]));
    const group=current?.parent?places.get(current.parent):current;
    if(!current||!group)return [];
    const peers=[...places.values()].filter(loc=>loc.parent===group.id&&loc.id!==current.id);
    if(current.parent)peers.unshift(group);
    return peers.flatMap(loc=>{
      if(loc.id==="stripclubstall"||loc.entryOpen===false)return [];
      if(current.links?.includes(loc.id))return [{loc,steps:[loc.id]}];
      if(current.parent===group.id&&loc.parent===group.id&&current.links?.includes(group.id)&&group.links?.includes(loc.id)&&group.entryOpen!==false){
        return [{loc,steps:[group.id,loc.id]}];
      }
      return [];
    });
  }
  function renderRoomPicker(current){
    const toggle=byId("city-room-toggle"),picker=byId("city-room-picker"),list=byId("city-room-list");
    const rooms=roomDestinations(current);
    toggle.hidden=!rooms.length&&!roomPickerBusy;
    toggle.disabled=roomPickerBusy;
    picker.hidden=!roomPickerOpen||!rooms.length&&!roomPickerBusy;
    toggle.setAttribute("aria-expanded",String(!picker.hidden));
    byId("city-room-status").textContent=roomPickerStatus;
    if(picker.hidden)return;
    const restricted=busy||roomPickerBusy||Boolean(data.cityTime?.pending)||data.paused||data.carOccupied;
    const buttons=rooms.map(({loc,steps})=>{
      const button=element("button",loc.name);
      button.type="button";button.disabled=restricted;
      button.addEventListener("click",()=>void moveBetweenRooms(current.id,loc,steps));
      return button;
    });
    list.replaceChildren(...buttons);
    if(data.paused&&!roomPickerStatus)byId("city-room-status").textContent="Во время разговора комнаты не меняются без согласованного перехода.";
  }
  async function moveBetweenRooms(from,loc,steps){
    if(!locationWindow.open||roomPickerBusy||busy||data?.currentId!==from||data.paused||data.carOccupied||data.cityTime?.pending)return;
    roomPickerBusy=true;roomPickerStatus="Переходим: "+loc.name+"…";renderRoomPicker(data.locations.find(x=>x.id===from));
    let arrived=false;
    try{
      for(const to of steps){
        if(!locationWindow.open||!data.locations.find(x=>x.id===data.currentId)?.links?.includes(to))break;
        const confirmed=await move(to,{showRoom:false,renderAfter:false});
        if(!confirmed)break;
        if(data.currentId===loc.id){arrived=true;break;}
      }
      roomPickerStatus=arrived?"":"Переход не подтверждён. Показано текущее помещение.";
      if(arrived)roomPickerOpen=false;
    }finally{
      roomPickerBusy=false;
      if(data)render();
      if(locationWindow.open&&arrived)byId("city-room-toggle").focus?.({preventScroll:true});
    }
  }
  byId("city-room-toggle").addEventListener("click",()=>{
    if(!locationWindow.open||roomPickerBusy)return;
    roomPickerOpen=!roomPickerOpen;roomPickerStatus="";
    renderRoomPicker(data.locations.find(x=>x.id===data.currentId));
  });
  function homeFamilyAvailable(current){
    if(!current||current.id!==data?.currentId||(current.id!=="home"&&current.parent!=="home")||
      data.paused||data.cityTime?.pending||data.storyActive||data.carOccupied)return false;
    return [sofiaId,victoriaId].every(id=>{
      const person=(data.characters||[]).find(p=>p.characterId===id);
      return person&&!person.away&&(person.sharedHomePresence||
        (data.visitors||[]).some(v=>v.characterId===id&&v.present===true));
    });
  }
  async function meetHomeFamily(){
    const current=data?.locations.find(x=>x.id===data.currentId);
    if(busy||storyBusy||!hasCityIdentity()||!homeFamilyAvailable(current))return;
    busy=true;render();
    try{
      await selectTab("stories-tab");
      await performStory("home_family",{locationId:current.id});
    }finally{busy=false;if(data)render();}
  }
  byId("city-home-family").addEventListener("click",()=>void meetHomeFamily());
  function homeSofiaAction(current){
    if(!current||current.id!==data?.currentId||(current.id!=="home"&&current.parent!=="home"))return null;
    const sofia=(data.characters||[]).find(person=>person.characterId===sofiaId||person.name==="София");
    if(!sofia||sofia.away)return null;
    const here=(data.visitors||[]).some(visitor=>visitor.characterId===sofia.characterId&&visitor.present===true);
    return here||sofia.sharedHomePresence?{sofia,here}:null;
  }
  byId("city-home-sofia").addEventListener("click",()=>{
    if(!locationWindow.open||roomPickerBusy)return;
    const target=homeSofiaAction(data?.locations.find(x=>x.id===data.currentId));
    if(target)void meet(target.sofia.characterId);
  });
  function renderLocationWindow(current){
    const holiday=data.holiday,holidayBanner=byId("city-holiday-banner");
    holidayBanner.hidden=typeof holiday?.title!=="string";
    byId("city-holiday-title").textContent=holiday?.title||"";
    byId("city-holiday-text").textContent=holiday?.text||"";
    const open=byId("city-location-open"),detail=byId("city-location-panel-open"),observations=byId("city-observations-toggle");
    open.disabled=!current||busy||data.carOccupied;
    detail.hidden=!current||selected!==current.id||data.carOccupied;
    observations.hidden=detail.hidden||venueArt.has(current?.id);
    gymButton.hidden=!canOpenGym(current);
    if(gymButton.hidden&&gymDialog.open)closeGym();
    if(gymDialog.open&&gymPlace!==current?.id){closeGym(true);queueMicrotask(()=>void openGym());}
    if(!locationWindow.open)return;
    if(!current||data.carOccupied||activeTab!=="map-tab"){closeLocationWindow();return;}
    byId("city-full-location-title").textContent=current.name;
    byId("city-full-location-kicker").textContent="Макс здесь · ID: "+current.id+
      (current.buildingId&&current.buildingId!==current.id?" · здание: "+current.buildingId:"")+(data.paused?" · город на паузе":"");
    byId("city-full-location-note").textContent=current.description||"Местоположение Макса в городе";
    const homeTalk=byId("city-home-sofia"),target=homeSofiaAction(current);
    homeTalk.hidden=!target||data.paused||data.cityTime?.pending;
    homeTalk.disabled=busy||roomPickerBusy;
    homeTalk.textContent=target?.here?"Поговорить с Софией":"Позвать Софию";
    const familyTalk=byId("city-home-family");familyTalk.hidden=!homeFamilyAvailable(current);familyTalk.disabled=busy||roomPickerBusy||storyBusy;
    const condition=byId("city-venue-condition"),report=data.venueCondition;
    const validCondition=report&&typeof report.title==="string"&&report.title.trim()&&typeof report.text==="string"&&report.text.trim();
    condition.hidden=!validCondition;
    condition.textContent=validCondition?report.title.trim().slice(0,100)+": "+report.text.trim().slice(0,240):"";
    byId("city-location-refresh").disabled=busy||roomPickerBusy;
    renderRoomPicker(current);
    void renderLocationBackground(current);
    renderLocationCast(current);
    if(gymDialog.open)updateGymPeople();
  }
  function fitLocationViewport(){
    const viewport=window.visualViewport;
    if(!locationWindow.open||!viewport||!locationWindow.style?.setProperty)return;
    const {width,height,offsetLeft,offsetTop}=viewport;
    if(![width,height,offsetLeft,offsetTop].every(Number.isFinite)||width<=0||height<=0)return;
    // Safari can keep a wider layout viewport after rotation/zoom or when the
    // keyboard opens. Pin this dialog to the part of it the player can see.
    for(const [name,value] of [["width",width],["height",height],["left",Math.max(0,offsetLeft)],["top",Math.max(0,offsetTop)]]){
      locationWindow.style.setProperty("--city-view-"+name,Math.floor(value)+"px");
    }
    updateArchitecturalFloor();
  }
  window.visualViewport?.addEventListener?.("resize",updateArchitecturalFloor);
  window.addEventListener?.("resize",updateArchitecturalFloor);
  window.visualViewport?.addEventListener?.("resize",fitLocationViewport);
  window.visualViewport?.addEventListener?.("scroll",fitLocationViewport);
  window.addEventListener?.("resize",fitLocationViewport);
  function openLocationWindow(){
    if(!data||data.carOccupied||locationWindow.open||!data.locations.some(l=>l.id===data.currentId))return;
    if(mapWindow.open){mapResume=false;mapWindow.close();}
    selected=data.currentId;cityFilter="all";observationsOpen=false;clearCityVisual();
    locationMeetNote("");
    byId("city-observations-toggle").setAttribute("aria-pressed","false");
    byId("city-full-location-actions").append(locationActions);
    locationWindow.showModal();fitLocationViewport();observeNpcRoom();watchLocationCast(true);
    render();
    if(gymPreferred)void openGym();
  }
  function restoreLocationActions(){
    if(locationWindow.open)return;
    roomPickerOpen=false;roomPickerStatus="";
    if(gymDialog.open)closeGym(true);
    gymNote.hidden=true;
    byId("city-location-actions-home").append(locationActions);dropLocationAsset();
    approachMotion?.cancel();approachMotion=null;
    locationMeetNote("");castLayer.removeAttribute("data-approach");
    showSofiaGymLaces=false;gymPoseVersion++;sofiaGymPose.hidden=true;
    sofiaSelectionVersion++;sofiaNote.textContent="";sofiaWardrobePanel.hidden=true;
    resetNpcOpening();watchLocationCast(false);renderQuietPresence([]);castLayer.replaceChildren();castNodes.clear();castLocation=null;
  }
  function closeLocationWindow(){
    if(locationWindow.open)locationWindow.close();
    if(locationShownId!==null)restoreLocationActions();
  }
  locationWindow.addEventListener("close",restoreLocationActions);
  byId("city-location-close").addEventListener("click",()=>{gymPreferred=false;closeLocationWindow();});
  byId("city-location-open").addEventListener("click",openLocationWindow);
  byId("city-location-panel-open").addEventListener("click",openLocationWindow);
  byId("city-location-refresh").addEventListener("click",load);
  byId("city-observations-toggle").addEventListener("click",()=>{
    observationsOpen=!observationsOpen;
    byId("city-observations-toggle").setAttribute("aria-pressed",String(observationsOpen));
    if(observationsOpen)void refreshCityVisual();else{clearCityVisual();renderCityVisual();}
  });
  function routeTo(target){
    if(!target||target===data?.currentId)return [];
    const places=new Map(data.locations.map(loc=>[loc.id,loc]));
    const paths=[[data.currentId]],visited=new Set([data.currentId]);
    for(const path of paths){
      for(const next of places.get(path.at(-1))?.links||[]){
        if(visited.has(next)||!places.has(next))continue;
        if(next===target)return [...path,next];
        visited.add(next);paths.push([...path,next]);
      }
    }
    return [];
  }
  function openMapWindow(fromLocation=false,target=null){
    if(!data||mapWindow.open)return;
    mapResume=fromLocation;
    if(locationWindow.open)closeLocationWindow();
    mapTarget=target;mapStepIssue="";overviewMap=Boolean(target);
    mapWindow.showModal();render();
  }
  function renderMapNavigation(current){
    if(!mapWindow.open)return;
    byId("city-map-title").textContent=overviewMap?"Карта города":"Схема поблизости";
    byId("city-map-current").textContent=current?.name?current.name+" · ID: "+current.id:"Место уточняется";
    const route=routeTo(mapTarget),next=route[1],place=id=>data.locations.find(l=>l.id===id);
    const target=place(mapTarget),propose=Boolean(next&&canProposeSceneTravel(next));
    byId("city-map-destination").textContent=target?.name?target.name+" · ID: "+target.id:"Макс · "+(current?.name||"Город");
    const routeLabel=route.map(id=>place(id)?.name||id).join(" → ");
    const routeText=!target?"Выберите точку на карте или соседнее помещение.":
      target.id===data.currentId?"Макс уже здесь.":routeLabel||(target.entryOpen===false?"Вход с 22:00 до 06:00.":"Сейчас нет доступного маршрута.");
    byId("city-map-route-text").textContent=mapStepBusy?"Подтверждаем переход…":(mapStepIssue?mapStepIssue+" ":"")+routeText;
    mapStepButton.hidden=!next;
    mapStepButton.disabled=!next||busy||mapStepBusy||observationBusy||data.carOccupied||Boolean(data.cityTime?.pending)||(data.paused&&!propose);
    mapStepButton.textContent=propose?"Предложить переход":"Перейти: "+(place(next)?.name||"");
    const list=byId("city-map-destinations");list.replaceChildren();
    for(const id of current?.links||[]){
      const loc=place(id);if(!loc)continue;
      const button=element("button",loc.name);
      button.setAttribute("aria-pressed",String(id===mapTarget));button.disabled=busy||mapStepBusy;
      button.addEventListener("click",()=>chooseMapTarget(id,true));list.append(button);
    }
  }
  function chooseMapTarget(id,exact=false){
    if(busy||mapStepBusy)return;
    const outsideHome=!data.currentId.startsWith("home");
    const destination=!exact&&outsideHome&&id==="home"&&data.locations.some(l=>l.id==="homehall")?"homehall":id;
    mapTarget=destination;mapStepIssue="";render();
  }
  mapStepButton.addEventListener("click",async()=>{
    if(mapStepButton.hidden||mapStepButton.disabled||!mapWindow.open)return;
    const target=mapTarget,next=routeTo(target)[1];
    if(!next)return;
    if(canProposeSceneTravel(next)){
      selected=next;mapResume=false;mapWindow.close();await move(next);return;
    }
    const from=data.currentId;
    mapStepBusy=true;mapStepIssue="";render();
    try{
      const arrived=await move(next,{showRoom:false});
      if(!arrived&&mapWindow.open)mapStepIssue="Переход не подтверждён.";
      if(arrived&&data.currentId!==from&&mapWindow.open&&data.currentId===target){
        mapResume=false;mapWindow.close();openLocationWindow();
      }
    }finally{mapStepBusy=false;if(data)render();}
  });
  mapWindow.addEventListener("close",()=>{
    if(mapWindow.open)return;
    const resume=mapResume;mapResume=false;mapTarget=null;mapStepIssue="";
    if(resume&&activeTab==="map-tab")openLocationWindow();
  });
  byId("city-location-map").addEventListener("click",()=>openMapWindow(true));
  byId("city-map-close").addEventListener("click",()=>mapWindow.close());
  const visualViewer=byId("city-visual-viewer");
  const largeVisual=byId("city-visual-large");
  byId("city-visual-close").addEventListener("click",()=>visualViewer.close());
  visualViewer.addEventListener("close",()=>{if(!visualViewer.open)largeVisual.removeAttribute("src");});
  visualViewer.addEventListener("click",event=>{if(event.target===visualViewer)visualViewer.close();});
  function clearCityVisual(){
    if(visualViewer.open)visualViewer.close();
    largeVisual.removeAttribute("src");
    visualVersion++;visualFrame=null;
    if(visualTimer!==null){clearTimeout(visualTimer);visualTimer=null;}
    if(visualUrl!==null){URL.revokeObjectURL(visualUrl);visualUrl=null;}
    byId("city-visual-image").replaceChildren();
    byId("city-visual-caption").textContent="Нет актуального подтверждённого кадра.";
  }
  let displayedVenueId = null;
  let failedVenueId = null;
  const venueImage=byId("venue-interior-image");
  const venueFigure=byId("venue-interior");
  venueImage.addEventListener("error",()=>{
    if(!displayedVenueId||venueImage.getAttribute("src")!==venueArt.get(displayedVenueId)?.src)return;
    failedVenueId=displayedVenueId;
    venueFigure.hidden=true;
  });
  function renderVenueInterior(id){
    const art=venueArt.get(id);
    if(!art){
      venueFigure.hidden=true;
      if(displayedVenueId!==null)venueImage.removeAttribute("src");
      displayedVenueId=null;
      return;
    }
    if(displayedVenueId!==id){
      displayedVenueId=id;
      failedVenueId=null;
      venueFigure.className="venue-interior "+id;
      venueImage.alt=art.alt;
      byId("venue-interior-label").textContent=art.label;
      venueImage.setAttribute("src",art.src);
    }
    venueFigure.hidden=failedVenueId===id;
  }
  const venueTravel=byId("venue-travel");
  venueTravel.addEventListener("click",async()=>{
    if(!data||busy||venueTravel.hidden||venueTravel.disabled||!venueArt.has(selected))return;
    const destination=selected===data.currentId?"center":selected;
    venueTravel.disabled=true;
    try{await move(destination);}finally{
      renderVenueVisit(data?.locations.find(l=>l.id===selected),data?.locations.find(l=>l.id===data.currentId));
    }
  });
  function renderVenueVisit(loc,current){
    const visible=venueArt.has(loc?.id),here=visible&&loc.id===data.currentId;
    byId("venue-visit").hidden=!visible;
    byId("venue-people-title").hidden=!here;
    byId("city-bank-open").hidden=!(here&&loc.id==="bank"&&data.commerceAvailable===true);
    if(!visible){venueTravel.hidden=true;return;}
    const closed=loc.entryOpen===false;
    const reachable=current?.links.includes(here?"center":loc.id);
    const propose=!here&&canProposeSceneTravel(loc.id);
    const visitStatus=byId("venue-entry-status");
    const mark=(state,label)=>{
      visitStatus.setAttribute("data-state",state);
      if(visitStatus.textContent!==label)visitStatus.textContent=label;
    };
    if(here)mark("present","Макс здесь");
    else if(closed)mark("closed","Закрыто · вход с 22:00 до 06:00");
    else if(data.carOccupied)mark("preview","Сначала выйдите из машины");
    else if(!reachable)mark("preview","Вход из центра города");
    else mark("preview","Предпросмотр");
    venueTravel.hidden=!reachable||(!here&&closed);
    venueTravel.disabled=busy||observationBusy||data.carOccupied||Boolean(data.cityTime?.pending)||(data.paused&&!propose);
    venueTravel.textContent=here?"Выйти в центр":propose?"Предложить переход":"Войти";
  }
  function visualEligible(){
    return Boolean(observationsOpen&&!locationWindow.open&&!mapWindow.open&&data&&hasCityIdentity()&&!venueArt.has(data.currentId)&&!busy&&!data.paused&&!data.cityTime?.pending&&(!carState||carState.status==="parked")&&activeTab==="map-tab"&&selected===data.currentId&&(!data.locations.find(l=>l.id===data.currentId)?.private||["home","homehall","homeliving","homekitchen","homebedroom","homebathroom","homebalcony","gymchanging","gymshower","gymrestroom","restroom","caferestroom","mallrestroom","officemeeting","officerestroom","clubstallone","clubstalltwo","clubstallthree","parkrestroom","waterrestroom"].includes(data.currentId)));
  }
  function renderCityVisual(){
    const visible=visualEligible();
    byId("city-visual-card").hidden=!visible;
    if(!visible){if(visualFrame||visualUrl)clearCityVisual();return;}
    if(visualFrame&&(visualFrame.locationId!==data.currentId||visualFrame.clockRevision!==(data.cityTime?.revision??null)))clearCityVisual();
  }
  async function refreshCityVisual(){
    clearCityVisual();renderCityVisual();
    if(!visualEligible())return;
    const version=visualVersion,snapshot=data,location=data.currentId,revision=data.cityTime?.revision??null;
    const started=Date.now(),valid=()=>version===visualVersion&&data===snapshot&&visualEligible();
    const headers={...cityAuthHeaders()};
    try{
      const response=await cityFetch("/city-visual",{headers,cache:"no-store"});
      if(!valid())return;
      if(!response.ok){byId("city-visual-caption").textContent="Не удалось загрузить каталог изображений. Нажмите обновить.";return;}
      const frame=await response.json();
      if(!valid())return;
      if(!frame.assetId){byId("city-visual-caption").textContent="Для этой локации пока нет доступной иллюстрации.";return;}
      if(frame.locationId!==location||frame.clockRevision!==revision||!["exact","environment","group"].includes(frame.illustration)||!Number.isFinite(frame.ttlMs)||frame.ttlMs<=0)return;
      const media=await cityFetch("/city-scene-image",{headers:{...headers,"X-City-Asset-Id":frame.assetId},cache:"no-store"});
      if(!valid())return;
      if(!media.ok){byId("city-visual-caption").textContent="Не удалось получить изображение. Нажмите обновить.";return;}
      const blob=await media.blob();
      const remaining=Math.min(frame.illustration==="environment"?120000:15000,frame.ttlMs)-(Date.now()-started);
      if(!valid()||remaining<=0||!["image/png","image/jpeg","image/webp"].includes(blob.type)||blob.size>8*1024*1024||typeof URL.createObjectURL!=="function")return;
      visualUrl=URL.createObjectURL(blob);visualFrame=frame;
      const img=element("img");img.alt=frame.illustration==="group"?"Сгенерированная иллюстрация по сохранённым позициям":frame.illustration==="exact"?"Подтверждённое наблюдение":"Иллюстрация локации";
      img.addEventListener("error",()=>{if(version===visualVersion)clearCityVisual();});
      const open=element("button");
      open.type="button";
      open.setAttribute("aria-label","Открыть кадр на весь экран");
      open.addEventListener("click",()=>{
        if(!valid()||!visualUrl||visualViewer.open)return;
        largeVisual.alt=img.alt;
        largeVisual.src=visualUrl;
        visualViewer.showModal();
      });
      img.src=visualUrl;
      open.append(img);
      byId("city-visual-image").append(open);
      byId("city-visual-caption").textContent=frame.illustration==="group"?"Сгенерированный кадр по последним сохранённым позициям. Действия персонажей не подтверждены.":frame.illustration==="exact"?"Иллюстрация подтверждённого наблюдения":(location==="home"?"Внешний вид дома — архитектурная иллюстрация.":(frame.lightingFallback?"Общий вид места (другое время суток).":"Общий вид места."))+" Присутствие персонажей не подтверждено кадром.";
      visualTimer=setTimeout(()=>{if(version===visualVersion){if(frame.illustration!=="exact"&&visualEligible())void refreshCityVisual();else{clearCityVisual();renderCityVisual();}}},remaining);
    }catch{if(valid())clearCityVisual();}
  }
  byId("city-visual-refresh").addEventListener("click",refreshCityVisual);
  async function selectLocation(id){
    if(busy||observationBusy||!data?.locations.some(l=>l.id===id))return;
    if(mapWindow.open){chooseMapTarget(id);return;}
    const destination=id==="home"&&data.locations.some(l=>l.id==="homehall")?"homehall":id;
    selected=destination;cityFilter="all";selectTab("map-tab",false);render();
    byId("location-panel").scrollIntoView?.({behavior:"smooth",block:"nearest"});
    if(destination!==data.currentId&&!venueArt.has(destination)){
      if(data.locations.find(l=>l.id===data.currentId)?.links.includes(destination))await move(destination);
      else if(!data.paused)openMapWindow(false,destination);
    }
  }
  function cityCharacterFigure(person,frame="head"){
    const id=String(person?.characterId||person?.id||person?.name||"resident");
    const {shape,color}=spriteStyle(id);
    const figure=svg("svg",{viewBox:frame==="full"?"0 0 94 185":"17 1 60 72","aria-hidden":"true","class":"city-character-vector"});
    figure.append(
      svg("path",{d:shape.outline,fill:"#1d192c",stroke:color,"stroke-width":"2.2","stroke-linejoin":"round"}),
      svg("path",{d:shape.detail,fill:"none",stroke:color,"stroke-width":"1.45","stroke-linecap":"round",opacity:.78}),
    );
    return figure;
  }
  function placeCityCharacterArt(wrapper,person,frame="head",look){
    const fallback=cityCharacterFigure(person,frame);
    wrapper.replaceChildren(fallback);
    pictureForCityCharacter(person,frame,img=>{
      if(!Array.from(wrapper.children).includes(fallback))return;
      img.addEventListener("error",()=>wrapper.replaceChildren(fallback));
      wrapper.replaceChildren(img);
    },undefined,false,look);
  }
  function portraitThumbnail(person){
    const wrapper=element("div","","mini-portrait city-silhouette-frame");
    placeCityCharacterArt(wrapper,person);
    return wrapper;
  }
  let profileId=null,profileFigureId=null,characterFilter="all";
  const residentForm=byId("city-resident-form"),residentDialog=byId("city-resident-dialog");
  const residentPlaces=["residential","center","cafecounter","restaurant","mallshops","reception","gymweights"];
  let residentSaving=false;
  byId("city-resident-open").addEventListener("click",()=>{
    if(data?.residentCreationAvailable!==true||busy||residentDialog.open)return;
    const target=byId("city-resident-location");
    target.replaceChildren();
    for(const id of residentPlaces){
      const place=data.locations.find(l=>l.id===id);
      if(place){const option=element("option",place.name);option.value=id;target.append(option);}
    }
    const here=data.currentId;
    target.value=residentPlaces.includes(here)?here:"center";
    byId("city-resident-status").textContent="";
    residentDialog.showModal();
  });
  byId("city-resident-cancel").addEventListener("click",()=>{if(!residentSaving)residentDialog.close();});
  residentDialog.addEventListener("cancel",event=>{if(residentSaving)event.preventDefault();});
  residentForm.addEventListener("submit",async event=>{
    event.preventDefault();
    if(residentSaving||!residentDialog.open||data?.residentCreationAvailable!==true||!hasCityIdentity())return;
    const fld=id=>String(byId("city-resident-"+id).value??"").trim();
    const status=byId("city-resident-status"),button=byId("city-resident-submit");
    const payload={name:fld("name"),age:Number(fld("age")),profession:fld("profession"),
      personality:fld("personality"),appearance:fld("appearance"),locationId:fld("location"),
      startHour:Number(fld("start")),endHour:Number(fld("end"))};
    if(!payload.name||!fld("age")||!fld("start")||!fld("end")||payload.startHour===payload.endHour){
      status.textContent="Проверь имя, возраст и часы. Начало и конец должны отличаться.";return;
    }
    residentSaving=true;button.disabled=true;byId("city-resident-cancel").disabled=true;
    status.textContent="Добавляем жителя…";
    try{
      const response=await cityFetch("/city-character-create",{method:"POST",
        headers:{...cityAuthHeaders(),"Content-Type":"application/json"},body:JSON.stringify(payload),cache:"no-store"});
      const result=await response.json();
      if(!response.ok||result.ok!==true||typeof result.characterId!=="string"){
        status.textContent=({duplicate_name:"Житель с таким именем уже есть.",roster_full:"В городе уже 100 жителей.",
          invalid_resident:"Проверь имя, возраст и расписание.",busy:"Сначала закончи текущую сцену или звонок."})[result.error]
          ||"Не удалось подтвердить добавление. Проверь список жителей перед повтором.";
        return;
      }
      residentDialog.close();residentForm.reset();characterFilter="all";
      profileId=null;relationshipMapOpen=false;
      await load();
      showCharacterProfile(result.characterId);
    }catch{status.textContent="Связь прервалась. Проверь список жителей перед повтором.";}
    finally{residentSaving=false;button.disabled=false;byId("city-resident-cancel").disabled=false;}
  });
  const characterFilters=[["char-all","all"],["char-near","near"],["char-city","city"],["char-unknown","unknown"]];
  for(const [key,value] of characterFilters)byId(key).addEventListener("click",()=>{
    if(!data)return;
    characterFilter=value;
    renderCatalog(data.locations.find(x=>x.id===data.currentId));
  });
  function showCharacterProfile(id){
    if(!data?.characters?.some(person=>person.characterId===id))return;
    relationshipMapOpen=false;
    profileId=id;selectTab("characters-tab");renderCharacterProfile();
    byId("character-detail").scrollIntoView?.({behavior:"smooth",block:"start"});
  }
  let relationshipMapOpen=false,relationshipFocus=null;
  function renderRelationshipMap(){
    const people=data?.characters||[],edges=data?.relationshipEdges||[];
    const panel=byId("relationship-map");
    panel.hidden=!relationshipMapOpen;
    if(!relationshipMapOpen)return;
    const nodes=byId("relationship-nodes"),graph=byId("relationship-graph"),details=byId("relationship-details");
    nodes.replaceChildren();graph.replaceChildren();details.replaceChildren();
    if(!people.some(p=>p.characterId===relationshipFocus))relationshipFocus=people[0]?.characterId||null;
    for(const person of people){
      const button=element("button",person.name);
      button.setAttribute("aria-pressed",String(person.characterId===relationshipFocus));
      button.addEventListener("click",()=>{relationshipFocus=person.characterId;renderRelationshipMap();});
      nodes.append(button);
    }
    const focus=people.find(p=>p.characterId===relationshipFocus);
    if(!focus)return;
    if(!data.relationshipMapReady){details.append(element("p","Данные отношений недоступны. Обнови город.","muted"));return;}
    const related=people.filter(p=>p.characterId!==relationshipFocus&&edges.some(e=>e.fromId===relationshipFocus&&e.toId===p.characterId||e.toId===relationshipFocus&&e.fromId===p.characterId));
    const visible=related.slice(0,10),center={x:160,y:140};
    const drawNode=(x,y,name,main=false)=>{
      graph.append(svg("circle",{cx:x,cy:y,r:main?26:19,fill:main?"#7645a8":"#392b4e",stroke:"#ba9be4","stroke-width":1.5}));
      const letter=svg("text",{x,y:y+4,"text-anchor":"middle",fill:"#fff","font-size":13});letter.textContent=String(name).slice(0,1);graph.append(letter);
      const label=svg("text",{x,y:y+34,"text-anchor":"middle",fill:"#e5d6ef","font-size":10});label.textContent=String(name).slice(0,14);graph.append(label);
    };
    for(let i=0;i<visible.length;i++){
      const person=visible[i],angle=-Math.PI/2+i*2*Math.PI/visible.length,x=160+112*Math.cos(angle),y=140+91*Math.sin(angle);
      const incoming=edges.find(e=>e.fromId===person.characterId&&e.toId===relationshipFocus);
      const outgoing=edges.find(e=>e.fromId===relationshipFocus&&e.toId===person.characterId);
      graph.append(svg("line",{x1:center.x,y1:center.y,x2:x,y2:y,stroke:outgoing?"#ba94f1":"#697995","stroke-width":2,"stroke-dasharray":outgoing?"0":"5 4"}));
      // Arrowheads are positioned outside the circles; the two directions
      // remain distinct in the detailed rows below.
      for(const [edge,tx,ty,fx,fy,offset] of [[outgoing,x,y,160,140,21],[incoming,160,140,x,y,28]]){
        if(!edge)continue;
        const a=Math.atan2(ty-fy,tx-fx),px=tx-offset*Math.cos(a),py=ty-offset*Math.sin(a);
        graph.append(svg("path",{d:"M "+px+" "+py+" L "+(px-8*Math.cos(a-.45))+" "+(py-8*Math.sin(a-.45))+" L "+(px-8*Math.cos(a+.45))+" "+(py-8*Math.sin(a+.45))+" Z",fill:"#d8c6f5"}));
      }
      drawNode(x,y,person.name);
    }
    drawNode(center.x,center.y,focus.name,true);
    if(!related.length)details.append(element("p","Сохранённых связей с другими персонажами пока нет.","muted"));
    if(focus.name.trim().toLocaleLowerCase("ru-RU")==="софия")details.append(element("p",focus.profile?.familyStatus==="separated"?"София и Макс расстались.":"София и Макс — супруги.","entry"));
    if(related.length>visible.length)details.append(element("p","На схеме первые 10 связей. Ниже — все сохранённые направления.","muted"));
    for(const person of related){
      for(const edge of edges.filter(e=>e.fromId===focus.characterId&&e.toId===person.characterId||e.toId===focus.characterId&&e.fromId===person.characterId)){
        const row=element("div","","entry"),from=people.find(p=>p.characterId===edge.fromId),to=people.find(p=>p.characterId===edge.toId);
        row.append(element("strong",from.name+" → "+to.name));
        for(const [key,label] of [["trust","Доверие"],["affection","Симпатия"],["tension","Напряжение"]]){
          const value=edge[key],valid=typeof value==="number"&&value>=0&&value<=100;
          const line=element("div","","metric-caption");line.append(element("span",label),element("span",valid?String(value)+" / 100":"Нет данных"));row.append(line);
          if(valid){const track=element("div","","metric-track"),fill=element("div","","metric-fill");fill.setAttribute("style","width:"+value+"%");track.append(fill);row.append(track);}
        }
        details.append(row);
      }
    }
  }
  byId("open-rel-map").addEventListener("click",()=>{relationshipMapOpen=true;profileId=null;renderCharacterProfile();});
  byId("close-rel-map").addEventListener("click",()=>{relationshipMapOpen=false;renderCharacterProfile();});
  let desireSaving=false;
  async function saveDesire(person,mode,value){
    if(desireSaving||busy||data.paused||!hasCityIdentity())return;
    const current=person.profile?.desire||{value:null,manual:false};
    desireSaving=true;renderCharacterProfile();byId("desire-status").textContent="Сохранение…";
    try{
      const response=await cityFetch("/city-desire",{method:"POST",headers:{...cityAuthHeaders(),"Content-Type":"application/json"},body:JSON.stringify({id:person.characterId,mode,value,expectedValue:current.value,expectedManual:current.manual}),cache:"no-store"});
      if(!response.ok)throw new Error(String(response.status));
      const result=await response.json();if(!result.ok)throw new Error("invalid response");
      person.profile={...person.profile,desire:result.desire};
      byId("desire-status").textContent="Сохранено.";
    }catch(error){byId("desire-status").textContent="Не удалось подтвердить сохранение. Обнови город перед повторной попыткой.";}
    finally{desireSaving=false;renderCharacterProfile();}
  }
  function renderDesire(person){
    const panel=byId("profile-desire");panel.replaceChildren();
    const d=person.profile?.desire||{value:null,manual:false},valid=Number.isInteger(d.value)&&d.value>=0&&d.value<=100;
    const caption=element("div","","metric-caption");caption.append(element("span","Похоть"),element("span",valid?String(d.value)+" / 100":"Нет данных"));panel.append(caption,element("small",d.manual?"Ручной режим":"Автоматический режим","muted"));
    if(person.profile?.clubEffect===true)panel.append(element("small","Временный клубный эффект: 100 / 100. Базовое значение ниже не изменено.","muted"));
    if(Number.isInteger(person.profile?.intoxication))panel.append(element("small","Опьянение (игровое): "+person.profile.intoxication+" / 100 · сброс после сна","muted"));
    if(valid){const track=element("div","","metric-track"),fill=element("div","","metric-fill");fill.setAttribute("style","width:"+d.value+"%");track.append(fill);panel.append(track);}
    const select=element("select");select.setAttribute("aria-label","Похоть");
    for(let n=0;n<=100;n++){const option=element("option",String(n));option.value=String(n);select.append(option);}
    select.value=String(valid?d.value:50);
    const save=element("button","Сохранить"),auto=element("button","Авто","secondary"),controls=element("div","","profile-detail-actions");
    select.disabled=save.disabled=desireSaving||busy||data.paused;auto.disabled=save.disabled||!d.manual;
    save.addEventListener("click",()=>saveDesire(person,"manual",Number(select.value)));
    auto.addEventListener("click",()=>saveDesire(person,"automatic",null));
    controls.append(select,save,auto);panel.append(controls,element("small","Текущее желание, не согласие на близость.","muted"));
  }
  const invitationStatus={pending:"Ждёт ответа",accepted:"Запланирована",declined:"Отклонено",cancelled:"Отменена",met:"Состоялась",expired:"Время прошло"};
  let invitationBusy=false;
  async function sendPlayerInvitation(action,statusNode){
    if(invitationBusy||busy||!hasCityIdentity())return;
    invitationBusy=true;
    statusNode.textContent="Сохраняем…";
    if(data){renderPlayerInvitations();renderCharacterProfile();}
    let storyId=null;
    try{
      const response=await cityFetch("/city-player-invitation",{method:"POST",headers:{...cityAuthHeaders(),"Content-Type":"application/json"},
        body:JSON.stringify(action),cache:"no-store"});
      if(!response.ok&&response.status!==409)throw new Error(String(response.status));
      const result=await response.json();
      statusNode.textContent=result.message||"Не удалось подтвердить приглашение.";
      storyId=result.ok?result.storyId:null;
      await load();
      if(storyId){await selectTab("stories-tab");await openStoryTranscript(storyId);}
    }catch{statusNode.textContent="Не удалось проверить результат. Обнови город перед повторной попыткой.";}
    finally{invitationBusy=false;if(data)render();}
  }
  function renderPlayerInvitations(){
    const list=byId("player-invitations-list"),status=byId("player-invitations-status");
    const rows=data?.playerInvitations?.filter(row=>["accepted","met"].includes(row.status));
    const show=Array.isArray(rows)&&(cityFilter==="meetings"||(cityFilter==="all"&&rows.some(r=>r.status==="pending"||r.status==="accepted")));
    byId("player-invitations-panel").hidden=!show;
    list.replaceChildren();
    if(!show)return;
    const blocked=busy||invitationBusy||data.paused||data.cityTime?.pending;
    const fmt=n=>new Date(n).toISOString().slice(5,16).replace("T"," · ");
    if(!rows.length)list.append(element("p","Запланированных встреч пока нет. Договориться можно в переписке.","muted"));
    for(const row of rows.slice(0,12)){
      const card=element("div","","entry");
      card.append(element("strong",row.direction==="to_max"?row.name+" приглашает Макса":"Макс → "+row.name),element("p",row.locationName+" · "+invitationStatus[row.status]));
      if(["pending","accepted","met","expired"].includes(row.status))card.append(element("p",fmt(row.startsAt)+" – "+fmt(row.endsAt)+" · время города","muted"));
      const actions=element("div","","actions");
      const addAction=(label,action)=>{
        const button=element("button",label,action==="accept"||action==="join"?"":"secondary");button.disabled=Boolean(blocked);
        button.addEventListener("click",()=>sendPlayerInvitation({action,id:row.id},status));actions.append(button);
      };
      if(row.status==="accepted"){
        const current=data.currentId===row.locationId;
        if(!current){
          const button=element("button","Показать место","secondary");button.disabled=Boolean(busy||invitationBusy);
          button.addEventListener("click",()=>selectLocation(row.locationId));actions.append(button);
        }else if(!row.due)card.append(element("p","Время встречи ещё не наступило.","muted"));
        else if(data.visitors.some(v=>v.characterId===row.characterId&&v.present===true)){
          addAction("Начать встречу","join");
        }else card.append(element("p","Ожидаем подтверждения прибытия.","muted"));
      }
      card.append(actions);list.append(card);
    }
  }
  function renderProfileInvitation(person){
    const panel=byId("profile-invite");
    panel.hidden=false;
    const button=element("button",data?.phoneCallsOnly?"Позвонить":"Написать","secondary");
    button.addEventListener("click",()=>data?.phoneCallsOnly?void callCityContact(person.characterId):showCityText(person.characterId));
    panel.replaceChildren(button);
  }
  function renderCharacterProfile(){
    const person=(data?.characters||[]).find(p=>p.characterId===profileId);
    if(!person){profileId=null;profileFigureId=null;}
    byId("character-list").hidden=Boolean(person)||relationshipMapOpen;
    byId("character-detail").hidden=!person||relationshipMapOpen;
    renderRelationshipMap();
    if(!person||relationshipMapOpen)return;
    const loc=data.locations.find(l=>l.id===(person.sharedHomePresence?"home":person.locationId));
    const figure=byId("profile-photo");
    if(profileFigureId!==person.characterId){
      profileFigureId=person.characterId;figure.className="profile-detail-art city-silhouette-frame";
      const options=friendWardrobe[person.characterId],select=byId("profile-look");
      byId("profile-wardrobe").hidden=!options;
      select.replaceChildren();
      for(const [key,title] of Object.entries(options||{})){
        const option=element("option",title);option.value=key;select.append(option);
      }
      const portrait=person.characterId===sofiaId && /^\\/city-civic-art\\/sofia-studio-[a-f0-9]{20}\\.webp$/u.test(person.portraitUrl||"")?person.portraitUrl:null;
      if(portrait){
        figure.className="profile-detail-art";
        const photo=element("img");photo.alt="Студийный портрет Софии";
        photo.addEventListener("error",()=>{
          if(profileFigureId!==person.characterId||!figure.contains(photo))return;
          figure.className="profile-detail-art city-silhouette-frame";
          placeCityCharacterArt(figure,person,"full");
        },{once:true});
        figure.replaceChildren(photo);photo.src=portrait;
      }else{
        placeCityCharacterArt(figure,person,"full",person.characterId===phonePins[1]?${JSON.stringify(kiraProfileLook)}:options?select.value:undefined);
      }
    }
    byId("profile-name").textContent=person.name;
    byId("profile-quick-gift").hidden=!data?.commerceAvailable;
    const profile=person.profile||{};
    renderDesire(person);
    renderProfileInvitation(person);
    byId("profile-age").textContent=profile.age==null?"Не указан":String(profile.age);
    byId("profile-profession").textContent=profile.profession||"Не указана";
    const separated=profile.familyStatus==="separated",address=separated?{...person.cityAddresses,home:null}:person.cityAddresses;
    byId("profile-home-address").textContent=separated?"Съехала из общего дома":address?.home?.label||"Не назначено";
    byId("profile-home-id").textContent=address?.home?.unitId?"ID жилья: "+address.home.unitId+" · здание: "+address.home.buildingId:"";
    byId("profile-home-rooms").hidden=!address?.home?.roomIds?.length;
    byId("profile-home-room-ids").textContent=address?.home?.roomIds?.join(", ")||"";
    byId("profile-work-address").textContent=address?.work?.label||"Не назначено";
    byId("profile-work-id").textContent=address?.work?.id?"ID: "+address.work.id+" · помещение: "+address.work.roomId+" · локация: "+address.work.locationId:"";
    byId("profile-personality").textContent=profile.personality||"Не указан";
    byId("profile-mood").textContent=profile.mood||"Нет свежих данных";
    const metrics=byId("profile-metrics");metrics.replaceChildren();
    if(separated)metrics.append(element("p","София больше не жена Макса.","entry"));
    for(const [key,label] of [["trust","Доверие"],["affection","Симпатия"],["tension","Напряжение"]]){
      const value=profile[key],valid=typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=100;
      const row=element("div","","profile-fact"),caption=element("div","","metric-caption");
      caption.append(element("span",label),element("span",valid?String(value)+" / 100":"Нет данных"));row.append(caption);
      if(valid){
        const track=element("div","","metric-track"),fill=element("div","","metric-fill");
        fill.setAttribute("style","width:"+value+"%");track.append(fill);row.append(track);
      }
      metrics.append(row);
    }
    byId("profile-location").textContent=person.away?vacationAway(person.vacationDueCityAt):loc?.name||"Местоположение неизвестно";
    byId("profile-activity").textContent=person.sharedHomePresence?homePresenceLabel(person):person.activity||"Нет данных о занятии";
    const observed=person.observedLocation,observedPlace=data.locations.find(l=>l.id===observed?.locationId);
    byId("profile-observed-location").textContent=observedPlace?observedPlace.name+" · "+String(observed.observedAt).slice(11,16)+" UTC":"Нет свежих публичных данных";
    byId("profile-observed-map").hidden=!observedPlace;
    byId("profile-observed-map").disabled=busy||!observedPlace;
    const movement=person.observedMovement,from=data.locations.find(l=>l.id===movement?.fromId),to=data.locations.find(l=>l.id===movement?.toId);
    byId("profile-movement").hidden=!(from&&to);
    byId("profile-movement-title").textContent=from&&to?from.name+" → "+to.name:"";
    byId("profile-movement-route").textContent=from&&to?"Отмечено между "+String(movement.fromAt).slice(11,16)+" и "+String(movement.toAt).slice(11,16)+" UTC. Возможный маршрут: "+(movement.possibleRoute||[]).map(id=>data.locations.find(l=>l.id===id)?.name).filter(Boolean).join(" → ")+". Промежуточные посещения не подтверждены.":"";
    const visitor=(data.visitors||[]).some(v=>v.characterId===person.characterId);
    const nearby=Boolean(loc&&loc.id===data.currentId);
    byId("profile-availability").textContent=data.paused?"Встречи приостановлены":nearby&&visitor?"Можно подойти":nearby?"Встреча не подтверждена":loc?"Сначала перейди в локацию":"Нет данных о доступности";
    byId("profile-note").textContent="Расписание — прогноз. Последнее публичное место берётся из фоновой симуляции и не подтверждает текущую доступность встречи.";
    byId("profile-show-place").disabled=busy||!loc;
    byId("profile-show-place").textContent=nearby&&visitor&&!data.paused?"Перейти к встрече":"Посмотреть локацию";
  }
  byId("profile-look").addEventListener("change",()=>{
    const person=data?.characters?.find(entry=>entry.characterId===profileId);
    const look=byId("profile-look").value;
    if(person&&Object.hasOwn(friendWardrobe[profileId]||{},look))placeCityCharacterArt(byId("profile-photo"),person,"full",look);
  });
  byId("profile-back").addEventListener("click",()=>{profileId=null;profileFigureId=null;renderCharacterProfile();});
  byId("profile-show-place").addEventListener("click",()=>{
    const person=(data?.characters||[]).find(p=>p.characterId===profileId);
    const locationId=person?.sharedHomePresence?"home":person?.locationId;
    if(locationId&&!busy)selectLocation(locationId);
  });
  byId("profile-open-phone").addEventListener("click",()=>{phoneFocusId=profileId||"";selectPhoneSection("calls");selectTab("phone-tab");});
  byId("profile-observed-map").addEventListener("click",()=>{
    const person=(data?.characters||[]).find(p=>p.characterId===profileId);
    if(person?.observedLocation?.locationId&&!busy)selectLocation(person.observedLocation.locationId);
  });
  function homePresenceLabel(person){
    return person.sharedHomePresence==="confirmed"?"Дома по последней отметке":"Дома по расписанию до 10:00";
  }
  const heroArt=byId("city-hero-image");
  let shownHeroArt=null;
  heroArt.addEventListener("error",()=>{heroArt.hidden=true;});
  function renderAtlasHero(current){
    const hero=byId("hero-position");
    hero.textContent=current?.name||"Местоположение уточняется";
    const context=byId("city-hero-context");
    const count=current?.links.length??0;
    context.textContent=data.paused?"Город на паузе · карту можно открыть":
      data.cityTime?.pending?"Подтверждаем игровое время…":
      current?"Доступных переходов рядом: "+count:"";
    byId("show-map").disabled=!current;
    const art=venueArt.get(current?.id)?.src??null;
    if(art!==shownHeroArt){
      shownHeroArt=art;
      heroArt.hidden=!art;
      if(art)heroArt.setAttribute("src",art);else heroArt.removeAttribute("src");
    }
  }
  function renderCatalog(current){
    const people=(data.characters||[]).map(person=>person.sharedHomePresence
      ? {...person,locationId:"home",parentLocationId:null,activity:homePresenceLabel(person)}
      : person),locs=data.locations;
    renderAtlasHero(current);
    byId("city-resident-open").hidden=data.residentCreationAvailable!==true;
    const placePanel=byId("place-cards");placePanel.replaceChildren();
    byId("places-title").textContent=cityFilter==="places"?"Все локации":"Ближайшие локации";
    const around=current?.id==="homehall"?locs.find(l=>l.id==="home")?.links||[]:current?.links||[];
    const ids=cityFilter==="places"?locs.filter(l=>!l.parent&&!l.id.startsWith("club")).map(l=>l.id):[...new Set([data.currentId,...around])];
    byId("city-places-count").textContent=ids.length?String(ids.length).padStart(2,"0"):"";
    for(const id of ids){
      const loc=locs.find(l=>l.id===id);if(!loc)continue;
      const button=element("button","","place"+(id===selected?" active":""));button.disabled=busy;
      const art=element("div","","art "+id);
      if(!["gym","restaurant","waterfront"].includes(id)){
        const icon=svg("svg",{viewBox:"-20 -20 40 40","aria-hidden":"true"});icon.append(svg("path",{d:symbols[id]||symbols.center}));art.append(icon);
      }
      const body=element("div","","card-body");body.append(element("strong",loc.name),element("small",id===data.currentId?"Вы здесь":loc.entryOpen===false?"Закрыто до 22:00":venueArt.has(id)?"Посмотреть интерьер":data.paused&&!canProposeSceneTravel(id)?"Карта на паузе":"Нажмите, чтобы открыть"));
      const occupants=loc.private?[]:people.filter(p=>p.locationId===id||p.parentLocationId===id);
      body.append(element("small",loc.private?"Приватная зона":occupants.length?"Позиции: "+occupants.map(p=>p.name+(p.presenceSource==="observed"?" (отметка)":" (прогноз)")).join(", "):"Нет доступных позиций"));
      const observed=people.filter(p=>p.observedLocation?.locationId===id);
      if(observed.length)body.append(element("small","Недавно в симуляции: "+observed.map(p=>p.name).join(", ")));
      button.append(art,body);button.addEventListener("click",()=>selectLocation(id));placePanel.append(button);
    }
    function profiles(target,roster){
      const panel=byId(target);panel.replaceChildren();
      for(const person of roster){
        const button=element("button","","profile");button.disabled=busy;
        const photo=element("div","","portrait city-silhouette-frame");
        placeCityCharacterArt(photo,person);
        const body=element("div","","card-body");body.append(element("strong",person.name),element("small",person.away?vacationAway(person.vacationDueCityAt):locs.find(l=>l.id===person.locationId)?.name||"Локация неизвестна"),element("small",person.activity||""));
        const nearby=person.locationId===data.currentId;
        const visitor=(data.visitors||[]).some(v=>v.characterId===person.characterId);
        if(nearby&&!person.sharedHomePresence)body.append(element("div",!data.paused&&visitor?"Можно подойти":"По расписанию рядом","character-presence"));
        else if(!person.sharedHomePresence&&person.locationId&&current?.links.includes(person.locationId))body.append(element("div","В соседней локации","character-presence"));
        if(person.profile?.profession)body.append(element("small",person.profile.profession));
        button.append(photo,body);button.addEventListener("click",()=>showCharacterProfile(person.characterId));panel.append(button);
      }
      if(!roster.length)panel.append(element("p",target==="character-cards"?"По этому фильтру нет персонажей. Выбери другой раздел.":"Сейчас нет персонажей рядом по расписанию.","profile-empty"));
    }
    profiles("nearby-cards",people.filter(p=>p.locationId&&[data.currentId,...(current?.links||[])].includes(p.locationId)));
    const nearIds=new Set([data.currentId,...(current?.links||[])]);
    const filtered=people.filter(p=>characterFilter==="all"||
      (characterFilter==="near"&&p.locationId&&nearIds.has(p.locationId))||
      (characterFilter==="city"&&Boolean(p.locationId))||
      (characterFilter==="unknown"&&!p.locationId));
    for(const [key,value] of characterFilters)byId(key).setAttribute("aria-pressed",String(characterFilter===value));
    byId("character-summary").textContent="Персонажей: "+filtered.length+" из "+people.length;
    profiles("character-cards",filtered);
    renderCharacterProfile();
    for(const [key,value] of [["all-filter","all"],["places-filter","places"],["people-filter","people"],["meetings-filter","meetings"]])byId(key).setAttribute("aria-selected",String(cityFilter===value));
    byId("places-section").hidden=cityFilter==="people"||cityFilter==="meetings";
    byId("people-section").hidden=cityFilter==="places"||cityFilter==="meetings";
    byId("location-panel").hidden=cityFilter==="people";
  }
  let clockRefreshTimer = null;
  let clockNeedsRefresh = false;
  function watchClock(active) {
    if (active && clockRefreshTimer === null && typeof window.setInterval === "function") {
      clockRefreshTimer = window.setInterval(() => {
        if (!document.hidden) void load();
      }, 15000);
    } else if (!active && clockRefreshTimer !== null) {
      window.clearInterval(clockRefreshTimer);
      clockRefreshTimer = null;
    }
  }

  // Operator UI never invokes a game action or the ordinary city refresh.
  const operatorDialog=byId("operator-dialog");
  const operatorTabs={residents:"Жители",personal:"Состояние",history:"История жителя",decisions:"Решения",movement:"Маршруты",timeline:"События",errors:"Ошибки",modules:"Модули",providers:"ИИ",queue:"Очередь",invitations:"Приглашения"};
  const operatorLabels={fallback:"Резервный ответ",failed:"Цепочка исчерпана",cooldown:"Пауза провайдера",authentication:"Ошибка авторизации",request_too_large:"Слишком большой запрос",invalid_request:"Некорректный запрос",upstream_error:"Ошибка провайдера",network:"Сбой сети",provider_error:"Ошибка запроса",content_filtered:"Отклонено провайдером",configured:"Включено в настройках",clock_pending:"Обрабатывается изменение времени",world_busy:"Мир занят активным взаимодействием",presence_unconfirmed:"Присутствие не подтверждено",journey_unconfirmed:"Маршрут требует подтверждения",public_position_confirmed:"Публичная позиция подтверждена",position_unknown:"Нет актуальной отметки позиции",observed:"Подтверждено",in_transit:"В пути",unknown:"Нет данных",snapshot_available:"Есть снимок",paused:"Приостановлен",disabled:"Отключён",stale:"Устарело",success:"Успешное выполнение",degraded:"Деградация",error:"Ошибка",planned:"План",no_action:"Без действия",blocked:"Заблокировано",pending:"Ожидает",executed:"Выполнено",cancelled:"Отменено",ready:"Готовый план",at_destination:"Уже в нужной локации",idle:"Нет текущего действия",occupied:"Занят",on_call:"Звонок",unknown_position:"Позиция не подтверждена",profile_unconfirmed:"Профиль не подтверждён",nonpublic_routine:"Публичный план недоступен",route_unavailable:"Маршрут недоступен",goal_expires_before_arrival:"Цель истекает до прибытия",journey_blocked:"Маршрут заблокирован",unavailable:"Недоступно",depart:"Отправление",arrive:"Прибытие",cancel_journey:"Отмена маршрута",context_changed:"Контекст изменился",rate_limited:"Лимит запросов",provider_unavailable:"Провайдер недоступен",timeout:"Тайм-аут",unexpected_error:"Ошибка генерации"};
  const opLabel=k=>Object.hasOwn(operatorLabels,k)?operatorLabels[k]:k||"Не зарегистрировано";
  const opTime=v=>{if(v==null)return "—";const d=new Date(v);return Number.isFinite(d.getTime())?d.toLocaleString("ru-RU",{timeZone:"UTC",hour12:false}):"—"};
  const opPlace=id=>data?.locations?.find(l=>l.id===id&&!l.private)?.name||labels[id]||id||"—";
  let operatorData=null,operatorTab="residents",operatorLimit=12,operatorVersion=0,operatorResidentId=null;
  function operatorRows(){
    const s=operatorData;if(!s)return [];
    const t=s.telemetry||{},names=new Map(s.residents.map(r=>[r.actorId,r.name])),who=id=>names.get(id)||"Житель";
    const line=(title,status,details,time)=>({title,status,details,time:time||0});
    const movement=s.movement.items.map(e=>line(who(e.actorId)+" · "+opLabel(e.type),"Подтверждённое событие",[e.fromId?"Маршрут: "+opPlace(e.fromId)+" → "+opPlace(e.toId):e.locationId?"Место: "+opPlace(e.locationId):"Причина: "+opLabel(e.reason), "ID: "+(e.tripId||"связь не зарегистрирована"),...(e.needKind?["Причина выбора маршрута: "+(e.needKind==="rest"?"Потребность в отдыхе":"Потребность в досуге")]:[]),"Город: "+opTime(e.cityMs),"Сервер: "+opTime(e.recordedAt)],Date.parse(e.recordedAt)));
    const recorded=(t.decisions||[]).map(e=>line(who(e.actorId)+" · "+opLabel(e.code),opLabel(e.outcome),["Источник: "+e.module,"Код: "+e.code,"Город: "+opTime(e.cityMs),"Сервер: "+opTime(e.realMs)],e.realMs));
    if(operatorTab==="residents")return s.residents.map(r=>line(r.name,r.positionSource==="author_initialization"?"Стартовая позиция":opLabel(r.status),[r.trip?"Маршрут: "+opPlace(r.trip.fromId)+" → "+opPlace(r.trip.toId):"Позиция: "+opPlace(r.locationId),"Снимок: "+opTime(r.observedAt),"Причина статуса: "+opLabel(r.availabilityReason),...(r.lastKnownPublicPosition&&!r.locationId?["Последняя известная публичная точка: "+opPlace(r.lastKnownPublicPosition.locationId),"Время отметки: "+opTime(r.lastKnownPublicPosition.observedAt)]:[]),"ID: "+r.actorId]));
    if(operatorTab==="personal")return s.residents.map(r=>{
      const p=r.personalState||{},n=p.needs,g=p.goal;
      return line(r.name,opLabel(p.status),[
        ...(n?["Энергия: "+n.energy+"/100","Потребность в отдыхе: "+n.rest+"/100","Потребность в досуге: "+n.recreation+"/100","Потребность в общении: "+n.social+"/100","Сохранено (город): "+opTime(n.cityMs)]:["Потребности ещё не зарегистрированы"]),
        ...(g?["Личная цель: "+(g.label||"Сохранена; свободный текст не выводится"),"Источник цели: "+(g.source==="dialogue"?"Разговор":g.source==="background"?"Фоновая симуляция":"Не зарегистрирован"),"Изменена (сервер): "+opTime(g.changedAt)]:["Цель не зарегистрирована"]),
        ...((p.habits||[]).length?p.habits.map(h=>"Досуг: "+opPlace(h.locationId)+" · "+h.days+" дн. из последних 30"):["Повторные посещения пока не зарегистрированы"])
      ]);
    });
    if(operatorTab==="history"){
      const resident=s.residents.find(r=>r.actorId===operatorResidentId);
      if(!resident)return [];
      const h=resident.history||{},rows=[];
      for(const e of h.server||[]){
        const stamp=["Сервер UTC: "+opTime(e.recordedAt)];
        if(e.kind==="movement")rows.push(line(opLabel(e.type),"История перемещений",[...stamp,"Город: "+opTime(e.cityMs),e.fromId?"Маршрут: "+opPlace(e.fromId)+" → "+opPlace(e.toId):e.locationId?"Место: "+opPlace(e.locationId):"Причина отмены: "+opLabel(e.reason),...(e.needKind?["Причина маршрута: "+(e.needKind==="rest"?"Отдых":"Досуг")]:[])],Date.parse(e.recordedAt)));
        else if(e.kind==="presence")rows.push(line("Совместное присутствие","Разговор не подтверждён",[...stamp,"Город: "+opTime(e.cityMs),"Место: "+opPlace(e.locationId),"Участники: "+e.participantIds.map(who).join(", ")],Date.parse(e.recordedAt)));
        else if(e.kind==="goal")rows.push(line("Последнее изменение цели","Сохранённая отметка",[...stamp,"Цель: "+(e.label||"Сохранена; свободный текст скрыт"),"Источник: "+(e.source==="dialogue"?"Разговор":e.source==="background"?"Фоновая симуляция":"Не зарегистрирован")],Date.parse(e.recordedAt)));
      }
      for(const e of h.city||[])rows.push(line(e.kind==="invitation_created"?"Создание приглашения":"Решение по приглашению","Игровая хронология",["Город: "+opTime(e.cityAt),who(e.hostId)+" → "+who(e.guestId),"Место: "+opPlace(e.locationId),...(e.decision?["Решение: "+(({accepted:"Принято, не факт встречи",declined:"Отклонено",expired:"Истекло"})[e.decision]||"Неизвестно")]:[])],Date.parse(e.cityAt)));
      return rows;
    }
    if(operatorTab==="decisions")return [...s.planning.items.map(p=>line(who(p.actorId)+" · "+opLabel(p.status),"Текущий план, не исполнение",[p.destinationId?"Цель: "+opPlace(p.destinationId):"Код: "+p.status,"Источник: resident_planner","Город: "+opTime(p.cityMs)])),...recorded];
    if(operatorTab==="movement")return movement;
    if(operatorTab==="invitations")return (s.invitations?.items||[]).map(r=>line(who(r.hostId)+" → "+who(r.guestId),r.expiredByTime?"Срок истёк, решение не записано":({pending:"Ожидает ответа",accepted:"Принято, не факт встречи",declined:"Отклонено",expired:"Истекло"})[r.decision]||"Неизвестно",["Место: "+opPlace(r.locationId),"Занятие: "+(({coffee:"Кофе",walk:"Прогулка",meal:"Обед или ужин",shopping:"Покупки"})[r.activity]||"—"),"Начало (город): "+opTime(r.startsAt),"Конец (город): "+opTime(r.endsAt),"Создано: "+opTime(r.createdAt),"Решение: "+opTime(r.resolvedAt)],Date.parse(r.resolvedAt||r.createdAt)));
    const presence=(s.presence?.items||[]).map(e=>line(e.participantIds.map(who).join(", "),"Совместное присутствие",["Место: "+opPlace(e.locationId),"Город: "+opTime(e.cityMs),"Сервер: "+opTime(e.recordedAt),"Разговор или встреча не подтверждены"],Date.parse(e.recordedAt)));
    if(operatorTab==="timeline")return [...movement,...presence,...recorded.filter((_,i)=>t.decisions[i].module!=="movement_executor")].sort((a,b)=>b.time-a.time);
    if(operatorTab==="errors")return (t.errors||[]).map(e=>line(e.module+" · "+opLabel(e.code),"Зарегистрированная ошибка",["Код: "+e.code,"Сервер: "+opTime(e.realMs),"Попытка: "+e.attempt],e.realMs));
    if(operatorTab==="providers"){
      const p=s.providerDiagnostics;
      if(!p||p.status==="unavailable")return [];
      const names={groq:"Groq",ai_horde:"AI Horde",sensenova:"SenseNova",yandex:"Yandex",zai:"Z.AI",cloudflare:"Cloudflare",gigachat:"GigaChat"};
      const name=id=>names[id]||"ИИ";
      return [...(p.providers||[]).map(x=>line(name(x.provider),"Наблюдения за час",[ "Успешные ответы: "+x.successes,"Ошибки: "+x.failures+" · паузы: "+x.cooldowns,"Лимиты: "+x.rateLimits+" · тайм-ауты: "+x.timeouts,"Последний успех: "+opTime(x.lastSuccessAt),"Последний отказ: "+opLabel(x.lastFailureCategory)+" · "+opTime(x.lastFailureAt)])),
       ...(p.items||[]).map(x=>line(x.winner?name(x.winner):"Цепочка ИИ",opLabel(x.outcome),["Время: "+opTime(x.at),"Длительность: "+x.durationMs+" мс",...x.failures.map(f=>name(f.provider)+": "+opLabel(f.category)+(f.httpStatus?" · HTTP "+f.httpStatus:"")+(f.retryAfterMs!==null?" · пауза "+Math.ceil(f.retryAfterMs/1000)+" с":""))],x.at))];
    }
    if(operatorTab==="queue"){
      const q=s.turnDiagnostics;if(!q||q.status!=="observed")return [];
      return [line("Очередь текущего процесса","Диагностика",["Ожидают: "+q.waiting,"Обрабатываются: "+q.processing,"Дольше минуты: "+q.slow,...(q.capacityReached?["Достигнут предел наблюдений"]:[])]),
       ...q.items.map(x=>line(x.channel==="telegram"?"Telegram":"Mini App",x.phase==="waiting"?"Ожидание блокировки":"Обработка",["Всего: "+Math.floor(x.elapsedMs/1000)+" с","На текущем этапе: "+Math.floor(x.phaseMs/1000)+" с",...(x.slow?["Длительная обработка; зависание не подтверждено"]:[])]))];
    }
    const runtimeNames={focus:"Часы и пауза",routes:"Маршруты и встречи",simulation:"Симуляция жителей",social:"Лента и реакции",invitations:"Фоновые приглашения"};
    const runtimeStatus={running:"Выполняется",finished:"Проход завершён",waiting:"Ожидает запуска",error:"Ошибка прохода",stopped:"Остановлен",disabled:"Выключен"};
    const runtime=(Array.isArray(s.runtimeDiagnostics?.jobs)?s.runtimeDiagnostics.jobs:[]).filter(job=>Object.hasOwn(runtimeNames,job.id)).map(job=>
      line(runtimeNames[job.id],runtimeStatus[job.status]||"Статус неизвестен",[
        "Фоновый цикл · "+Math.round(job.intervalMs/1000)+" с","Последний запуск: "+opTime(job.startedAt),
        "Последнее завершение прохода: "+opTime(job.finishedAt),"Проход проверяет состояние; он не всегда сохраняет новое событие.",
      ]));
    const health=new Map((t.health||[]).map(m=>[m.module,m]));
    const all=[...new Set([...s.modules.map(m=>m.id),...health.keys()])];
    return [...runtime,...all.map(id=>{const m=s.modules.find(x=>x.id===id),h=health.get(id);const explicit=["paused","disabled","configured"].includes(m?.status);const check=s.readChecks?.find(x=>x.id===id);const details=["Снимок: "+opLabel(m?.status),"Последний сигнал: "+opTime(h?.lastObservedAt??m?.lastRecordedAt),"Последний подтверждённый успех: "+opTime(h?.lastSuccessAt)];if(check?.status==="scoped_read_completed")details.push("Чтение данных этого снимка: "+check.elapsedMs+" мс · "+opTime(check.observedAt));if(check?.status==="request_served")details.push("HTTP-запрос обработан приложением: "+opTime(check.observedAt));if(check)details.push("Проверка отдельного запроса, не всей инфраструктуры.");return line(id,opLabel(explicit?m.status:(h?.status&&h.status!=="unknown"?h.status:m?.status)),details)})];
  }
  function renderOperator(){
    const s=operatorData,metrics=byId("operator-metrics"),container=byId("operator-rows"),tabs=byId("operator-tabs");
    metrics.replaceChildren();tabs.replaceChildren();container.replaceChildren();
    byId("operator-more").hidden=true;
    if(!s)return;
    for(const [name,value] of [["Жители",s.summary.residents],["Позиции известны",s.summary.observed],["В пути",s.summary.inTransit],["Неизвестно",s.summary.unknown]]){const box=element("div","","operator-metric");box.append(element("strong",String(value)),element("small",name));metrics.append(box);}
    for(const [key,name] of Object.entries(operatorTabs)){const btn=element("button",name,"secondary");btn.setAttribute("aria-pressed",String(key===operatorTab));btn.addEventListener("click",()=>{operatorTab=key;operatorLimit=12;byId("operator-search").value="";renderOperator();});tabs.append(btn);}
    if(operatorTab==="history"){
      if(!s.residents.some(r=>r.actorId===operatorResidentId))operatorResidentId=s.residents[0]?.actorId||null;
      const picker=element("select","","secondary");picker.setAttribute("aria-label","Выберите жителя");
      for(const r of s.residents){const option=element("option",r.name+" · "+r.actorId.slice(0,8));option.value=r.actorId;picker.append(option);}
      if(operatorResidentId)picker.value=operatorResidentId;
      picker.addEventListener("change",()=>{operatorResidentId=picker.value;operatorLimit=12;byId("operator-search").value="";renderOperator();});
      container.append(picker,element("p","Сначала серверные события, затем приглашения по игровому времени. История ограничена; показана только последняя сохранённая смена цели.","muted"));
    }
    const search=byId("operator-search").value.trim().toLocaleLowerCase("ru");
    const rows=operatorRows().filter(r=>[r.title,r.status,...r.details].join(" ").toLocaleLowerCase("ru").includes(search));
    if(operatorTab==="errors"){const t=s.telemetry?.status;container.append(element("p",t==="unavailable"?"Журнал телеметрии недоступен или повреждён.":t==="not_recorded"?"Телеметрия ещё не зарегистрирована.":"История ограничена. Отсутствие записей не доказывает отсутствие ошибок.","muted"));}
    if(operatorTab==="providers"){
      const p=s.providerDiagnostics;
      container.append(element("p",p?.status==="observed"?"За последний час: "+p.total+" цепочек · резервных "+p.fallbacks+" · без ответа "+p.failed+(p.truncated?" · журнал ограничен":""):"Нет зарегистрированных запросов в текущем процессе.","muted"));
      container.append(element("p","Данные сбрасываются после перезапуска. Отсутствие ошибок не подтверждает доступность провайдеров.","muted"));
    }
    if(operatorTab==="invitations")container.append(element("p",s.invitations?.status==="disabled"?"Механизм выключен. Показаны сохранённые записи.":s.invitations?.status==="unavailable"?"Снимок приглашений недоступен.":s.invitations?.status==="not_recorded"?"Первый цикл приглашений ещё не записан.":"Принятие приглашения не подтверждает посещение. История ограничена.","muted"));
    if(operatorTab==="personal")container.append(element("p","Сохранённые игровые показатели, не текущий расчёт. Привычки отражают повторные прибытия к целям досуга; свободный текст личных целей скрыт.","muted"));
    if(operatorTab==="modules"&&s.telemetry?.status==="unavailable")container.append(element("p","Телеметрия недоступна; показаны только доступные снимки.","muted"));
    if(operatorTab==="movement"||operatorTab==="timeline")container.append(element("p","Ограниченный журнал. Пропущенные записи и неподтверждённые прибытия не восстанавливаются догадкой.","muted"));
    if(!rows.length)container.append(element("p",search?"Нет записей по запросу":"Нет зарегистрированных данных.","muted"));
    for(const row of rows.slice(0,operatorLimit)){const item=element("article","","operator-entry");item.append(element("strong",row.title),element("small",row.status,"muted"));for(const value of row.details)item.append(element("p",value));container.append(item);}
    byId("operator-more").hidden=rows.length<=operatorLimit;
  }
  async function loadOperator(){
    if(webSurface||!operatorDialog.open||!data?.operatorAccess||!hasCityIdentity())return;
    const version=++operatorVersion;
    operatorData=null;renderOperator();byId("operator-refresh").disabled=true;
    byId("operator-status").textContent="Загрузка диагностического снимка…";
    try{
      const response=await fetch("/city-world-control",{headers:{...cityAuthHeaders()},cache:"no-store"});
      if(!response.ok)throw new Error(String(response.status));
      const snapshot=await response.json();
      if(version!==operatorVersion||!operatorDialog.open)return;
      if(snapshot.status!=="snapshot")throw new Error("unavailable");
      operatorData=snapshot;
      byId("operator-status").textContent="Город: "+opTime(snapshot.cityMs)+" · Сервер UTC: "+opTime(snapshot.serverMs)+" · Последняя симуляция: "+opTime(snapshot.lastSimulatedAt);
      renderOperator();
    }catch(error){if(version===operatorVersion&&operatorDialog.open){operatorData=null;renderOperator();byId("operator-status").textContent=["401","403","404"].includes(error.message)?"Доступ недоступен.":error.message==="429"?"Слишком частое обновление. Повторите через 5 секунд.":"Снимок недоступен. Повторите вручную.";}}
    finally{if(version===operatorVersion)byId("operator-refresh").disabled=false;}
  }
  byId("open-operator").addEventListener("click",()=>{if(!data?.operatorAccess)return;operatorTab="residents";operatorResidentId=null;operatorLimit=12;byId("operator-search").value="";operatorDialog.showModal();void loadOperator();});
  byId("operator-close").addEventListener("click",()=>operatorDialog.close());
  operatorDialog.addEventListener("close",()=>{operatorVersion++;operatorData=null;renderOperator();byId("operator-refresh").disabled=false;});
  byId("operator-refresh").addEventListener("click",()=>void loadOperator());
  byId("operator-search").addEventListener("input",()=>{operatorLimit=12;renderOperator();});
  byId("operator-more").addEventListener("click",()=>{operatorLimit+=12;renderOperator();});
  function renderClock(){
    byId("open-operator").hidden=data?.operatorAccess!==true;
    if(!data?.operatorAccess&&operatorDialog.open)operatorDialog.close();
    const simulationStatus = byId("city-simulation-status");
    const timestamp = Date.parse(data?.lastSimulatedAt || "");
    const updated = Number.isFinite(timestamp)
      ? new Intl.DateTimeFormat("ru-RU", { dateStyle: "short", timeStyle: "short", timeZone: "UTC" }).format(timestamp)
      : "";
    simulationStatus.textContent = [
      data?.cityTime?.pending ? "Город обрабатывает перемотку." : "",
      updated ? "Последнее обновление города: " + updated + " UTC" : "",
      data?.livingWorldExecution ? "Living World: исполнение маршрутов · в пути "+data.livingWorldExecution.inTransit+" · отправлений "+data.livingWorldExecution.departures+" · прибытий "+data.livingWorldExecution.arrivals+"." : "",
      data?.livingWorldCheckpoints ? "Контрольные точки города: "+data.livingWorldCheckpoints.count+" из 8 · подтверждённых позиций "+data.livingWorldCheckpoints.observed+"." : "",
      data?.livingWorldPlan ? "Living World: фоновое планирование · маршрутов "+data.livingWorldPlan.planned+" · уже в нужной локации "+data.livingWorldPlan.atDestination+". Планы не считаются перемещениями." : "",
      data?.livingWorld?.mode==="shadow" ? "Living World: наблюдение · подтверждённые позиции "+data.livingWorld.observed+"/"+data.livingWorld.residents+" · возможные действия "+data.livingWorld.proposals+" (не исполняются)." : data?.livingWorld?.mode==="paused" ? "Living World: наблюдение приостановлено." : data?.livingWorld?.mode==="unavailable" ? "Living World: наблюдение недоступно." : "",
    ].filter(Boolean).join(" ");
    simulationStatus.hidden = !simulationStatus.textContent;

    const clock=data?.cityTime;byId("city-clock-panel").hidden=!clock;
    if(!clock)return;
    byId("city-clock-label").textContent=data.clock+(clock.frozen?" · Время остановлено":" · ×"+clock.rate);
    byId("city-clock-rate").textContent="1 реальный час = "+clock.rate+
      (clock.rate===4?" игровых часа.":" игровых часов.");
    for(const hours of [1,3,6,12])byId("clock-skip-"+hours).disabled=busy||desireSaving||data.paused||clock.frozen||clock.pending||clockNeedsRefresh;
    if(clock.pending)byId("clock-skip-status").textContent="Город обрабатывает прошедшее время.";
    else if(byId("clock-skip-status").textContent==="Город обрабатывает прошедшее время.")byId("clock-skip-status").textContent="Перемотка обработана.";
  }
  async function skipClock(hours){
    if(busy||desireSaving||clockNeedsRefresh||!data?.cityTime||data.paused||data.cityTime.frozen||data.cityTime.pending||!hasCityIdentity())return;
    busy=true;clearCityVisual();renderCityVisual();renderClock();byId("refresh").disabled=true;
    try{
      const response=await cityFetch("/city-clock-skip",{method:"POST",headers:{...cityAuthHeaders(),"X-City-Skip-Hours":String(hours),"X-City-Clock-Revision":String(data.cityTime.revision)},cache:"no-store"});
      byId("clock-skip-status").textContent=response.ok?"Перемотка принята.":"Перемотка не подтверждена. Проверь время города.";
    }catch{byId("clock-skip-status").textContent="Результат не подтверждён. Проверь время перед повтором.";}finally{
      busy=false;byId("refresh").disabled=false;
      // Do not resend a mutation if the response was lost. Reload the server revision.
      clockNeedsRefresh=true;renderClock();watchClock(true);await load();
    }
  }
  for(const hours of [1,3,6,12])byId("clock-skip-"+hours).addEventListener("click",()=>skipClock(hours));
  const departureReasonLabels={schedule:"По расписанию появились дела",rest:"Нужен отдых",personal:"Запланированы личные дела"};
  async function discussSceneDeparture(offer){
    if(busy||storyBusy||transcriptSending||selected!==data?.currentId||!offer||data.sceneDepartureOffer?.offerId!==offer.offerId||
      data.sceneDepartureOffer.characterId!==offer.characterId||data.sceneDepartureOffer.storyId!==offer.storyId)return;
    const id=offer.storyId;
    await selectTab("stories-tab");
    if(storyNeedsRefresh||!storyData.some(s=>s.id===id&&s.active))return;
    await openStoryTranscript(id);
    if(activeTab!=="stories-tab"||transcriptData?.id!==id||!transcriptData.active||transcriptData.blocked||transcriptData.pendingTurnId||
      (transcriptData.participants||[]).length<2)return;
    const person=transcriptData.participants.find(p=>p.characterId===offer.characterId);
    if(!person)return;
    const draft=byId("story-draft");
    if(String(draft.value||"").trim()){byId("story-transcript-note").textContent="Сначала закончи имеющийся черновик.";return;}
    draft.value=person.name+", тебе нужно идти по своим делам или ты хочешь остаться с нами?";
    renderStoryDraft();
    byId("story-transcript-note").textContent="Предложение обсудить уход подготовлено. Участник пока остаётся в сцене.";
  }
  async function joinNearbyScene(characterId){
    if(busy||storyBusy||transcriptSending||selected!==data?.currentId||!data.sceneJoinStoryId||
      !data.sceneJoinCandidates?.includes(characterId))return;
    const id=data.sceneJoinStoryId,locationId=data.currentId;
    await selectTab("stories-tab");
    if(storyNeedsRefresh||!storyData.some(s=>s.id===id&&s.active))return;
    await openStoryTranscript(id);
    if(activeTab!=="stories-tab"||transcriptData?.id!==id||!transcriptData.active||transcriptData.blocked||transcriptData.pendingTurnId||
      (transcriptData.participants||[]).some(p=>p.characterId===characterId))return;
    await performInvitation("join_nearby",{characterId,locationId,lastId:transcriptData.lastId});
  }
  function canProposeSceneTravel(id){
    return Boolean(data?.paused&&data.storyActive&&data.sceneTravelStoryId&&!data.callActive&&!data.wizardActive&&!data.carOccupied&&!data.cityTime?.pending&&
      data.sceneTravelDestinations?.includes(id)&&data.locations.find(l=>l.id===data.currentId)?.links.includes(id)&&
      data.locations.find(l=>l.id===id&&!l.private));
  }
  async function proposeSceneTravel(){
    if(busy||storyBusy||transcriptSending||!canProposeSceneTravel(selected))return;
    const id=data.sceneTravelStoryId,from=data.currentId,to=selected,dest=data.locations.find(l=>l.id===to).name,commitEnabled=data.sceneTravelCommitEnabled===true;
    await selectTab("stories-tab");
    if(storyNeedsRefresh||!storyData.some(s=>s.id===id&&s.active))return;
    await openStoryTranscript(id);
    if(activeTab!=="stories-tab"||!transcriptData?.active||transcriptData.id!==id||transcriptData.blocked||transcriptData.pendingTurnId)return;
    const draft=byId("story-draft");
    if(!String(draft.value||"").trim()){
      draft.value="Предлагаю вместе перейти в локацию «"+dest+"». Кто хочет пойти со мной?";
      pendingSceneTravel=commitEnabled?{id,from,to,dest,message:draft.value,ids:(transcriptData.participants||[]).map(p=>p.characterId).sort(),sent:false}:null;
    }
    else {byId("story-transcript-note").textContent="Сначала закончи имеющийся черновик. Предложение перехода не отправлено.";return;}
    renderStoryDraft();
    byId("story-transcript-note").textContent="Предложение подготовлено. Отправь его, чтобы участники могли ответить. Позиции на карте пока не меняются.";
  }
  const coastVoucher=${JSON.stringify(CITY_COAST_VOUCHER)};
  const vacationDate=at=>Number.isSafeInteger(at)&&Math.abs(at)<=8640000000000000
    ? new Intl.DateTimeFormat("ru-RU",{timeZone:"UTC",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(at)) : "";
  const vacationAway=at=>vacationDate(at)?"В отъезде до "+vacationDate(at)+" (игровое время)":"В отъезде";
  function renderSofiaStatus() {
    const status = data.sofiaStatus;
    byId("sofia-city-status").hidden = !status;
    if (!status) return;
    const rep=data.sofiaCareerReputation,node=byId("sofia-city-reputation");
    node.hidden=!rep;
    node.textContent=rep?"Карьера в городе: известность "+rep.recognition+" / 100 · уважение "+rep.respect+" / 100":"";
    const at = Date.parse(status.observedAt);
    const elapsed = Number.isFinite(at) ? Math.max(0, Math.floor((Date.now() - at) / 60000)) : null;
    byId("sofia-city-location").textContent = status.status === "confirmed"
      ? status.location + (elapsed === null ? "" : elapsed === 0 ? " · только что" : " · " + elapsed + " мин назад")
      : status.status === "scheduled" ? status.location + " · по расписанию"
      : status.status === "away" ? vacationAway(status.dueCityAt) : status.status === "transit" ? "В пути" : "Место не подтверждено";
    byId("sofia-city-activity").textContent = status.activity ||
      (status.status === "transit" ? "Перемещается по городу" : "Занятие не подтверждено");
    byId("sofia-city-nearby").textContent = status.nearby?.length
      ? "Рядом по отметкам: " + status.nearby.join(", ") : "Нет подтверждённых отметок о том, кто рядом";
  }
  function render() {
    for(const id of ["city-wallet-open","city-keys-open","settings-bank-open","city-business-open","city-bank-case-open"])byId(id).hidden=data?.commerceAvailable!==true&&!commerceState;
    byId("city-web-pair-settings").hidden=webSurface||data?.webAvailable!==true;
    renderClock();renderCityVisual();renderSofiaStatus();renderPlayerInvitations();
    const pop=data?.backgroundPopulation,bg=byId("city-background-population");
    bg.hidden=!pop;
    if(pop){
      const fmt=n=>new Intl.NumberFormat("ru-RU").format(n);
      byId("city-background-title").textContent="Фоновое население: "+fmt(pop.total);
      byId("city-background-counts").textContent="На работе: "+fmt(pop.working)+" · Дома: "+fmt(pop.home)+
        " · Отдыхают вне дома: "+fmt(pop.leisure)+" · Заняты делами: "+fmt(pop.errands);
    }
    const map=byId("map");map.replaceChildren();
    const indoors=!overviewMap&&(data.currentId==="nightclub"||data.currentId.startsWith("club"));
    const currentArea=data.locations.find(l=>l.id===data.currentId);
    const parent=currentArea?.parent||data.currentId;
    const subareas=data.locations.filter(l=>l.parent===parent);
    const local=!overviewMap&&!indoors&&subareas.length>0;
    byId("map-scale").textContent=overviewMap?"Показать помещения":"Показать весь город";
    const coords=indoors?indoorCoords:local?Object.fromEntries([[parent,[180,42]],...(parent==="stripclub"?[["center",[180,288]]]:[]),...subareas.map((l,i)=>[l.id,[60+(i%3)*120,126+Math.floor(i/3)*86]])]):outdoorCoords;
    const mapHeight=local?Math.max(350,175+Math.floor((subareas.length-1)/3)*86):350;
    map.setAttribute("viewBox","0 0 360 "+mapHeight);
    const scheme=indoors?"#172439":local?"#132a34":"#112b36";
    const defs=svg("defs"),grid=svg("pattern",{id:"atlas-square-grid",width:18,height:18,patternUnits:"userSpaceOnUse"});
    grid.append(svg("path",{d:"M18 0H0V18",fill:"none",stroke:"#b2ddd9","stroke-width":.55,opacity:.18}));
    defs.append(grid);map.append(defs);
    map.append(svg("rect",{width:360,height:mapHeight,fill:scheme}),svg("rect",{width:360,height:mapHeight,fill:"url(#atlas-square-grid)","aria-hidden":"true","pointer-events":"none"}));
    if(!indoors&&!local){
    map.append(svg("path",{d:"M0 217 Q18 234 12 278 Q9 315 0 350 H22 Q38 306 31 272 Q27 240 0 201Z",fill:"#245971"}));
    for(const [x,y,w,h] of [[91,15,51,53],[222,12,105,67],[94,82,48,62],[222,87,104,55],[94,208,46,40],[222,210,47,37],[91,291,114,42]]){
      map.append(svg("rect",{x,y,width:w,height:h,rx:9,fill:"#193b49",stroke:"#385967","stroke-width":.6}));
      for(let dx=6;dx<w-9;dx+=15)map.append(svg("rect",{x:x+dx,y:y+8,width:9,height:Math.max(8,h-16),rx:2,fill:"#3a6370",opacity:.50}));
    }
    }
    if(!indoors&&!local){
      const north=svg("text",{x:339,y:14,"text-anchor":"middle",opacity:.7,"aria-hidden":"true"});
      north.textContent="С ↑";map.append(north);
    }
    const current=data.locations.find(item=>item.id===data.currentId);
    renderCatalog(current);renderMapNavigation(current);renderLocationWindow(current);
    const planned=routeTo(mapWindow.open?mapTarget:null);
    const highlights=new Set(planned.slice(1).map((id,i)=>[planned[i],id].sort().join("|")));
    const seen=new Set(),edges=[];
    for(const loc of data.locations)for(const target of loc.links){
      const key=[loc.id,target].sort().join("|");
      if(seen.has(key)||!coords[loc.id]||!coords[target])continue;
      seen.add(key);
      const [x1,y1]=coords[loc.id],[x2,y2]=coords[target];
      edges.push({x1,y1,x2,y2,planned:highlights.has(key),reachable:loc.id===data.currentId||target===data.currentId});
    }
    for(const {reachable,planned,...line} of edges)map.append(svg("line",{...line,class:"road"}));
    for(const {reachable,planned,...line} of edges)map.append(svg("line",{...line,class:planned?"planned-route":reachable&&!data.paused?"route":"lane"}));
    for(const loc of data.locations){
      if(!coords[loc.id])continue;
      const [x,y]=coords[loc.id],compact=["reception","gymlounge","cityhall","bank","stripclub"].includes(loc.id)||loc.id.startsWith("clubstall");
      const width=loc.id.startsWith("clubstall")?30:compact?62:88,height=compact?44:52;
      const isCurrent=loc.id===data.currentId||(overviewMap&&loc.id===parent)||(overviewMap&&data.currentId.startsWith("club")&&loc.id==="nightclub"),reachable=current?.links.includes(loc.id)&&!data.paused;
      const chosen=loc.id===(mapWindow.open?mapTarget:selected);
      const group=svg("g",{tabindex:"0",role:"button","aria-label":loc.name+(isCurrent?", здесь Макс":""),"aria-pressed":String(chosen),class:"node"+(isCurrent?" current":"")+(chosen?" selected":"")+(reachable?" reachable":"")});
      group.append(svg("rect",{class:"tile",x:x-width/2,y:y-height/2,width,height,rx:9}));
      group.append(svg("path",{class:"building",d:symbols[loc.id]||symbols.center,transform:"translate("+x+" "+(y-(compact?7:8))+") scale("+(compact?.65:.82)+")"}));
      const t=svg("text",{x,y:y+(compact?15:19),"text-anchor":"middle"});t.textContent=labels[loc.id]||loc.name.slice(0,15);group.append(t);
      if(isCurrent){
        group.append(svg("circle",{class:"pin",cx:x+width/2-5,cy:y-height/2+3,r:9}));
        const pin=svg("text",{class:"pintext",x:x+width/2-5,y:y-height/2+5.5,"text-anchor":"middle"});pin.textContent="М";group.append(pin);
      }
      const occupants=(data.characters||[]).filter(person=>person.locationId===loc.id||(overviewMap&&person.parentLocationId===loc.id));
      if(occupants.length){
        group.append(svg("circle",{class:"map-people",cx:x-width/2+6,cy:y-height/2+4,r:9}));
        const count=svg("text",{class:"map-person-text",x:x-width/2+6,y:y-height/2+7,"text-anchor":"middle"});count.textContent=String(occupants.length);group.append(count);
        group.setAttribute("aria-label",loc.name+(isCurrent?", здесь Макс":"")+", позиции: "+occupants.map(p=>p.name+(p.presenceSource==="observed"?" (отметка)":" (прогноз)")).join(", "));
      }
      const choose=()=>selectLocation(loc.id);
      group.addEventListener("click",choose);
      group.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();choose();}});
      map.append(group);
    }
    if(overviewMap&&Array.isArray(data.ownedCarTraffic)){
      const routeCoords=id=>coords[id]||coords[data.locations.find(l=>l.id===id)?.parent];
      for(const segment of data.ownedCarTraffic){
        const a=routeCoords(segment.fromId),b=routeCoords(segment.toId);
        if(!a||!b||(a[0]===b[0]&&a[1]===b[1]))continue;
        const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;
        const car=svg("g",{transform:"translate("+x+" "+y+")",role:"img","aria-label":"Машина жителя на дороге","pointer-events":"none"});
        car.append(svg("rect",{x:-9,y:-5,width:18,height:10,rx:3,fill:"#ffd780",stroke:"#25313d","stroke-width":1.5}),
            svg("path",{d:"M-7 5v2M7 5v2",stroke:"#121925","stroke-width":2}));
        map.append(car);
      }
    }
    const loc=data.locations.find(item=>item.id===selected);
    renderVenueInterior(loc?.id);
    renderVenueVisit(loc,current);
    byId("position").textContent="Макс · "+(current?.name||"Город");
    byId("location").textContent=loc?.name||"Город";
    byId("description").textContent=loc?.description|| (loc?.id===data.currentId?"Текущая локация.":"Выбранная локация.");
    const encounter=byId("city-witnessed-encounter");
    const witnessed=data.witnessedEncounter;
    encounter.hidden=Boolean(data.paused||data.cityTime?.pending||loc?.id!==data.currentId||witnessed?.locationId!==data.currentId);
    encounter.textContent=encounter.hidden?"":witnessed.text;
    const join=byId("join-current-encounter");
    join.hidden=encounter.hidden||!witnessed?.encounterId;
    join.disabled=busy||storyBusy||observationBusy;
    const invitation=byId("sofia-encounter-invitation");
    invitation.hidden=join.hidden||!witnessed?.invitation;
    invitation.textContent=invitation.hidden?"":"София: «"+witnessed.invitation+"»";
    join.textContent=invitation.hidden?"Присоединиться":"Принять приглашение";
    const advance=byId("advance-encounter-observation");
    advance.hidden=join.hidden||!witnessed?.observedAt;
    advance.disabled=busy||storyBusy||observationBusy;
    byId("encounter-observation-status").hidden=encounter.hidden;
    if(encounter.hidden)byId("encounter-observation-status").textContent="";

    const panel=byId("visitors");panel.replaceChildren();
    const add=(parent,tag,text,cls)=>{const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;parent.append(el);return el;};
    if(loc?.id===data.currentId){
      if(!loc.private&&!data.paused){
        const present=(data.characters||[]).filter(person=>person.observedLocation?.locationId===loc.id);
        if(present.length)add(panel,"p","По последним отметкам здесь: "+present.map(person=>person.name).join(", "),"muted");
      }
      const homeResidents=(data.characters||[]).filter(person=>person.sharedHomePresence && !data.visitors.some(visitor=>visitor.characterId===person.characterId));
      if(homeFamilyAvailable(loc)){
        const family=add(panel,"button","Позвать Софию и Викторию вместе");family.disabled=busy||storyBusy;
        family.addEventListener("click",()=>void meetHomeFamily());
      }
      for(const resident of homeResidents){
        const row=add(panel,"div","","location-person");
        row.append(portraitThumbnail(resident));
        const details=add(row,"div","");
        add(details,"strong",resident.name);
        add(details,"small",homePresenceLabel(resident));
        const profile=add(row,"button","Профиль","secondary");
        profile.addEventListener("click",()=>showCharacterProfile(resident.characterId));
        if((resident.characterId===sofiaId||resident.characterId===victoriaId)&&!data.paused&&!data.cityTime?.pending){const talk=add(row,"button",resident.characterId===sofiaId?"Позвать Софию":"Позвать Викторию");talk.disabled=busy;talk.addEventListener("click",()=>meet(resident.characterId));}
      }
      const offer=data.initiative,offerVisitor=confirmedCast().find(v=>v.characterId===offer?.characterId);
      const offerKey=offer?data.currentId+":"+offer.characterId+":"+offer.offerId:"";
      if(!data.paused&&!data.cityTime?.pending&&offerVisitor&&!ignoredOffers.has(offerKey)){
        const invitation=add(panel,"div","","invite");
        add(invitation,"strong",offerVisitor.name+" обращается к Максу");
        const actions=add(invitation,"div","","actions");
        const accept=add(actions,"button","Ответить");accept.disabled=busy;accept.addEventListener("click",()=>meet(offerVisitor.characterId,offer.offerId));
        const ignore=add(actions,"button","Не сейчас","secondary");ignore.disabled=busy;ignore.addEventListener("click",()=>{ignoredOffers.add(offerKey);render();});
      }
      const departure=data.sceneDepartureOffer,departureKey=departure?"departure:"+departure.storyId+":"+data.currentId+":"+departure.characterId+":"+departure.offerId:"";
      const departing=departure&&(data.characters||[]).find(p=>p.characterId===departure.characterId);
      if(departing&&!ignoredOffers.has(departureKey)&&departureReasonLabels[departure.reason]){
        const invitation=add(panel,"div","","invite");
        add(invitation,"strong",departing.name+" может завершить своё участие");
        add(invitation,"small",departureReasonLabels[departure.reason]);
        const actions=add(invitation,"div","","actions");
        const discuss=add(actions,"button","Обсудить уход");discuss.disabled=busy||storyBusy||transcriptSending;
        discuss.addEventListener("click",()=>discussSceneDeparture(departure));
        const dismiss=add(actions,"button","Не сейчас","secondary");dismiss.disabled=busy;
        dismiss.addEventListener("click",()=>{ignoredOffers.add(departureKey);render();});
      }
      const joinOffer=data.sceneJoinOffer,joinOfferKey=joinOffer?"scene:"+data.sceneJoinStoryId+":"+data.currentId+":"+joinOffer.characterId+":"+joinOffer.offerId:"";
      const joinPerson=joinOffer&&data.sceneJoinCandidates?.includes(joinOffer.characterId)&&(data.characters||[]).find(p=>p.characterId===joinOffer.characterId);
      if(joinPerson&&!ignoredOffers.has(joinOfferKey)){
        const invitation=add(panel,"div","","invite");
        add(invitation,"strong",joinPerson.name+" предлагает присоединиться к разговору");
        const actions=add(invitation,"div","","actions");
        const accept=add(actions,"button","Присоединить");accept.disabled=busy||storyBusy||transcriptSending;
        accept.addEventListener("click",()=>joinNearbyScene(joinOffer.characterId));
        const decline=add(actions,"button","Не сейчас","secondary");decline.disabled=busy;
        decline.addEventListener("click",()=>{ignoredOffers.add(joinOfferKey);render();});
      }
      if(data.sceneJoinStoryId&&data.sceneJoinCandidates?.length){
        add(panel,"p","Рядом с участниками текущей сцены","muted");
        for(const id of data.sceneJoinCandidates){
          const person=(data.characters||[]).find(p=>p.characterId===id);
          if(!person)continue;
          const row=add(panel,"div","","person");row.append(portraitThumbnail(person));
          const details=add(row,"div","");add(details,"strong",person.name);add(details,"small","Подтверждённая позиция");
          const button=add(row,"button","Добавить в текущую сцену");button.disabled=busy||storyBusy||transcriptSending;
          button.addEventListener("click",()=>joinNearbyScene(id));
        }
      }
      if(!homeResidents.length&&!data.sceneJoinCandidates?.length)add(panel,"p",loc.private?(data.visitors.length?"Персонажи рядом · можно начать разговор":"Нет подтверждённых персонажей рядом.") :data.visitors.length?(venueArt.has(loc.id)?"Доступны для разговора":"Доступные встречи: позиции и прогнозы"):"Сейчас нет доступных встреч","muted");
      for(const visitor of data.visitors){
        const row=add(panel,"div","","person");
        const profile=(data.characters||[]).find(person=>person.characterId===visitor.characterId)||{name:visitor.name};
        row.append(portraitThumbnail(profile));
        const details=add(row,"div","");
        add(details,"strong",visitor.name);add(details,"small",visitor.activity);
        if(visitor.characterId&&!data.paused){const button=add(row,"button",loc.private?"Поговорить":"Подойти");button.disabled=busy;button.addEventListener("click",()=>meet(visitor.characterId));}
        if(visitor.characterId&&data?.commerceAvailable)row.append(quickGiftTrigger(visitor.characterId));
      }
    }else{
      const occupants=(data.characters||[]).filter(person=>person.locationId===selected);
      add(panel,"p",occupants.length?"Позиции персонажей в этой локации":"Нет доступных позиций в этой локации","muted");
      for(const person of occupants){
        const row=add(panel,"div","","location-person");
        row.append(portraitThumbnail(person));
        const details=add(row,"div","");
        add(details,"strong",person.name);add(details,"small",person.activity||"");
      }
      if(!data.paused)add(panel,"p","Встречи доступны после перехода в эту локацию.","muted");
    }
    if(data.paused){
      const reason=data.storyActive?(data.sceneTravelStoryId?"Предложите переход в соседнюю публичную локацию или продолжите историю":"Завершите активную историю"):data.callActive?"Завершите звонок":data.wizardActive?"Завершите настройку":"Завершите текущий разговор или настройку";
      add(panel,"p",reason+". Карта остаётся доступной.","muted");
      if(data.storyActive){const resume=add(panel,"button","Продолжить активную историю");resume.addEventListener("click",async()=>{await selectTab("stories-tab");const active=storyNeedsRefresh?null:storyData.find(s=>s.active);if(active?.id)await openStoryTranscript(active.id);});}
    }
  }
  async function load(){
    if(!hasCityIdentity()){byId("status").textContent=webSurface?"Войди в Новоленд по личному коду.":"Откройте карту через кнопку в Telegram.";return;}
    if(busy||desireSaving)return;
    busy=true;clearCityVisual();renderCityVisual();byId("refresh").disabled=true;
    try{
      const response=await cityFetch("/city-api",{headers:{...cityAuthHeaders()},cache:"no-store"});
      if(!response.ok)throw new Error(String(response.status));
      const next = await response.json();
      const checkpointAdvanced = Boolean(data && next.lastSimulatedAt && next.lastSimulatedAt !== data.lastSimulatedAt);
      const skipFinished = Boolean(next.cityTime && !next.cityTime.pending && (
        data?.cityTime?.pending || (clockNeedsRefresh && next.cityTime.revision !== data?.cityTime?.revision)
      ));
      if (!data || selected === data.currentId && next.currentId !== data.currentId) selected=next.currentId;
      data = next;
      if(!phoneData)checkIncomingCityCall();
      if(Number.isSafeInteger(next.observationServerMs))serverClockOffset=next.observationServerMs-Date.now();
      if (data.carOccupied && !carState && byId("city-car-panel").hidden) {
        openCarPanel();
      }
      clockNeedsRefresh = false;
      watchClock(data.cityTime?.pending);
      if (skipFinished) byId("clock-skip-status").textContent = "Перемотка обработана.";
      if(!data.locations.some(x=>x.id===selected))selected=data.currentId;

      byId("status").textContent=data.clock+(data.cityTime?" · Игровое время":" UTC")+(data.paused?" · Город на паузе":"");
      render();
      // The visible list is reloaded against the new checkpoint. The other
      // list is fetched on navigation, so there is no stale hidden cache.
      if ((checkpointAdvanced || skipFinished) && ["calendar", "journal"].includes(activeTab)) {
        void loadList(activeTab);
      }
    }catch(error){if(error.message==="401")watchClock(false);byId("status").textContent=error.message==="401"?(webSurface?"Вход истёк. Войди снова по личному коду.":"Доступ недоступен. Откройте карту заново через бота."):"Не удалось загрузить город.";}
    finally{busy=false;byId("refresh").disabled=false;if(data)render();if(visualEligible())void refreshCityVisual();void checkNpcOpening();}
  }
  async function move(to,{showRoom=true,renderAfter=true}={}){
    if(busy||!data||!hasCityIdentity())return;
    if(canProposeSceneTravel(to))return proposeSceneTravel();
    if(data.paused||data.cityTime?.pending)return;
    const from=data.currentId;
    busy=true;clearCityVisual();renderCityVisual();byId("refresh").disabled=true;
    let confirmed=false;
    try{
      const response=await cityFetch("/city-move",{method:"POST",headers:{...cityAuthHeaders(),"X-City-From":from,"X-City-To":to,"X-City-Step":"1"},cache:"no-store"});
      if(!response.ok&&response.status!==409)throw new Error(String(response.status));
      data=await response.json();if(Number.isSafeInteger(data.observationServerMs))serverClockOffset=data.observationServerMs-Date.now();selected=data.currentId;confirmed=Boolean(data.moved&&data.currentId===to);
      byId("status").textContent=(data.moved?"Перемещение сохранено. ":"Маршрут недоступен или состояние изменилось. ")+"Время города: "+data.clock;
    }catch(error){byId("status").textContent=error.message==="401"?(webSurface?"Вход истёк. Войди снова по личному коду.":"Откройте карту заново через бота."):"Не удалось подтвердить перемещение. Обновите карту.";}
    finally{busy=false;byId("refresh").disabled=false;if(renderAfter&&data)render();if(renderAfter&&visualEligible())void refreshCityVisual();}
    if(confirmed&&showRoom&&activeTab==="map-tab"&&!mapWindow.open&&!data.carOccupied)openLocationWindow();
    return confirmed;
  }
  async function meet(characterId,offerId=null){
    if(busy||!data||!hasCityIdentity()||data.paused||selected!==data.currentId)return;
    const homeMeeting=!data.cityTime?.pending&&(data.characters||[]).some(c=>c.characterId===characterId&&c.sharedHomePresence);
    if(!homeMeeting&&!data.visitors.some(v=>v.characterId===characterId))return;
    const meetingLocation=data.currentId;
    const nearby=locationWindow.open?confirmedCast().find(v=>v.characterId===characterId):null;
    if(locationWindow.open)locationMeetNote("Подтверждаем встречу…");
    busy=true;byId("refresh").disabled=true;render();
    try{
      const response=await cityFetch("/city-meet",{method:"POST",headers:{...cityAuthHeaders(),"X-City-Location":data.currentId,"X-City-Character":characterId,...(offerId?{"X-City-Offer":offerId}:{})},cache:"no-store"});
      if(!response.ok&&response.status!==409)throw new Error(String(response.status));
      const result=await response.json();
      byId("status").textContent=result.message||"Встреча недоступна.";
      if(result.opened){
        if(nearby&&result.storyId){
          nearbyConversation={storyId:result.storyId,characterId,name:nearby.name};
          if(locationWindow.open){
            locationMeetNote(nearby.name+" подходит ближе");
            await bringSpeakerCloser(characterId,meetingLocation);
          }
        }else nearbyConversation=null;
        data.paused=true;data.visitors=[];data.initiative=null;
        data.storyActive=true;
        await selectTab("stories-tab");
        if(result.storyId)await openStoryTranscript(result.storyId);
        else byId("story-status").textContent="Встреча открыта. Выбери активную историю.";
      }else{
        const detail=typeof result.message==="string"?result.message.trim():"";
        if(locationWindow.open)locationMeetNote(detail||"Встреча не подтвердилась.");
        const refreshed=await cityFetch("/city-api",{headers:{...cityAuthHeaders()},cache:"no-store"});
        if(refreshed.ok){data=await refreshed.json();selected=data.currentId;}
      }
    }catch(error){
      byId("status").textContent="Не удалось подтвердить встречу. Проверь активную историю во вкладке «Истории» перед повтором.";
      if(locationWindow.open)locationMeetNote("Не удалось подтвердить встречу.");
    }
    finally{busy=false;byId("refresh").disabled=false;if(data)render();}
  }
  let listVersion=0,calendarPlans=[],calendarPrivateEncounters=[],calendarReady=false,calendarPerson="София",journalEntries=[],journalReady=false;
  const calendarTime=value=>{
    const d=new Date(value);
    return Number.isFinite(d.getTime())?d.toISOString():null;
  };
  function renderCalendar(){
    const panel=byId("city-list");panel.replaceChildren();
    if(calendarPrivateEncounters.length&&(!calendarPerson||calendarPerson==="София")){
      panel.append(element("h3","Приватные встречи Софии"),element("p","Совместное присутствие само по себе не означает измену.","muted"));
      for(const event of calendarPrivateEncounters){
        const row=element("div","","entry");
        const title=event.inMaxPresence?"При Максе":event.intimacyConfirmed?"Измена":"Личная встреча";
        row.append(element("strong",title+" · "+event.locationName),
          element("p",event.partners?.length?"С кем: "+event.partners.join(", "):"Других участников: "+event.partnerCount),
          element("p","Начало: "+calendarTime(event.startsAt).slice(0,16).replace("T"," ")+" · время города"));
        const latest=calendarTime(event.endsAt??event.lastSeenAt);
        row.append(element("small",event.endsAt?"Завершена: "+latest.slice(0,16).replace("T"," "):
          event.closed?"Встреча завершена":"Последняя подтверждённая отметка: "+latest.slice(0,16).replace("T"," "),"muted"));
        row.append(element("p",event.intimacyConfirmed?"Близость подтверждена":"Близость не подтверждена"));
        if(event.encounterId){
          const discuss=element("button","Позвонить Софии","secondary");
          discuss.addEventListener("click",async()=>{
            await selectTab("phone-tab");
            await performPhone("discuss",event.encounterId);
          });
          row.append(discuss);
        }
        panel.append(row);
      }
    }
    panel.append(element("p","UTC · Планы на ближайшие 24 часа и результаты за последние сутки. План не означает состоявшуюся встречу.","list-note"));
    for(const holiday of calendarPlans.filter(p=>p.kind==="holiday")){
      const start=calendarTime(holiday.startsAt),end=calendarTime(holiday.endsAt);
      if(!start||!end)continue;
      const row=element("div","","entry");
      row.append(element("strong","❄ "+holiday.activity),element("p",holiday.locationName+" · "+start.slice(8,10)+"."+start.slice(5,7)+" · "+start.slice(11,16)+"–"+end.slice(11,16),"muted"));
      panel.append(row);
    }
    const birthdays=calendarPlans.filter(p=>p.kind==="birthday"&&(!calendarPerson||p.name===calendarPerson));
    for(const birthday of birthdays){
      const iso=calendarTime(birthday.startsAt);
      if(!iso)continue;
      const row=element("div","","entry");
      row.append(element("strong","🎂 День рождения: "+birthday.name),
        element("p",iso.slice(8,10)+"."+iso.slice(5,7)+"."+iso.slice(0,4)+" · игровой день","muted"));
      panel.append(row);
    }
    const plans=calendarPlans.filter(p=>!["birthday","holiday"].includes(p.kind)&&(!calendarPerson||p.name===calendarPerson));
    if(!plans.length){if(!birthdays.length&&!calendarPlans.some(p=>p.kind==="holiday"))panel.append(element("p","Нет доступных планов.","entry"));return;}
    let lastDay="";
    for(const plan of plans){
      const start=calendarTime(plan.startsAt),end=calendarTime(plan.endsAt);
      if(!start||!end)continue;
      const day=start.slice(0,10);
      if(day!==lastDay){panel.append(element("h3",day.slice(8,10)+"."+day.slice(5,7)+"."+day.slice(0,4),"calendar-day"));lastDay=day;}
      const row=element("div","","calendar-event");
      row.append(element("div",start.slice(11,16)+" – "+(end.slice(0,10)!==day?end.slice(8,10)+"."+end.slice(5,7)+" ":"")+end.slice(11,16),"calendar-time"));
      const person=(data?.characters||[]).find(c=>c.name===plan.name);
      if(person)row.append(portraitThumbnail(person));
      const info=element("div","","calendar-info");
      info.append(element("strong",plan.name),element("small",plan.activity),element("small",plan.locationName));
      if(plan.kind==="group_plan")info.append(element("small","Совместный план · "+(plan.companions||[]).join(", ")));
      if(plan.kind==="group_result")info.append(element("small",({completed:"Состоялась в симуляции",presence_confirmed:"Оба были на месте · разговор не подтверждён",cancelled:"Отменена",unconfirmed:"Не подтверждена"})[plan.status]||"Не подтверждена"),element("small","Участники плана: "+(plan.companions||[]).join(", ")));
      const location=(data?.locations||[]).find(l=>l.name===plan.locationName);
      if(location){
        const open=element("button","Локация ›","secondary");
        open.addEventListener("click",()=>selectLocation(location.id));info.append(open);
      }
      row.append(info);panel.append(row);
    }
  }
  byId("calendar-person").addEventListener("change",()=>{
    if(!calendarReady||activeTab!=="calendar")return;
    calendarPerson=String(byId("calendar-person").value||"");renderCalendar();
  });
  function renderJournal(){
    const panel=byId("city-list"),query=byId("journal-search").value||"";
    panel.replaceChildren();
    const entries=filterJournal(journalEntries,query);
    byId("journal-search-count").textContent="Найдено "+entries.length+" из "+journalEntries.length;
    panel.append(element("p","До 50 последних подтверждённых записей · UTC.","list-note"));
    for(const entry of entries)panel.append(element("p",entry,"entry"));
    if(!entries.length)panel.append(element("p",query.trim()?"По этому запросу ничего не найдено.":"Записей пока нет.","entry"));
  }
  byId("journal-search").addEventListener("input",()=>{if(journalReady&&activeTab==="journal")renderJournal();});
  async function loadList(kind){
    if(!hasCityIdentity())return;
    const version=++listVersion;
    const panel=byId("city-list");panel.textContent="Загрузка…";
    byId("calendar-filters").hidden=kind!=="calendar";
    byId("journal-search-panel").hidden=kind!=="journal";journalReady=false;
    byId("calendar-person").disabled=true;
    calendarReady=false;
    try{
      const response=await cityFetch(kind==="calendar"?"/city-calendar":"/city-journal",{headers:{...cityAuthHeaders()},cache:"no-store"});
      if(!response.ok)throw new Error(String(response.status));
      const result=await response.json();
      if(version!==listVersion)return;
      panel.replaceChildren();
      if(kind==="calendar"){
        calendarPrivateEncounters=(result.privateEncounters||[]).filter(event=>calendarTime(event.startsAt)&&
          calendarTime(event.endsAt??event.lastSeenAt)&&Number.isInteger(event.partnerCount)&&event.partnerCount>0);
        calendarPlans=result.plans.filter(p=>calendarTime(p.startsAt)&&calendarTime(p.endsAt)).sort((a,b)=>a.startsAt.localeCompare(b.startsAt)||a.name.localeCompare(b.name,"ru"));
        const names=[...new Set([...calendarPlans.map(p=>p.name),...(calendarPrivateEncounters.length?["София"]:[])])].sort((a,b)=>a.localeCompare(b,"ru"));
        if(!names.includes(calendarPerson))calendarPerson="";
        const select=byId("calendar-person");select.replaceChildren();
        const all=element("option","Все персонажи");all.value="";select.append(all);
        for(const name of names){const option=element("option",name);option.value=name;select.append(option);}
        select.value=calendarPerson;select.disabled=false;calendarReady=true;
        renderCalendar();
      }else{
        journalEntries=filterJournal(result.entries,"");journalReady=true;renderJournal();
      }
    }catch(error){if(version===listVersion)panel.textContent=error.message==="401"?(webSurface?"Вход истёк. Войди снова по личному коду.":"Откройте карту заново через бота."):"Не удалось загрузить список.";}
  }
  let activeTab="map-tab";
  const navKeys=["map-tab","characters-tab","stories-tab","phone-tab","journal","settings-tab"];
  let phoneSection="calls", bankBack="map-tab";
  let phoneData=null,phoneBusy=false,phoneVersion=0,phoneNeedsRefresh=false,dialogueCallId=null;
  let callTimer=null,callAvatarKey=null,phoneQuietPending=false;
  const seenMissedKey="memory-city-seen-missed-calls-v1";
  let seenMissedCalls=new Set();
  try{
    const saved=JSON.parse(window.localStorage.getItem(seenMissedKey)||"[]");
    if(Array.isArray(saved))seenMissedCalls=new Set(saved.filter(id=>typeof id==="string").slice(-120));
  }catch{}
  const ringDialog=byId("city-incoming-call"),ringStatus=byId("city-ring-status");
  let displayedRingId=null;
  function renderIncomingCall(){
    const call=phoneData?.live.find(c=>c.status==="ringing");
    if(!call||document.hidden){
      if(ringDialog.open)ringDialog.close();
      displayedRingId=null;return;
    }
    if(displayedRingId!==call.id){
      displayedRingId=call.id;
      const person=phoneData.contacts.find(c=>c.id===call.characterId)||{id:call.characterId,name:call.name};
      byId("city-ring-avatar").replaceChildren(portraitThumbnail(person));
      byId("city-ring-name").textContent=call.name;
    }
    ringStatus.hidden=!phoneData.blocked&&!phoneNeedsRefresh;
    ringStatus.textContent=phoneNeedsRefresh?"Связь обновляется…":phoneData.blocked?"Дождись завершения текущего действия.":"";
    for(const id of ["city-call-accept","city-call-decline"])byId(id).disabled=phoneBusy||phoneNeedsRefresh||phoneData.blocked;
    if(!ringDialog.open)ringDialog.showModal();
  }
  async function answerVisibleCall(action){
    const id=displayedRingId;
    if(!id)return;
    const ok=await performPhone(action,id);
    if(ok&&action==="accept"){
      // Close only application dialogs. Answering never submits their forms.
      for(const dialog of document.querySelectorAll("dialog[open]"))if(dialog!==ringDialog&&dialog.id!=="city-location-window"&&dialog.id!=="city-map-window")dialog.close();
      selectPhoneSection("calls");await selectTab("phone-tab");
    }
  }
  byId("city-call-accept").addEventListener("click",()=>void answerVisibleCall("accept"));
  byId("city-call-decline").addEventListener("click",()=>void answerVisibleCall("decline"));
  ringDialog.addEventListener("cancel",e=>e.preventDefault());
  function renderMissedCalls(){
    const missed=(phoneData?.recent||[]).filter(call=>call?.direction==="incoming"&&call.status==="missed"&&!call.returned&&typeof call.id==="string");
    if(activeTab==="phone-tab"&&phoneSection==="calls"&&!document.hidden&&phoneData&&!phoneNeedsRefresh&&!phoneData.live.some(call=>call.status==="active")){
      const newIds=missed.map(call=>call.id).filter(id=>!seenMissedCalls.has(id));
      if(newIds.length){
        seenMissedCalls=new Set([...seenMissedCalls,...newIds].slice(-120));
        try{window.localStorage.setItem(seenMissedKey,JSON.stringify([...seenMissedCalls]));}catch{}
      }
    }
    const unseen=missed.filter(call=>!seenMissedCalls.has(call.id));
    const badge=byId("phone-missed-count");
    badge.hidden=!unseen.length;badge.textContent=unseen.length>9?"9+":String(unseen.length);
    const sectionBadge=byId("phone-section-missed");sectionBadge.hidden=badge.hidden;sectionBadge.textContent=badge.textContent;
    const last=unseen[0];
    const label=last?"Пропущенный звонок · "+last.name+(unseen.length>1?" (+"+(unseen.length-1)+")":""):"";
    for(const id of ["city-missed-call","city-location-missed-call"]){
      const button=byId(id);
      button.hidden=!last||activeTab==="phone-tab";
      button.textContent=label;
    }
    const ringing=phoneData?.live.some(call=>call.status==="ringing");
    byId("phone-tab").setAttribute("aria-label",ringing?"Телефон: входящий звонок":last?"Телефон: "+label:"Телефон");
  }
  async function openMissedCallJournal(){
    selectPhoneSection("calls");await selectTab("phone-tab");
    const journal=byId("phone-recent-section");
    if(activeTab==="phone-tab"&&!journal.hidden)journal.scrollIntoView({block:"start"});
  }
  for(const id of ["city-missed-call","city-location-missed-call"])
    byId(id).addEventListener("click",openMissedCallJournal);
  function updateCallDuration(){
    const active=phoneData?.live.find(c=>c.status==="active");
    const start=Date.parse(active?.startedAt||"");
    const elapsed=Math.floor((Date.now()-start)/1000);
    if(!active||!Number.isFinite(elapsed)||elapsed<0){byId("call-duration").textContent="—";return;}
    const hours=Math.floor(elapsed/3600),minutes=Math.floor(elapsed/60)%60,seconds=elapsed%60;
    byId("call-duration").textContent=(hours?String(hours)+":":"")+String(minutes).padStart(2,"0")+":"+String(seconds).padStart(2,"0");
  }
  function syncPhoneScreen(){
    const focused=activeTab==="phone-tab"&&Boolean(phoneData?.live.some(c=>c.status==="active"));
    byId("screen-header").hidden=activeTab==="phone-tab";byId("status").hidden=activeTab==="phone-tab";
    byId("city-simulation-status").setAttribute("data-phone-page",String(activeTab==="phone-tab"));
    if(data?.commerceAvailable===true)for(const id of ["city-wallet-open","city-keys-open","settings-bank-open","city-business-open","city-bank-case-open"])byId(id).hidden=false;
    if(focused){
      updateCallDuration();
      if(callTimer===null&&typeof window.setInterval==="function")callTimer=window.setInterval(updateCallDuration,1000);
    }else if(callTimer!==null){window.clearInterval?.(callTimer);callTimer=null;}
  }
  byId("call-refresh").addEventListener("click",loadPhone);
  const phoneLabels={active:"Активный звонок",ringing:"Входящий звонок",held:"На удержании",completed:"Завершён",missed:"Пропущен",declined:"Отклонён",cancelled:"Отменён"};
  let cityTextData=null, cityTextPending=false, cityTextPeer="", cityTextNew=false, phoneFocusId="", phoneAllContacts=false;
  const cityTextDrafts=new Map(),cityTextDelayed=new Map();
  const textDraft=byId("city-text-draft"),textPeers=byId("city-text-peer"),textSend=byId("city-text-send");
  const phonePins=[sofiaId,${JSON.stringify(kiraId)}];
  const knownPhoneCalls=()=>[...phoneData?.live||[],...phoneData?.recent||[]];
  const messagePerson=person=>({...((data?.characters||[]).find(p=>p.characterId===person.id)||
    phoneData?.contacts?.find(p=>p.id===person.id)||{}),id:person.id,name:person.name});
  const messageTime=at=>Number.isSafeInteger(at)&&Math.abs(at)<=8640000000000000?new Date(at).toISOString().slice(0,16):"";
  let chatMoneyMode="",chatMoneyPosting=false,chatMoneyPendingLoad=false,chatMoneyDraft="";
  function paintChatMoney(peer){
    const tools=byId("city-chat-money-tools"),requests=byId("city-chat-money-requests"),form=byId("city-chat-money-form");
    const allowed=Boolean(peer&&data?.commerceAvailable);
    tools.hidden=!allowed;
    requests.replaceChildren();form.hidden=!allowed||!chatMoneyMode;form.replaceChildren();
    if(!allowed)return;
    const locked=chatMoneyPosting||chatMoneyPendingLoad||commerceBusy||cityTextPending;
    const request=(cityTextData?.moneyRequests||[]).find(x=>x.recipientId===peer.id&&x.status==="pending");
    if(request){
      const gift=request.kind==="gift";
      const payload={recipientId:peer.id,requestId:request.id,amount:request.amount,...(gift?{sku:request.sku}:{})};
      const card=commerceRow(gift?request.title||"Просьба о подарке":"Просьба о переводе",commerceCredit(request.amount)+(request.purpose?" · "+request.purpose:""),request.sku);
      card.classList.add("city-chat-money-card");
      card.append(commerceButton((gift?"Купить и подарить":"Перевести")+" · "+commerceCredit(request.amount),
        ()=>void runChatMoney(gift?"chat_gift":"chat_transfer",payload),locked),
        commerceButton("Отказать",()=>void runChatMoney("chat_decline",{recipientId:peer.id,requestId:request.id}),locked));
      requests.append(card);
    }
    byId("city-chat-transfer-open").disabled=byId("city-chat-gift-open").disabled=locked;
    if(form.hidden)return;
    const close=commerceButton("Свернуть",()=>{chatMoneyMode="";chatMoneyDraft="";paintChatMoney(peer);},locked);
    if(!commerceState){form.append(element("p","Загружаем кошелёк…","muted"),close);return;}
    if(chatMoneyMode==="cash"){
      const amount=commerceNumber(0,commerceState.wallet.balance,"Сумма перевода в чате");amount.min="1";amount.value=chatMoneyDraft;amount.disabled=locked;
      amount.addEventListener("input",()=>{chatMoneyDraft=amount.value;});
      form.append(commerceField("Сумма, ₵",amount),commerceButton("Перевести",()=>{
        const n=Number(amount.value);
        if(!Number.isSafeInteger(n)||n<1||n>commerceState.wallet.balance){
          byId("city-text-status").textContent="Укажи целую сумму в пределах баланса.";return;
        }
        void runChatMoney("chat_transfer",{recipientId:peer.id,amount:n});
      },locked),close);
    }else{
      const items=commerceList(commerceState.instantGifts);
      const select=commerceOptions(items.map(p=>[p.id,p.name+" · "+commerceCredit(p.price)]),"Подарок в магазине");
      if(items.some(p=>p.id===chatMoneyDraft))select.value=chatMoneyDraft;
      select.disabled=locked;
      select.addEventListener("change",()=>{chatMoneyDraft=select.value;paintChatMoney(peer);});
      const product=items.find(p=>p.id===select.value);
      form.append(commerceField("Подарок для «"+peer.name+"»",select));
      if(product){
        if(illustratedGiftSkus.has(product.id))form.append(commerceRow(product.name,commerceCredit(product.price),product.id));
        form.append(commerceButton("Купить и подарить · "+commerceCredit(product.price),()=>void runChatMoney("chat_gift",
          {recipientId:peer.id,sku:product.id,amount:product.price}),locked||product.price>commerceState.wallet.balance));
      }
      form.append(close);
    }
  }
  async function beginChatMoney(mode){
    chatMoneyMode=mode;chatMoneyDraft="";
    chatMoneyPendingLoad=true;paintCityText();
    const available=await loadCommerce();
    chatMoneyPendingLoad=false;
    if(!available){byId("city-text-status").textContent="Не удалось загрузить игровой кошелёк.";chatMoneyMode="";}
    paintCityText();
  }
  async function runChatMoney(action,payload){
    if(chatMoneyPosting||commerceBusy||cityTextPending||activeTab!=="phone-tab"||cityTextPeer!==payload.recipientId||!hasCityIdentity())return;
    chatMoneyPosting=true;paintCityText();
    let note="Результат не подтверждён. Проверь переписку и баланс перед повтором.";
    try{
      if(!await loadCommerce({force:true}))throw Error("balance unavailable");
      if(activeTab!=="phone-tab"||cityTextPeer!==payload.recipientId)throw Error("peer changed");
      commerceBusy=true;
      const response=await cityFetch("/city-commerce-action",{method:"POST",headers:{...cityAuthHeaders(),"Content-Type":"application/json"},
        body:JSON.stringify({action,revision:commerceState.revision,payload}),cache:"no-store"});
      const result=await response.json();
      if(response.ok&&result.ok){
        chatMoneyDraft="";chatMoneyMode="";note=action==="chat_decline"?"Просьба закрыта.":action==="chat_gift"?"Подарок получен.":"Деньги зачислены.";
      }else if(response.status===409)note=commerceFailures[result.reason]||"Не удалось выполнить операцию. Проверь условия.";
    }catch{}
    finally{
      commerceBusy=false;chatMoneyPosting=false;
      await loadCityText(true);
      byId("city-text-status").textContent=note;paintCityText();
      void loadCommerce();
    }
  }
  function paintCityText(){
    if(!cityTextData)return;
    const people=cityTextData.people??[], threads=cityTextData.threads??[];
    const ranked=rankCityPhoneContacts(people,threads,knownPhoneCalls(),phonePins,cityTextPeer);
    const ordered=cityTextNew?[...ranked,...people.filter(p=>!ranked.some(x=>x.id===p.id))]:ranked;
    if(!people.some(p=>p.id===cityTextPeer))cityTextPeer=ordered[0]?.id||"";
    textPeers.replaceChildren();
    for(const person of ordered){
      const option=element("option",person.name);option.value=person.id;textPeers.append(option);
    }
    textPeers.value=cityTextPeer;
    byId("city-text-new").setAttribute("aria-pressed",String(cityTextNew));
    textPeers.disabled=cityTextPending||!ordered.length;
    textDraft.disabled=textSend.disabled=cityTextPending||!cityTextPeer;
    byId("city-text-retry").hidden=!cityTextDelayed.has(cityTextPeer);
    byId("city-text-retry").disabled=cityTextPending;
    if(textDraft.value!==(cityTextDrafts.get(cityTextPeer)?.message||""))textDraft.value=cityTextDrafts.get(cityTextPeer)?.message||"";
    const list=byId("city-text-chats"), left=list.scrollLeft;
    list.replaceChildren();
    for(const person of ranked.slice(0,10)){
      const message=threads.find(t=>t.id===person.id)?.messages?.at(-1);
      const button=element("button","","city-chat-button");button.type="button";
      button.setAttribute("aria-current",String(person.id===cityTextPeer));button.disabled=cityTextPending;
      const detail=element("div");detail.append(element("strong",person.name),element("small",message?.text||"Начать переписку"));
      button.append(portraitThumbnail(messagePerson(person)),detail);
      button.addEventListener("click",()=>{cityTextPeer=person.id;cityTextNew=false;paintCityText();});
      list.append(button);
    }
    list.scrollLeft=left;
    const peer=people.find(p=>p.id===cityTextPeer);
    const header=byId("city-text-header");header.hidden=!peer;
    const avatar=byId("city-text-avatar");
    if(peer&&avatar.dataset.peer!==peer.id){
      avatar.dataset.peer=peer.id;avatar.replaceChildren(portraitThumbnail(messagePerson(peer)));
      byId("city-text-name").textContent=peer.name;
    }else if(!peer){avatar.dataset.peer="";avatar.replaceChildren();}
    paintChatMoney(peer);
    const view=byId("city-text-thread");
    const messages=threads.find(x=>x.id===cityTextPeer)?.messages??[];
    const signature=JSON.stringify([cityTextPeer,messages.map(m=>[m.id,m.text,m.at])]);
    if(view.dataset.signature===signature)return;
    const stick=view.dataset.peer!==cityTextPeer||!(view.scrollHeight>0)||view.scrollHeight-view.scrollTop-view.clientHeight<70;
    view.dataset.signature=signature;view.dataset.peer=cityTextPeer;
    view.replaceChildren();
    let day="";
    for(const item of messages){
      const stamp=messageTime(item.at),date=stamp.slice(0,10);
      if(date&&day!==date){day=date;view.append(element("small",date.slice(8,10)+"."+date.slice(5,7)+"."+date.slice(0,4),"city-chat-day"));}
      const bubble=element("p",item.text,"city-text-note");
      bubble.dataset.side=item.mine?"max":"resident";
      if(stamp)bubble.append(element("small",stamp.slice(11)+" · Город"));
      view.append(bubble);
    }
    if(!messages.length)view.append(element("p",peer?"Пока нет сообщений.":"Начни новый чат или выбери жителя в Городе.","muted"));
    if(stick)view.scrollTop=view.scrollHeight;
  }
  async function loadCityText(quiet=false){
    if(!hasCityIdentity()||activeTab!=="phone-tab"||byId("city-text-inbox").hidden||cityTextPending)return;
    cityTextPending=true;
    if(!quiet)byId("city-text-status").textContent="Загружаем переписку…";
    try{
      const response=await cityFetch("/city-text",{headers:{...cityAuthHeaders()},cache:"no-store"});
      if(!response.ok)throw Error(String(response.status));
      cityTextData=await response.json();
      cityTextDelayed.clear();for(const [peer,pending] of Object.entries(cityTextData.pendingReplies||{}))cityTextDelayed.set(peer,pending);
      if(!quiet&&!cityTextDelayed.has(cityTextPeer))byId("city-text-status").textContent="";
    }catch{if(!quiet)byId("city-text-status").textContent="Переписка недоступна. Закрой и открой раздел ещё раз.";}
    finally{cityTextPending=false;paintCityText();}
  }
  function paintPhoneSections(focused=Boolean(phoneData?.live.some(c=>c.status==="active"))){
    const callsOnly=data?.phoneCallsOnly===true;
    const showCalls=callsOnly||focused||phoneData?.live.some(c=>c.status==="ringing")||phoneSection==="calls";
    byId("phone-screen-heading").hidden=focused;
    byId("phone-sections").hidden=focused||callsOnly;
    byId("city-text-toggle").hidden=callsOnly;
    byId("phone-return").hidden=callsOnly;
    for(const id of ["phone-bank-open","phone-shop-open"])byId(id).hidden=!data?.commerceAvailable;
    byId("phone-calls-pane").hidden=!showCalls;
    byId("city-text-inbox").hidden=showCalls;
    byId("phone-calls-toggle").setAttribute("aria-pressed",String(Boolean(showCalls)));
    byId("city-text-toggle").setAttribute("aria-pressed",String(!showCalls));
  }
  function selectPhoneSection(section,scroll=false){
    phoneSection=data?.phoneCallsOnly?"calls":section;
    paintPhoneSections();renderMissedCalls();
    if(phoneSection==="messages"){paintCityText();void loadCityText();}
    if(scroll&&activeTab==="phone-tab")byId("phone-panel").scrollIntoView?.({block:"start"});
  }
  async function callCityContact(peer){
    phoneSection="calls";
    if(activeTab!=="phone-tab")await selectTab("phone-tab");
    else await loadPhone();
    if(peer&&phoneData?.contacts?.some(c=>c.id===peer))return performPhone("start",peer);
  }
  function showCityText(peer=""){
    if(data?.phoneCallsOnly){void callCityContact(peer);return;}
    if(peer)cityTextPeer=peer;
    if(activeTab!=="phone-tab"){phoneSection="messages";void selectTab("phone-tab");}
    selectPhoneSection("messages",true);
  }
  byId("phone-calls-toggle").addEventListener("click",()=>selectPhoneSection("calls",true));
  byId("city-text-toggle").addEventListener("click",()=>showCityText());
  byId("phone-bank-open").addEventListener("click",()=>void openCityBank());
  byId("phone-shop-open").addEventListener("click",()=>{showCityText();void beginChatMoney("gift");});
  byId("city-chat-transfer-open").addEventListener("click",()=>void beginChatMoney("cash"));
  byId("city-chat-gift-open").addEventListener("click",()=>void beginChatMoney("gift"));
  byId("city-text-new").addEventListener("click",()=>{cityTextNew=!cityTextNew;paintCityText();if(cityTextNew)textPeers.focus?.();});
  byId("phone-all-contacts").addEventListener("click",()=>{phoneAllContacts=!phoneAllContacts;renderPhone();});
  byId("phone-reload").addEventListener("click",()=>byId("city-text-inbox").hidden?loadPhone():loadCityText());
  textPeers.addEventListener("change",()=>{cityTextPeer=textPeers.value;cityTextNew=false;paintCityText();});
  textDraft.addEventListener("input",()=>{
    if(!cityTextPeer)return;
    const previous=cityTextDrafts.get(cityTextPeer);
    cityTextDrafts.set(cityTextPeer,{message:textDraft.value,nonce:previous?.message.trim()===textDraft.value.trim()?previous.nonce:null,replyTo:previous?.message.trim()===textDraft.value.trim()?previous.replyTo??null:((previous?.message.trim()?previous.replyTo:cityTextData?.threads?.find(t=>t.id===cityTextPeer)?.messages?.at(-1)?.id)??null)});
  });
  async function sendCityTextTurn(recipient,message,nonce,retry=false){
    if(cityTextPending||!recipient||recipient!==cityTextPeer||!hasCityIdentity()||activeTab!=="phone-tab")return;
    const draft=cityTextDrafts.get(recipient);
    const replyTo=retry?null:draft?.message.trim()===message?draft.replyTo??null:
      (cityTextData?.threads?.find(t=>t.id===recipient)?.messages?.at(-1)?.id??null);
    if(!retry)cityTextDrafts.set(recipient,{message,nonce,replyTo});
    cityTextPending=true;paintCityText();
    byId("city-text-status").textContent="Отправлено на обработку…";
    try{
      const response=await cityFetch("/city-text-send",{method:"POST",headers:{...cityAuthHeaders(),"Content-Type":"application/json"},
        body:JSON.stringify({recipient,message,nonce,replyTo}),cache:"no-store"});
      if(!response.ok)throw Error(String(response.status));
      cityTextData=await response.json();
      if(!retry)cityTextDrafts.delete(recipient);
      if(cityTextData.replyDelayed)cityTextDelayed.set(recipient,{message,nonce});
      else cityTextDelayed.delete(recipient);
      byId("city-text-status").textContent=cityTextData.replyDelayed
        ?"Сообщение сохранено, но ответ не пришёл. Можно запросить его ещё раз."
        :"Отправлено.";
      void load();void loadCommerce();
    }catch{byId("city-text-status").textContent="Не удалось подтвердить отправку. Можно повторить без дубликата.";}
    finally{cityTextPending=false;paintCityText();}
  }
  textSend.addEventListener("click",()=>{
    const recipient=cityTextPeer,message=textDraft.value.trim();
    if(!message)return;
    const draft=cityTextDrafts.get(recipient),nonce=draft?.message.trim()===message&&draft.nonce?draft.nonce:crypto.randomUUID();
    void sendCityTextTurn(recipient,message,nonce);
  });
  byId("city-text-retry").addEventListener("click",()=>{
    const pending=cityTextDelayed.get(cityTextPeer);
    if(pending)void sendCityTextTurn(cityTextPeer,pending.message,pending.nonce,true);
  });
  window.setInterval(()=>{if(activeTab==="phone-tab"&&!document.hidden&&!byId("city-text-inbox").hidden)void loadCityText(true);},25_000);
  function renderPhone(){
    if(!phoneData)return;
    const live=byId("phone-live"),contacts=byId("phone-contacts"),recent=byId("phone-recent");
    live.replaceChildren();contacts.replaceChildren();recent.replaceChildren();
    const blocking=phoneBusy||phoneNeedsRefresh||phoneData.blocked;
    const occupied=phoneData.live.some(c=>["active","ringing"].includes(c.status));
    const ringing=phoneData.live.some(c=>c.status==="ringing");
    byId("phone-tab").setAttribute("data-ringing",String(ringing));
    renderMissedCalls();renderIncomingCall();
    const active=phoneData.live.find(c=>c.status==="active"),focused=Boolean(active);
    byId("phone-contacts-section").hidden=focused;
    byId("phone-recent-section").hidden=focused;
    paintPhoneSections(focused);
    if(!byId("city-text-inbox").hidden&&!cityTextData)void loadCityText(true);
    byId("phone-intro").hidden=focused;byId("call-header").hidden=!focused;
    byId("call-quick-gift").hidden=!focused||!active?.characterId||!data?.commerceAvailable;
    byId("phone-return").hidden=focused||webSurface;
    renderCommerce();
    byId("phone-hero").className="phone-hero"+(focused?" call-focused":"");
    const dock=byId("call-dock");dock.replaceChildren();dock.hidden=!focused;
    if(active){
      const person=phoneData.contacts.find(c=>c.id===active.characterId)||{name:active.name};
      const key=active.id+"|"+person.name+"|"+(person.characterId||person.id||"");
      if(key!==callAvatarKey){callAvatarKey=key;byId("call-avatar").replaceChildren(portraitThumbnail(person));}
      byId("call-name").textContent=active.name;
      byId("call-indicator").textContent=phoneNeedsRefresh?"Уточнение связи":phoneBusy?"Обработка…":"На связи";
      byId("call-dot").className="call-dot"+(phoneNeedsRefresh||phoneBusy?" waiting":"");
      byId("call-refresh").disabled=phoneBusy;
      updateCallDuration();
    }else{callAvatarKey=null;byId("call-avatar").replaceChildren();}
    syncPhoneScreen();
    const actionButton=(label,action,id,disabled=false)=>{
      const b=element("button",label,action==="hangup"||action==="decline"?"secondary":"");
      b.disabled=blocking||disabled;b.addEventListener("click",()=>performPhone(action,id));return b;
    };
    for(const call of phoneData.live){
      const row=element("div","","entry");
      row.append(element("strong",call.name),element("p",phoneLabels[call.status]||call.status,"muted"));
      const controls=element("div","","phone-controls");
      if(call.status==="active"){
        const hold=actionButton("Ⅱ  Удержать","hold",call.id),hangup=actionButton("Завершить","hangup",call.id);
        hold.className="call-hold";hangup.className="call-hangup";dock.append(hold,hangup);
        continue;
      }
      if(call.status==="ringing")controls.append(actionButton("Ответить","accept",call.id),actionButton("Отклонить","decline",call.id));
      if(call.status==="held")controls.append(actionButton("Продолжить","resume",call.id,occupied));
      row.append(controls);live.append(row);
    }
    live.hidden=focused&&!phoneData.live.some(c=>c.status!=="active");
    if(!phoneData.live.length)live.append(element("p","Нет активных звонков.","muted"));
    const rankedContacts=rankCityPhoneContacts(phoneData.contacts,cityTextData?.threads,knownPhoneCalls(),phonePins,phoneFocusId);
    const displayedContacts=phoneAllContacts?[...rankedContacts,...phoneData.contacts.filter(p=>!rankedContacts.some(x=>x.id===p.id))]:rankedContacts;
    const showAll=byId("phone-all-contacts");showAll.textContent=phoneAllContacts?"Только знакомые":"Все жители";
    showAll.setAttribute("aria-pressed",String(phoneAllContacts));
    for(const person of displayedContacts){
      const row=element("div","","phone-row"),details=element("div","","phone-info");
      details.append(element("strong",person.name));
      row.append(portraitThumbnail(person),details,actionButton("Позвонить","start",person.id,occupied));if(data?.commerceAvailable)row.append(quickGiftTrigger(person.id));contacts.append(row);
    }
    if(!displayedContacts.length)contacts.append(element("p","Знакомых пока нет. Открой карточку жителя или выбери «Все жители».","muted"));
    for(const call of phoneData.recent){
      const row=element("div","","phone-row"),details=element("div","","phone-info");
      const date=String(call.startedAt||"").slice(0,16).replace("T"," ");
      details.append(element("strong",call.name),element("small",(call.direction==="incoming"?"Входящий":"Исходящий")+" · "+(call.returned?"Перезвонили":phoneLabels[call.status]||"Завершён")+" · "+date+" UTC"));
      row.append(details);
      if(call.direction==="incoming"&&call.status==="missed"&&!call.returned&&phoneData.contacts.some(c=>c.id===call.characterId))
        row.append(actionButton("Перезвонить","callback",call.id,occupied));
      recent.append(row);
    }
    if(!phoneData.recent.length)recent.append(element("p","История звонков пуста.","muted"));
    renderDialogue();
  }
  function renderDialogue(){
    const d=phoneData?.dialogue;
    const panel=byId("phone-dialogue"),draft=byId("dialogue-draft"),send=byId("dialogue-send"),messages=byId("dialogue-messages");
    panel.hidden=!d;
    byId("callback-speak").hidden=!(d?.callback&&d.messages?.some(m=>m.speaker==="character")&&
      window.speechSynthesis&&typeof window.SpeechSynthesisUtterance==="function"&&
      phoneData.live.some(call=>call.id===d.callId&&call.status==="active"));
    if(dialogueCallId!==(d?.callId||null)){draft.value="";dialogueCallId=d?.callId||null;}
    if(!d)return;
    byId("dialogue-title").hidden=Boolean(phoneData.live.some(c=>c.status==="active"));
    byId("dialogue-title").textContent="Разговор · "+d.name;
    messages.replaceChildren();
    for(const message of d.messages)messages.append(element("div",message.text,"bubble"+(message.speaker==="user"?" mine":"")));
    if(!d.messages.length)messages.append(element("p","Сообщений пока нет.","muted"));
    messages.scrollTop=messages.scrollHeight;
    byId("dialogue-note").textContent=d.handoff?(webSurface?"Разговор перешёл в историю. Продолжи её во вкладке «Истории».":"Разговор перешёл в историю. Продолжи сюжет в Telegram."):phoneBusy?"Персонаж отвечает…":phoneNeedsRefresh?"Обнови разговор перед отправкой.":"Сообщения сохраняются в памяти звонка.";
    const blocked=phoneBusy||phoneNeedsRefresh||phoneData.blocked||d.handoff;
    draft.disabled=blocked;send.disabled=blocked||!String(draft.value||"").trim();
  }
  async function sendDialogue(){
    const d=phoneData?.dialogue,draft=byId("dialogue-draft");
    const message=String(draft.value||"").trim();
    if(!hasCityIdentity()||!d||d.handoff||phoneBusy||phoneNeedsRefresh||phoneData.blocked||!message||message.length>2000)return;
    phoneBusy=true;renderPhone();byId("phone-status").textContent="Персонаж отвечает…";
    try{
      const response=await cityFetch("/city-phone-message",{method:"POST",headers:{...cityAuthHeaders(),"Content-Type":"application/json"},body:JSON.stringify({callId:d.callId,message,lastId:d.lastId}),cache:"no-store"});
      if(!response.ok&&response.status!==409)throw Error(String(response.status));
      const result=await response.json();
      if(result.ok)draft.value="";
      phoneBusy=false;await loadPhone();
      if(!phoneNeedsRefresh)byId("phone-status").textContent=result.ok?"Ответ получен.":"Разговор изменился. Проверь сообщения перед отправкой.";
    }catch{
      // The write may have succeeded before a network failure. Never retry automatically.
      draft.value="";phoneBusy=false;phoneNeedsRefresh=true;renderPhone();
      byId("phone-status").textContent="Отправка не подтверждена. Обнови разговор и проверь переписку.";
    }
  }
  byId("dialogue-draft").addEventListener("input",()=>{
    const draft=byId("dialogue-draft"),d=phoneData?.dialogue;
    byId("dialogue-send").disabled=!d||d.handoff||phoneBusy||phoneNeedsRefresh||phoneData.blocked||!String(draft.value||"").trim();
  });
  byId("dialogue-send").addEventListener("click",sendDialogue);
  byId("callback-speak").addEventListener("click",()=>{
    if(!phoneData?.dialogue?.callback)return;
    const words=phoneData.dialogue.messages.find(message=>message.speaker==="character")?.text;
    if(!words||!window.speechSynthesis||typeof window.SpeechSynthesisUtterance!=="function")return;
    try{
      const utterance=new window.SpeechSynthesisUtterance(words);
      utterance.lang="ru-RU";
      const voice=window.speechSynthesis.getVoices().find(v=>v.localService&&/^ru(?:-|$)/i.test(v.lang));
      if(!voice){byId("phone-status").textContent="Русская озвучка на этом устройстве недоступна. Повод виден в переписке.";return;}
      utterance.voice=voice;
      window.speechSynthesis.cancel();window.speechSynthesis.speak(utterance);
    }catch{byId("phone-status").textContent="Не удалось озвучить. Повод виден в переписке.";}
  });
  async function loadPhone({quiet=false}={}){
    if(!hasCityIdentity()||phoneBusy||quiet&&(phoneQuietPending||phoneNeedsRefresh))return;
    if(quiet)phoneQuietPending=true;
    const version=++phoneVersion;
    if(!quiet){phoneNeedsRefresh=true;renderPhone();byId("phone-status").textContent="Обновление…";}
    try{
      const response=await cityFetch("/city-phone",{headers:{...cityAuthHeaders()},cache:"no-store"});
      if(!response.ok)throw Error(String(response.status));
      const result=await response.json();if(version!==phoneVersion)return;
      phoneData=result;phoneNeedsRefresh=false;renderPhone();
      byId("phone-status").textContent=result.blocked?"Заверши текущую настройку или дождись ответа истории.":"Готов к звонкам";
    }catch{if(!quiet&&version===phoneVersion)byId("phone-status").textContent="Не удалось обновить телефон. Нажми обновление.";}
    finally{if(quiet)phoneQuietPending=false;}
  }
  function checkIncomingCityCall(){
    if(document.hidden||!hasCityIdentity()||data?.storyActive||data?.callActive||
      transcriptData?.active&&activeTab==="stories-tab"||phoneData?.live.some(c=>c.status==="active"))return;
    void loadPhone({quiet:true});
  }
  window.setInterval(checkIncomingCityCall,8_000);
  document.addEventListener?.("visibilitychange",()=>{renderMissedCalls();renderIncomingCall();checkIncomingCityCall();});
  async function performPhone(action,id){
    if(phoneBusy||phoneNeedsRefresh||!phoneData||phoneData.blocked||!hasCityIdentity())return;
    phoneBusy=true;renderPhone();byId("phone-status").textContent="Выполняется действие…";
    try{
      const response=await cityFetch("/city-phone-action",{method:"POST",headers:{...cityAuthHeaders(),"X-Phone-Action":action,"X-Phone-Id":id},cache:"no-store"});
      if(!response.ok&&response.status!==409)throw Error(String(response.status));
      const result=await response.json();phoneBusy=false;
      await loadPhone();
      const reasonText={callback_already_returned:"Ты уже перезвонил на этот вызов.",phone_not_ready:"Телефон запускается. Попробуй чуть позже.",finish_setup:"Сначала заверши настройку.",story_reply_pending:"Дождись ответа в сцене и попробуй снова.",exit_car:"Сначала выйди из машины.",contact_unavailable:"Этот контакт сейчас недоступен для звонка.",answer_incoming:"Ответь на входящий звонок или отклони его.",call_active:"Сначала заверши текущий звонок.",phone_state_unavailable:"Не удалось проверить состояние телефона. Обнови его.",call_not_started:"Новый звонок не начался. Попробуй ещё раз."};
      if(!phoneNeedsRefresh)byId("phone-status").textContent=result.ok?"Состояние звонка обновлено.":Object.hasOwn(reasonText,result.reason)?reasonText[result.reason]:"Действие недоступно. Проверь состояние звонка.";
      return result.ok===true;
    }catch{
      phoneBusy=false;phoneNeedsRefresh=true;renderPhone();
      byId("phone-status").textContent="Результат не подтверждён. Обнови телефон перед повтором.";
      if(ringDialog.open){phoneNeedsRefresh=false;void loadPhone({quiet:true});}
      return false;
    }
  }
  // The commerce screen is lazily loaded and does not participate in phone or story polling.
  let commerceState=null,commerceBusy=false,commerceNeedsRefresh=false,commerceOpen=false,commerceRequest=null;
  let commerceView="bank",commerceShop="",commerceOperation=null,businessStoryId=null;
  const commerceCart=new Map();
  const commerceFamilyLimit=1000000;
  const commerceList=value=>Array.isArray(value)?value:[];
  const commerceCredit=value=>new Intl.NumberFormat("ru-RU").format(Number.isSafeInteger(value)?value:0)+" ₵";
  const commerceStock=id=>commerceList(commerceState?.catalog).find(x=>x.id===id);
  const commerceContact=id=>commerceList(commerceState?.contacts).find(x=>x.id===id)?.name||"Персонаж";
  const isBusinessOp=action=>["buy_business","business_role","business_staff","bank_investment","bank_public_statement"].includes(action);
  const cityHomeForBusiness=id=>["home","homehall","homeliving","homekitchen","homebedroom","homebathroom","hometoilet","homebalcony"].includes(id);
  const businessSceneAllowed=()=>Boolean(businessStoryId&&transcriptData?.id===businessStoryId&&transcriptData.active&&
    !transcriptData.blocked&&!transcriptData.pendingTurnId&&!storyBusy&&!transcriptSending&&cityHomeForBusiness(transcriptData.stage?.id));
  const allowCommerceOp=(action,payload)=>isOrderReceipt(action,payload)||isBusinessOp(action)&&businessSceneAllowed();
  const businessAtHome=()=>cityHomeForBusiness(commerceState?.locationId??data?.currentId);
  const isOrderReceipt=(action,payload)=>action==="item"&&payload?.kind==="receive";
  const commerceLock=(allowDuringStory=false)=>commerceBusy||commerceNeedsRefresh||phoneBusy||phoneNeedsRefresh||
    Boolean(phoneData?.live.some(x=>x.status==="active"||x.status==="ringing"))||Boolean(commerceState?.blocked||phoneData?.blocked)||
    Boolean((!allowDuringStory&&data?.storyActive)||data?.callActive||data?.carOccupied||data?.cityTime?.pending);
  const commerceStores={online_market:"Онлайн-маркет",online_intimate:"Личные товары 18+",online_auto:"Автосалон",online_property:"Недвижимость"};
  const commerceStoreLabel=id=>id===commerceState?.locationId?"Здесь: "+(data?.locations?.find(l=>l.id===id)?.name||"текущая локация"):commerceStores[id]||"Городская точка";
  const commerceStatuses={pending:"Ожидает решения",expired:"Истёк",paid:"Оплачен",declined:"Отклонён",
    packing:"Собирается",in_transit:"В пути",ready:"Готов к получению",received:"Получен",cancelled:"Отозван",offered:"Ожидает ответа",accepted:"Принят"};
  const commerceFailures={story_choice_unavailable:"Этот вариант уже недоступен. Обнови сюжеты и проверь состояние.",bank_case_unavailable:"Этот ход пока недоступен. Обнови дело и проверь условия.",bank_offer_office_only:"Встреча проходит в кабинете Максима в бизнес-центре.",bank_sale_not_yet_open:"Дождись публикации мэрии об условиях и причинах продажи.",bank_talk_to_sofia:"Сначала обсуди покупку с Софией дома.",city_sponsorship_suspended:"Новые взносы Макса в муниципальные проекты приостановлены.",business_home_only:"Управление бизнесом доступно только дома.",business_unavailable:"Бизнес или кадровое действие сейчас недоступны.",business_owned:"Этот бизнес уже принадлежит Максу.",gift_recipient_not_here:"Для передачи ключей получатель должен быть здесь.",car_gift_unavailable:"Машина занята, уже предложена или больше не принадлежит Максу.",stale_revision:"Данные изменились. Проверь баланс и операцию ещё раз.",world_busy:"Покупки недоступны во время истории, звонка или перемотки.",write_not_confirmed:"Запись не подтверждена. Проверь журнал перед повтором.",insufficient_funds:"Не хватает игровых денег.",price_or_availability_changed:"Цена или доступность изменились.",request_unavailable:"Этот запрос уже закрыт или истёк.",requester_not_present:"Получатель больше не находится в этой локации.",invalid_cart:"Проверь товары, количество и магазин.",participant_unavailable:"Получатель сейчас недоступен."};
  function commerceButton(label,action,disabled=false,cls="secondary"){
    const node=element("button",label,cls);
    node.disabled=Boolean(disabled);
    node.addEventListener("click",action);
    return node;
  }
  function commerceNumber(value,max,label){
    const node=element("input");
    node.type="number";node.inputMode="numeric";node.min="0";node.max=String(max);node.step="1";
    node.value=String(value);node.setAttribute("aria-label",label);return node;
  }
  function commerceOptions(items,label){
    const node=element("select");node.setAttribute("aria-label",label);
    for(const [id,name] of items){
      const option=element("option",name);option.value=id;node.append(option);
    }
    node.value=items[0]?.[0]||"";
    return node;
  }
  function commerceField(label,control){
    const row=element("label",label,"commerce-field");row.append(control);return row;
  }
  const illustratedGiftSkus=new Set(${JSON.stringify(Object.keys(cityGiftArt))});
  function commerceRow(title,detail,sku){
    const row=element("div","","commerce-row");
    let heading=row;
    if(illustratedGiftSkus.has(sku)){
      const line=element("div","","commerce-gift-heading"),thumb=element("span",null,"commerce-gift-thumb");
      thumb.setAttribute("data-gift-art",sku);thumb.setAttribute("aria-hidden","true");
      heading=element("div");line.append(thumb,heading);row.append(line);
    }
    heading.append(element("strong",title));
    if(detail)heading.append(element("small",detail,"muted"));
    return row;
  }
  const quickGiftDialog=byId("city-quick-gift"),quickGiftStatus=byId("city-quick-gift-status");
  let quickGiftSession=null;
  function quickGiftTrigger(id){
    return commerceButton("Подарить подарок",()=>void openQuickGift([id]),false,"secondary quick-gift-trigger");
  }
  async function openQuickGift(ids,conversation=null){
    if(quickGiftDialog.open||!data?.commerceAvailable||!hasCityIdentity())return;
    const people=ids.filter(id=>typeof id==="string"&&id.length>0);
    if(!people.length)return;
    const session={ids:new Set(people),recipientId:people.length===1?people[0]:"",ready:false,posting:false,quote:null,conversation};
    quickGiftSession=session;
    byId("city-quick-gift-list").replaceChildren();
    byId("city-quick-gift-recipient").replaceChildren();
    quickGiftStatus.textContent="Проверяем подарки Макса…";
    quickGiftDialog.showModal();
    session.ready=await loadCommerce();
    if(quickGiftSession===session&&quickGiftDialog.open){
      quickGiftStatus.textContent=session.ready?"":"Не удалось получить список подарков. Закрой окно и попробуй снова.";
      renderQuickGift(session);
    }
  }
  function quickGiftItems(s,live,recipientId){
    const inventory=s.inventory||{};
    return commerceList(inventory.items).filter(item=>{
      const product=commerceStock(item.sku);
      return Boolean(product&&item.placement==="carried"&&(item.remaining??item.quantity)===item.quantity&&
        !commerceList(product.locations).some(x=>["online_intimate","stripclub"].includes(x))&&
        !commerceList(inventory.gifts).some(g=>g.itemId===item.id&&g.status==="pending"&&
          !(live&&item.sku!==coastVoucher&&g.toId===recipientId)));
    });
  }
  function renderQuickGift(session){
    if(quickGiftSession!==session||!quickGiftDialog.open)return;
    const list=byId("city-quick-gift-list"),to=byId("city-quick-gift-recipient"),s=commerceState;
    list.replaceChildren();to.replaceChildren();
    if(!session.ready||!s)return;
    const allowed=commerceList(s.contacts).filter(c=>session.ids.has(c.id));
    if(!allowed.length){quickGiftStatus.textContent="Получатель недоступен.";return;}
    const who=allowed.find(c=>c.id===session.recipientId)||allowed[0];
    session.recipientId=who.id;
    if(allowed.length===1)to.append(element("p","Для: "+who.name));
    else{
      const selector=commerceOptions(allowed.map(c=>[c.id,c.name]),"Получатель подарка");
      selector.value=who.id;selector.disabled=session.posting;
      selector.addEventListener("change",()=>{session.recipientId=selector.value;session.quote=null;renderQuickGift(session);});
      to.append(commerceField("Получатель",selector));
    }
    const blocked=session.posting||commerceBusy||commerceNeedsRefresh||Boolean(data?.carOccupied||data?.cityTime?.pending);
    const live=who.id===sofiaId?session.conversation:null;
    if(session.quote){
      list.append(element("p",session.quote.payload.conversationId?"Вручить Софии «"+session.quote.name+"» прямо в разговоре?":"Предложить «"+session.quote.name+"» персонажу «"+who.name+"»? Подарок перейдёт только после принятия."),
        commerceButton("Подтвердить подарок",()=>void commitQuickGift(session),blocked,"primary"),
        commerceButton("Отмена",()=>{session.quote=null;renderQuickGift(session);},session.posting));
      return;
    }
    const eligible=quickGiftItems(s,live,who.id);
    const cars=commerceList(s.inventory?.assets).filter(a=>a.kind==="car"&&!commerceList(s.inventory?.assetGifts).some(g=>g.assetId===a.id&&g.status==="pending"));
    const phoneBlocksKeys=data?.callActive||phoneData?.live.some(c=>c.status==="active"||c.status==="ringing");
    const handKeysHere=!phoneBlocksKeys&&live?.type==="story"&&who.canHandKeysAtHome===true&&
      (transcriptData?.id===live.id?transcriptData.title==="Разговор дома — София":npcOpening?.storyId===live.id&&npcOpening.active);
    const vehicleAllowed=handKeysHere||who.canReceiveKeys===true&&!data?.storyActive&&!transcriptData?.active&&!phoneBlocksKeys;
    for(const i of eligible){
      const name=commerceStock(i.sku).name;
      const alreadyOffered=commerceList(s.inventory?.gifts).some(g=>g.itemId===i.id&&g.status==="pending"&&g.toId===who.id);
      const handNow=live&&i.sku!==coastVoucher;
      const row=commerceRow(name,alreadyOffered?"Уже предложен, можно вручить сейчас":"Из вещей Макса",i.sku);
      row.append(commerceButton(alreadyOffered?"Вручить сейчас":"Выбрать",()=>{
        const conversation=handNow?{conversationType:live.type,conversationId:live.id}:{};
        session.quote={name,action:"item",payload:{kind:"offer_gift",itemId:i.id,recipientId:who.id,...conversation},revision:s.revision};
        quickGiftStatus.textContent="";renderQuickGift(session);
      },blocked));
      list.append(row);
    }
    for(const car of cars){
      const row=commerceRow(car.name,vehicleAllowed?"Передача ключей":"Для ключей нужна личная встреча. В разговоре с Софией дома их можно вручить сразу.",car.sku);
      if(vehicleAllowed)row.append(commerceButton("Выбрать ключи",()=>{session.quote={name:car.name,action:"car_gift",payload:{kind:"offer",assetId:car.id,recipientId:who.id,...(handKeysHere?{conversationType:live.type,conversationId:live.id}:{})},revision:s.revision};quickGiftStatus.textContent="";renderQuickGift(session);},blocked));
      list.append(row);
    }
    if(!eligible.length&&!cars.length)list.append(element("p","Подходящих вещей нет. Купленные и полученные подарки появятся здесь.","muted"));
  }
  async function commitQuickGift(session){
    const op=session.quote;
    if(!op||quickGiftSession!==session||!quickGiftDialog.open||session.posting||commerceBusy||commerceNeedsRefresh||!hasCityIdentity())return;
    if(op.revision!==commerceState?.revision){session.quote=null;session.ready=await loadCommerce();quickGiftStatus.textContent="Список обновился. Выбери подарок заново.";renderQuickGift(session);return;}
    session.posting=true;commerceBusy=true;quickGiftStatus.textContent="Сохраняем предложение…";renderQuickGift(session);
    let reaction=null,note="Результат не подтверждён. Проверь список подарков, не отправляй повторно вслепую.";
    try{
      const response=await cityFetch("/city-commerce-action",{method:"POST",headers:{...cityAuthHeaders(),"Content-Type":"application/json"},
        body:JSON.stringify({action:op.action,revision:op.revision,payload:op.payload,...(op.storyId?{storyId:op.storyId}:{})}),cache:"no-store"});
      if(!response.ok&&response.status!==409)throw Error(String(response.status));
      const result=await response.json();
      if(result?.ok===true){
        reaction=result.giftReaction;
        note=reaction?"София приняла подарок.":"Подарок предложен. Ждём, пока персонаж его примет.";
      }else if(result?.reason==="gift_conversation_changed")note="Разговор изменился. Вернись к Софии и попробуй снова, подарок не передан.";
      else if(result?.reason==="participant_unavailable")note="Получатель сейчас недоступен. Подарок не передан.";
      else if(result?.reason==="world_busy")note="Сначала дождись ответа или завершения текущего действия. Подарок не передан.";
      else if(result?.reason!=="write_not_confirmed")note=commerceFailures[result?.reason]||"Подарок не предложен. Проверь вещи и попробуй снова.";
    }catch{}
    session.quote=null;
    try{session.ready=await loadCommerce({force:true});}
    finally{session.posting=false;commerceBusy=false;renderCommerce();}
    if(quickGiftSession===session&&quickGiftDialog.open){
      const live=session.conversation;
      if(reaction&&live?.type==="story"&&transcriptId===live.id&&transcriptData?.id===live.id){
        quickGiftDialog.close();showStoryConversation(true);
        transcriptData={...transcriptData,messages:[...transcriptData.messages,{...reaction,role:"assistant",name:"София"}]};
        renderTranscriptMessages(transcriptData);void openStoryTranscript(live.id,true);return;
      }
      if(reaction&&live?.type==="story"&&npcOpening?.storyId===live.id&&npcOpening.active){
        quickGiftDialog.close();void refreshNpcTranscript(npcOpening);return;
      }
      if(reaction&&live?.type==="call"&&phoneData?.dialogue?.callId===live.id){
        quickGiftDialog.close();
        phoneData.dialogue.messages=[...phoneData.dialogue.messages,{...reaction,speaker:"character"}];
        renderPhone();void loadPhone();return;
      }
      quickGiftStatus.textContent=reaction?note+" "+reaction.text:note;renderQuickGift(session);
    }
  }
  byId("city-quick-gift-close").addEventListener("click",()=>{if(!quickGiftSession?.posting)quickGiftDialog.close();});
  quickGiftDialog.addEventListener("cancel",event=>{if(quickGiftSession?.posting)event.preventDefault();});
  quickGiftDialog.addEventListener("close",()=>{quickGiftSession=null;});
  byId("profile-quick-gift").addEventListener("click",()=>void openQuickGift([profileId]));
  byId("city-room-gift").addEventListener("click",()=>{
    if(npcOpening?.active&&npcOpening.storyId)void openQuickGift([npcOpening.characterId],{type:"story",id:npcOpening.storyId});
    else void openQuickGift(confirmedCast().map(p=>p.characterId));
  });
  byId("story-quick-gift").addEventListener("click",()=>{
    if(transcriptData?.active)void openQuickGift(transcriptData.participants.map(p=>p.characterId),{type:"story",id:transcriptData.id});
  });
  byId("call-quick-gift").addEventListener("click",()=>{
    const active=phoneData?.live.find(c=>c.status==="active");
    if(active)void openQuickGift([active.characterId],phoneData.dialogue?.handoff?null:{type:"call",id:active.id});
  });
  function syncCommerceVisibility(){
    const occupied=phoneData?.live.some(x=>x.status==="active"||x.status==="ringing");
    byId("commerce-panel").hidden=!commerceState||Boolean(occupied);
    const available=data?.commerceAvailable===true||Boolean(commerceState);
    for(const id of ["city-wallet-open","city-keys-open","settings-bank-open","city-business-open","city-bank-case-open"])byId(id).hidden=!available;
    byId("city-bank-status").textContent=occupied?"Банк недоступен во время звонка.":!commerceState?"Игровой банк временно недоступен.":"";
    byId("commerce-body").hidden=!commerceOpen;
    byId("commerce-toggle").setAttribute("aria-expanded",String(commerceOpen));
    byId("commerce-toggle").textContent=commerceOpen?"Свернуть":"Открыть";
    const note=byId("commerce-block");
    note.hidden=!commerceOpen||!commerceLock(commerceView==="business"&&businessSceneAllowed());
    note.textContent=commerceNeedsRefresh?"Сначала обнови кошелёк.":commerceBusy?"Проверяем операцию…":
      !commerceLock(true)?"Во время истории можно забрать готовый заказ. Покупки и переводы пока недоступны.":"Операции временно недоступны.";
  }
  function restoreCommerceInputs(){
    commerceOperation=null;
    commerceCart.clear();
    commerceShop="";
  }
  async function loadCommerce({force=false,notice=""}={}){
    if(!hasCityIdentity())return false;
    if(commerceRequest&&!force)return commerceRequest;
    if(commerceBusy&&!force)return false;
    if(commerceState&&!commerceBusy){commerceNeedsRefresh=true;renderCommerce();}
    const pending=(async()=>{
      try{
        const response=await cityFetch("/city-commerce",{headers:{...cityAuthHeaders()},cache:"no-store"});
        if(response.status===404){commerceState=null;commerceOpen=false;restoreCommerceInputs();return false;}
        if(!response.ok)throw Error(String(response.status));
        const result=await response.json();
        if(!result?.ok||!result.state?.wallet||!Number.isSafeInteger(result.state.revision))throw Error("invalid state");
        if(commerceState&&commerceState.revision!==result.state.revision)restoreCommerceInputs();
        commerceState=result.state;commerceNeedsRefresh=false;
        if(notice)byId("commerce-status").textContent=notice;
        return true;
      }catch{
        commerceNeedsRefresh=true;
        if(commerceState)byId("commerce-status").textContent=notice||"Не удалось обновить кошелёк. Проверь соединение.";
        return false;
      }finally{
        renderCommerce();
      }
    })();
    commerceRequest=pending;
    try{return await pending;}finally{if(commerceRequest===pending)commerceRequest=null;}
  }
  function quoteCommerce(action,payload,question){
    if(!commerceState||commerceLock(allowCommerceOp(action,payload))||commerceOperation||isBusinessOp(action)&&!businessAtHome())return;
    commerceOperation={action,payload,question,revision:commerceState.revision,...(isBusinessOp(action)&&businessSceneAllowed()?{storyId:businessStoryId}:{})};
    byId("commerce-status").textContent="";
    renderCommerce();
  }
  async function commitCommerce(){
    const op=commerceOperation;
    if(!op||commerceLock(allowCommerceOp(op.action,op.payload))||activeTab!=="bank-tab"||!hasCityIdentity()||
      isBusinessOp(op.action)&&(!businessAtHome()||op.storyId&&!businessSceneAllowed()))return;
    if(op.revision!==commerceState.revision){commerceOperation=null;await loadCommerce();return;}
    commerceOperation=null;commerceBusy=true;renderCommerce();
    byId("commerce-status").textContent="Сохраняем игровую операцию…";
    let notice="",unknown=false;
    try{
      const response=await cityFetch("/city-commerce-action",{method:"POST",headers:{...cityAuthHeaders(),"Content-Type":"application/json"},
        body:JSON.stringify({action:op.action,revision:op.revision,payload:op.payload,...(op.storyId?{storyId:op.storyId}:{})}),cache:"no-store"});
      if(!response.ok&&response.status!==409)throw Error(String(response.status));
      const result=await response.json();
      if(result?.ok===true){
        notice=isOrderReceipt(op.action,op.payload)?"Заказ получен. Ищи его во «Вещах Макса».":"Операция сохранена.";
        if(!isOrderReceipt(op.action,op.payload))commerceCart.clear();
      }else if(result?.ok===false){
        notice=commerceFailures[result.reason]||"Операция отклонена. Проверь условия.";
        unknown=result.reason==="write_not_confirmed";
      }else throw Error("invalid result");
    }catch{unknown=true;}
    if(unknown){commerceNeedsRefresh=true;notice="Результат не подтверждён. Проверь журнал перед новой операцией.";restoreCommerceInputs();}
    // Always reconcile with the server; never automatically resend a POST.
    await loadCommerce({force:true,notice});
    commerceBusy=false;renderCommerce();
  }
  function renderCommerce(){
    syncCommerceVisibility();
    if(!commerceState||!commerceOpen)return;
    const panel=byId("commerce-content"),nav=byId("commerce-nav"),check=byId("commerce-confirm");
    panel.replaceChildren();
    nav.replaceChildren();
    check.replaceChildren();
    check.hidden=!commerceOperation;
    const lock=commerceLock(commerceView==="business"&&businessSceneAllowed()),disabled=lock||Boolean(commerceOperation),s=commerceState;
    for(const [id,label] of [["bank","Банк"],["shop","Магазины"],["business","Бизнес"],["case","Сюжеты"],["requests","Желания"],["projects","Проекты"],["items","Вещи"],["keys","Ключи"],["family","Семья"]]){
      if(businessStoryId&&id!=="business")continue;
      const b=commerceButton(label,()=>{commerceView=id;commerceOperation=null;renderCommerce();},commerceBusy);
      b.setAttribute("aria-pressed",String(commerceView===id));nav.append(b);
    }
    if(commerceOperation){
      check.append(element("strong",commerceOperation.question),commerceButton("Подтвердить",commitCommerce,commerceLock(allowCommerceOp(commerceOperation.action,commerceOperation.payload)),"primary"),
        commerceButton("Отмена",()=>{commerceOperation=null;renderCommerce();}));
    }
    if(commerceView==="bank"){
      panel.append(commerceRow("Кошелёк Макса",null),element("p",commerceCredit(s.wallet.balance),"commerce-balance"));
      if(s.sponsorship?.projects>0){
        panel.append(commerceRow(s.sponsorship.title,"Поддержано проектов: "+s.sponsorship.projects),
          commerceRow("Узнаваемость Макса: "+s.sponsorship.recognition+" / 100","Общественное уважение: "+s.sponsorship.respect+" / 100"));
      }
      if(!s.wallet.imbaEnabled)panel.append(commerceButton("Включить игровой режим «Имба»",()=>quoteCommerce("imba",{},"Однократно добавить 100 000 000 ₵ на игровой счёт Макса?"),disabled));
      const contacts=commerceList(s.contacts);
      if(contacts.length){
        const recipient=commerceOptions(contacts.map(c=>[c.id,c.name]),"Получатель перевода"),amount=commerceNumber(0,Number.MAX_SAFE_INTEGER,"Сумма перевода");
        const row=element("div","","commerce-controls");
        recipient.disabled=amount.disabled=disabled;
        row.append(commerceField("Получатель",recipient),commerceField("Сумма, ₵",amount),commerceButton("Проверить перевод",()=>{
          const sum=Number(amount.value);
          if(!Number.isSafeInteger(sum)||sum<1||sum>s.wallet.balance||!contacts.some(c=>c.id===recipient.value)){
            byId("commerce-status").textContent="Укажи получателя и целую сумму в пределах баланса.";return;
          }
          quoteCommerce(Array.isArray(s.instantGifts)&&/^[a-f0-9-]{36}$/u.test(recipient.value)?"chat_transfer":"transfer",{recipientId:recipient.value,amount:sum},"Перевести "+commerceCredit(sum)+"? Получатель: "+commerceContact(recipient.value)+".");
        },disabled));panel.append(row);
      }
      panel.append(element("h3","Последние операции"));
      const journal=commerceList(s.wallet.journal).slice(-12).reverse();
      for(const row of journal){
        const plus=["capital","income","interest","business_income","transfer_in"].includes(row.kind);
        const names={capital:"Пополнение",income:"Доход",business_income:"Прибыль бизнеса",interest:"Проценты на остаток",transfer_in:"Входящий перевод",transfer_out:"Перевод",purchase:"Покупка",purchase_cart:"Покупка",taxi:"Такси",project_grant:"Поддержка проекта",business_purchase:"Покупка бизнеса",bank_investment:"Вложение в капитал банка",foundation_endowment:"Взнос в фонд"};
        const who=row.counterpartyId||row.beneficiaryId||(row.recipientId!==s.playerId?row.recipientId:null);
        const business=commerceList(s.businesses).find(b=>b.id===row.listingId);
        const receipt=commerceRow((names[row.kind]||"Операция")+(business?" · "+business.name:who?" · "+commerceContact(who):""),(plus?"+":"−")+commerceCredit(row.amount));
        const lines=row.kind==="purchase"?[{sku:row.category,quantity:1}]:commerceList(row.lines);
        for(const line of lines){
          const product=commerceStock(line.sku);
          if(product)receipt.append(element("small",product.name+" × "+line.quantity));
        }
        panel.append(receipt);
      }
      if(!journal.length)panel.append(element("p","Операций пока нет.","muted"));
    }else if(commerceView==="case"){
      const season=s.citySeason;
      if(season){
        const episode=season.episode;
        const row=commerceRow(episode?episode.title:"Истории Новоленда",
          episode?episode.speaker+" · "+(season.done+1)+" / "+season.total:season.done+" / "+season.total);
        if(episode){
          row.append(element("p",episode.text));
          for(const choice of commerceList(episode.choices))
            row.append(commerceButton(choice.title,()=>quoteCommerce("city_episode",
              {episodeId:episode.id,choice:choice.id},choice.title+"? Деньги не списываются."),disabled));
        }else row.append(element("p",season.finished?"Все эпизоды завершены.":"Следующий эпизод откроется позже по игровому времени."));
        if(season.last){
          const last=document.createElement("details");
          last.append(element("summary","Предыдущий эпизод: "+season.last.title),element("p",season.last.text));
          row.append(last);
        }
        panel.append(row);
      }
      for(const story of commerceList(s.businessStories)){
        const row=commerceRow(story.title,null);
        row.append(element("p",story.text));
        for(const option of commerceList(story.choices)){
          const amount=option.amount;
          const title=option.title+(amount?" · "+commerceCredit(amount):"");
          row.append(commerceButton(title,()=>quoteCommerce("business_story",{kind:option.kind,...(amount?{amount}:{})},
            option.note+(amount?" С личного счёта Макса спишется "+commerceCredit(amount)+".":"")),disabled||!!amount&&amount>s.wallet.balance));
        }
        panel.append(row);
      }
      const file=s.bankBetrayalCase;
      if(!file){panel.append(element("p","Пока нет материалов закрытого дела.","muted"));return;}
      const row=commerceRow(file.title,file.step?"Сцена "+file.step+" · эксперимент":"Отдельная ветка Новоленда");
      row.append(element("p",file.text));
      if(file.finding)row.append(element("p","Установлено следствием: "+file.finding));
      if(file.sofia)row.append(element("p","София: "+file.sofia));
      if(file.support){
        const person=file.support;
        row.append(element("p",person.name+", "+person.age+" · "+person.profession));
        if(person.portrait===${JSON.stringify(cityLeraPortraitPath)}){
          const portrait=document.createElement("img");
          portrait.src=person.portrait;portrait.alt="Валерия Серебрякова";portrait.loading="lazy";
          portrait.style.cssText="display:block;width:min(100%,220px);height:auto;margin:8px 0;border-radius:12px";
          row.append(portrait);
        }
        row.append(element("p",person.note,"muted"));
        if(person.relationship)row.append(element("p",person.relationship==="romance"?"Начало отношений":"Дружба"));
      }
      for(const choice of commerceList(file.choices)){
        const controls=element("div","","commerce-field");
        controls.append(commerceButton(choice.title,()=>quoteCommerce("bank_betrayal_case",{kind:choice.kind},choice.note||choice.title+"?"),disabled||!choice.available));
        if(choice.note)controls.append(element("small",choice.note,"muted"));
        row.append(controls);
      }
      panel.append(row);
    }else if(commerceView==="business"){
      const businessDisabled=disabled||!businessAtHome();
      if(!businessAtHome())panel.append(element("p","Покупки, подарки и кадровые решения доступны только дома.","muted"));
      const city=s.municipalBudget;
      const guest=s.bankInvitation;
      if(guest){
        const row=commerceRow(guest.stage==="invited"?"Деловое приглашение":"Предложение о вложениях",guest.agent);
        if(guest.line)row.append(element("p",guest.line));
        if(guest.note)row.append(element("p",guest.note,"muted"));
        if(guest.stage==="invited"||guest.stage==="met"){
          const office=s.locationId===guest.office;
          if(!office)row.append(element("p","Деловой квартал → Бизнес-центр → Кабинет Макса","muted"));
          if(guest.stage==="invited")row.append(commerceButton("Начать встречу",()=>quoteCommerce("granov_bank_offer",{kind:"meet"},"Принять Вадима Ренцова в кабинете? Это только разговор, без сделки и списаний."),disabled||!office));
          else row.append(commerceButton("Запросить документы",()=>quoteCommerce("granov_bank_offer",{kind:"documents"},"Попросить письменное предложение? Это не согласие на вложения."),disabled||!office),
            commerceButton("Отказаться",()=>quoteCommerce("granov_bank_offer",{kind:"decline"},"Отказаться от предложения Ренцова? Деньги не будут приняты."),disabled||!office));
        }
        panel.append(row);
      }
      if(city){
        panel.append(commerceRow("Бюджет города",commerceCredit(city.available)));
        if(city.bailout>0)panel.append(commerceRow("Помощь банку из бюджета","−"+commerceCredit(city.bailout)));
        if(city.bankClients)panel.append(commerceRow("Вкладчики городского банка",new Intl.NumberFormat("ru-RU").format(city.bankClients)+" жителей"));
        if(city.saleIncome>0)panel.append(commerceRow("Поступление от продажи банка","+"+commerceCredit(city.saleIncome)));
        else if(city.shortfall>0)panel.append(commerceRow("Не хватает на запланированные расходы",commerceCredit(city.shortfall)));
        if(city.electionAt)panel.append(commerceRow(city.result?"Итог выборов":"Следующие выборы мэра",
          city.result?city.result.winnerName:vacationDate(city.electionAt)));
        if(city.administration){
          panel.append(commerceRow("Новые муниципальные взносы Макса","Приостановлены"));
          for(const project of commerceList(city.administration.projects))
            panel.append(commerceRow(project.title,project.status==="deferred"?"Отложен: нет бюджета":"Бюджет зарезервирован"));
          if(city.administration.stage==="failed")panel.append(commerceRow("Итоги программы мэра","Не выполнена"));
        }
        if(city.result?.tally){
          const t=city.result.tally,n=new Intl.NumberFormat("ru-RU");
          panel.append(commerceRow("Явка: "+n.format(t.turnout)+"%","Проголосовали "+n.format(t.ballots)+" из "+n.format(t.eligible)));
        }else if(city.electorate&&!city.result)panel.append(commerceRow("Избиратели",new Intl.NumberFormat("ru-RU").format(city.electorate)));
        if(city.forecast)panel.append(commerceRow("Поддержка действующего мэра: "+city.forecast.support+"%","Это оценка, а не итог голосования."));
        if(city.mood)panel.append(commerceRow("Настроение города",city.mood.label));
        if(city.publicResponse?.quote){
          const q=city.publicResponse.quote;
          panel.append(commerceButton("Сделать заявление о банке",()=>quoteCommerce("bank_public_statement",{kind:q.kind},
            "Опубликовать от имени Максима в «Новостях Новоленда»? «"+q.text+"»"),businessDisabled));
        }else if(city.publicResponse?.statement)panel.append(commerceRow("Заявление Максима","Опубликовано в новостях"));
      }
      panel.append(element("h3","Готовый бизнес"),element("p","Чистая прибыль поступает владельцу. Управляющий ведёт заведение, но не получает права на бизнес.","muted"));
      for(const b of commerceList(s.businesses).sort((a,b)=>Number(!!b.owned)-Number(!!a.owned))){
        const row=commerceRow(b.name,b.owned?(b.owned.transferred?(b.owned.recipientId?"Подарено: "+commerceContact(b.owned.recipientId):"Передано Софии"):"В собственности Макса"):b.available?commerceCredit(b.price):"Не продаётся");
        row.append(element("p",b.details,"muted"));
        if(b.id==="bank"&&city?.seller)row.append(element("p",(city.bankStage==="deficit"?"Собственник: ":"Собственник и продавец: ")+city.seller+
          (city.bailout&&city.recoveryCapital?". Для восстановления отдельно потребуется "+commerceCredit(city.recoveryCapital)+".":"."),"muted"));
        if(b.id==="bank"&&b.recovery){
          const q=b.recovery;
          row.append(element("p",q.status==="needs_capital"?"Банк ждёт вложений и не начисляет новую прибыль.":
            q.status==="recovering"?"Восстановление до "+vacationDate(q.readyAt)+". Прибыль пока не начисляется.":
            "Банк восстановлен. Новая прибыль учитывается по закрытым операционным дням.","muted"));
          if(q.canInvest)row.append(commerceButton("Вложить в банк · "+commerceCredit(q.required),()=>quoteCommerce("bank_investment",
            {amount:q.required,saleReceiptId:q.saleReceiptId},"Вложить "+commerceCredit(q.required)+
            " со счёта Макса в капитал банка? Деньги не идут в бюджет города. Восстановление займёт 7 игровых дней."),
            businessDisabled||q.required>s.wallet.balance));
        }
        if(b.owned){
          row.append(element("p","Выручка: "+commerceCredit(b.owned.gross)+" · Расходы: "+commerceCredit(b.owned.costs),"muted"));
          row.append(element("p","Зачислено: "+commerceCredit(b.owned.paid)+" · Последний день: "+commerceCredit(b.owned.lastProfit),"muted"));
          if(b.owned.balance>0)row.append(element("p","Ожидает зачисления: "+commerceCredit(b.owned.balance),"muted"));
          if(!b.owned.transferred){
            if(b.owned.managerId)row.append(element("p","Управляющий: "+commerceContact(b.owned.managerId),"muted"));
            const people=commerceList(s.businessPeople);
            if(people.length){
              const choice=commerceOptions([["","Выбрать жителя"],...people.map(p=>[p.id,p.name])],"Житель для "+b.name);
              choice.disabled=businessDisabled;
              const gift=commerceButton("Подарить бизнес",()=>{
                const who=choice.value;
                if(!people.some(p=>p.id===who))return;
                quoteCommerce("business_role",{listingId:b.id,kind:"gift",recipientId:who},
                  "Подарить «"+b.name+"»? Получатель: "+commerceContact(who)+". Этот житель станет владельцем и получит будущую прибыль."+
                    (b.recovery?.status==="needs_capital"?" Банк не приносит прибыли до восстановления; вложение потребуется отдельно.":""));
              },true);
              const assign=commerceButton(b.owned.managerId?"Сменить управляющего":"Назначить управляющим",()=>{
                const who=choice.value;
                if(!people.some(p=>p.id===who)||who===b.owned.managerId)return;
                quoteCommerce("business_role",{listingId:b.id,kind:"assign",recipientId:who},
                  "Назначить управляющим «"+b.name+"»? "+commerceContact(who)+". Бизнес и прибыль остаются у Макса.");
              },true);
              const hire=commerceButton("Нанять",()=>{
                const who=choice.value;
                if(!people.some(p=>p.id===who))return;
                quoteCommerce("business_staff",{listingId:b.id,kind:"hire",recipientId:who},
                  "Нанять сотрудника в «"+b.name+"»? "+commerceContact(who)+".");
              },true);
              choice.addEventListener("change",()=>{
                gift.disabled=businessDisabled||!choice.value;assign.disabled=businessDisabled||!choice.value||choice.value===b.owned.managerId;
                hire.disabled=gift.disabled||commerceList(b.team?.employees).some(e=>e.id===choice.value);
              });
              row.append(commerceField("Житель",choice),gift,assign,hire);
            }
            if(b.owned.managerId)row.append(commerceButton("Снять управляющего",()=>quoteCommerce("business_role",
              {listingId:b.id,kind:"remove"},"Снять управляющего «"+b.name+"»? Он останется сотрудником."),businessDisabled));
            const employees=commerceList(b.team?.employees);
            if(employees.length)row.append(element("p","Команда:","muted"));
            for(const employee of employees){
              const staff=commerceRow(commerceContact(employee.id),employee.role==="manager"?"Управляющий":"Сотрудник");
              staff.append(commerceButton("Уволить",()=>quoteCommerce("business_staff",
                {listingId:b.id,kind:"fire",recipientId:employee.id},"Уволить из «"+b.name+"»? "+commerceContact(employee.id)+"."),businessDisabled));
              row.append(staff);
            }
          }
        }else if(b.storyBlock){
          row.append(element("p",commerceFailures[b.storyBlock]||"Продажа пока недоступна.","muted"));
          if(b.storyBlock==="bank_talk_to_sofia")row.append(element("p","В разговоре наедине дома спроси: «София, как думаешь, стоит ли купить банк?»","muted"));
        }else if(b.available){
          row.append(element("p",b.id==="bank"?"Прибыль появится только после восстановления.":"Обычный день: около "+commerceCredit(b.dailyProfit)+" чистой прибыли","muted"),
            commerceButton("Купить",()=>quoteCommerce("buy_business",{listingId:b.id,price:b.price},
              "Купить «"+b.name+"» за "+commerceCredit(b.price)+" со счёта Макса?"+(b.id==="bank"?" Эта сумма поступит городу; восстановление банка оплачивается отдельно.":"")),businessDisabled||b.price>s.wallet.balance));
        }
        panel.append(row);
      }
      const sofiaStaff=commerceList(s.sofiaStaffActivity);
      if(sofiaStaff.length){
        panel.append(element("h3","Кадровые решения Софии"));
        for(const e of sofiaStaff.slice().reverse()){
          const b=commerceList(s.businesses).find(x=>x.id===e.listingId);
          const title={hire:"Наняла",fire:"Уволила",assign:"Назначила управляющим",remove:"Сняла с управления"}[e.kind];
          if(title&&b)panel.append(commerceRow(title+": "+e.workerName,b.name));
        }
      }
    }else if(commerceView==="shop"){
      const catalog=commerceList(s.catalog),online=commerceList(s.onlineStores).filter(id=>Object.hasOwn(commerceStores,id));
      const location=s.locationId;
      const storeIds=[...new Set([...((location&&catalog.some(p=>commerceList(p.locations).includes(location)))?[location]:[]),...online])];
      if(!storeIds.includes(commerceShop)){commerceShop=storeIds[0]||"";commerceCart.clear();}
      if(!commerceShop){panel.append(element("p","Магазины пока недоступны.","muted"));return;}
      const shop=commerceOptions(storeIds.map(id=>[id,commerceStoreLabel(id)]),"Магазин");shop.value=commerceShop;
      shop.disabled=disabled;
      shop.addEventListener("change",()=>{commerceShop=shop.value;commerceCart.clear();renderCommerce();});
      panel.append(commerceField("Магазин",shop));
      if(commerceShop===location)panel.append(element("p","Оплата на месте игровой валютой. Товары попадут в «Вещи», услуги сохранятся в журнале.","muted"));
      const goods=catalog.filter(p=>p.id!=="delivery"&&commerceList(p.locations).includes(commerceShop)&&Number.isSafeInteger(p.price)&&p.price>0);
      const assetStore=["online_auto","online_property"].includes(commerceShop);
      const isService=sku=>["property_service","car_service"].includes(sku);
      const available=p=>!Array.isArray(p.availableAt)||p.availableAt.includes(commerceShop);
      const kinds=[["goods","Товары"],["service","Услуги и меню"],["asset","Имущество"]];
      for(const [kind,title] of kinds){
        const products=goods.filter(p=>(p.kind||"goods")===kind);
        if(products.length)panel.append(element("h3",title));
        for(const product of products){
        const qty=commerceCart.get(product.id)||0;
        const row=commerceRow(product.name,available(product)?commerceCredit(product.price)+(kind==="goods"?" / шт.":""):"Сейчас недоступно",product.id);
        const controls=element("div","","commerce-actions");
        controls.append(commerceButton("−",()=>{if(qty>1)commerceCart.set(product.id,qty-1);else commerceCart.delete(product.id);renderCommerce();},disabled||qty===0),
          element("span",String(qty)),commerceButton("+",()=>{
            if(assetStore)commerceCart.clear();
            commerceCart.set(product.id,qty+1);renderCommerce();
          },disabled||!available(product)||qty===(assetStore||product.id===coastVoucher?1:5)||(!assetStore&&!qty&&commerceCart.size>=12)));
        row.append(controls);panel.append(row);
        }
      }
      if(!goods.length){panel.append(element("p","В этом магазине пока нет товаров.","muted"));return;}
      const lines=[...commerceCart].filter(([sku])=>goods.some(p=>p.id===sku&&available(p))).map(([sku,quantity])=>({sku,quantity}));
      const ships=["online_market","online_intimate"].includes(commerceShop);
      const fee=ships?commerceStock("delivery")?.price:0;
      const validFee=Number.isSafeInteger(fee)&&fee>=0;
      const total=validFee?lines.reduce((sum,line)=>sum+commerceStock(line.sku).price*line.quantity,fee):0;
      let eligible=[],assetSelect=null;
      if(lines.some(x=>isService(x.sku))){
        const wanted=lines[0].sku==="car_service"?"car":"property";
        eligible=commerceList(s.inventory?.assets).filter(a=>a.kind===wanted);
        assetSelect=commerceOptions(eligible.map(a=>[a.id,a.name||commerceStock(a.sku)?.name||"Имущество"]),"Имущество для обслуживания");
        assetSelect.disabled=disabled;panel.append(commerceField("Имущество",assetSelect));
      }
      if(lines.length)panel.append(commerceRow(validFee?"К оплате: "+commerceCredit(total):"Цена доставки не получена.",ships&&validFee?"В том числе доставка: "+commerceCredit(fee):null));
      panel.append(commerceButton("Проверить покупку",()=>{
        const payload={storeId:commerceShop,lines};
        if(assetSelect){
          if(!eligible.some(a=>a.id===assetSelect.value))return;
          payload.assetId=assetSelect.value;
        }
        quoteCommerce("buy",payload,"Оплатить покупку за "+commerceCredit(total)+"? Сумму проверит городской сервер.");
      },disabled||!lines.length||!validFee||total>s.wallet.balance||(assetSelect&&!eligible.length)));
    }else if(commerceView==="requests"){
      panel.append(element("h3","Просьбы об оплате"));
      const requests=commerceList(s.requests).filter(x=>x.payerId===s.playerId).slice(-12).reverse();
      for(const request of requests){
        const state=request.display_status||request.status;
        const row=commerceRow(commerceContact(request.requesterId),commerceStatuses[state]||"Статус уточняется");
        for(const line of commerceList(request.lines))row.append(element("small",(commerceStock(line.sku)?.name||"Товар")+" × "+line.quantity));
        row.append(element("strong",commerceCredit(request.total)));
        if(state==="pending"){
          const buttons=element("div","","commerce-actions");
          buttons.append(commerceButton("Оплатить",()=>quoteCommerce("pay_request",{requestId:request.id,decision:"pay"},
            "Оплатить запрос на "+commerceCredit(request.total)+" со счёта Макса?"),disabled||request.total>s.wallet.balance),
            commerceButton("Пообещать",()=>quoteCommerce("promise",{requestId:request.id},"Оставить обещание оплатить позже? Деньги сейчас не спишутся."),disabled),
            commerceButton("Отклонить",()=>quoteCommerce("pay_request",{requestId:request.id,decision:"decline"},"Отклонить этот запрос?"),disabled));
          row.append(buttons);
        }
        panel.append(row);
      }
      const personal=data?.phoneCallsOnly?commerceList(s.personalRequests).filter(r=>r.status==="pending"): [];
      for(const request of personal){
        const row=commerceRow(commerceContact(request.recipientId),request.title||request.purpose);
        row.append(element("strong",commerceCredit(request.amount)));
        const action=request.kind==="gift"?"chat_gift":"chat_transfer";
        row.append(commerceButton(request.kind==="gift"?"Купить и подарить":"Перевести",()=>quoteCommerce(action,
          {recipientId:request.recipientId,amount:request.amount,requestId:request.id,...(request.kind==="gift"?{sku:request.sku}:{})},
          "Оплатить просьбу на "+commerceCredit(request.amount)+"?"),disabled||request.amount>s.wallet.balance),
          commerceButton("Отклонить",()=>quoteCommerce("chat_decline",{recipientId:request.recipientId,requestId:request.id},
            "Отклонить эту просьбу?"),disabled));
        panel.append(row);
      }
      if(!requests.length&&!personal.length)panel.append(element("p","Нет просьб об оплате.","muted"));
    }else if(commerceView==="projects"){
      panel.append(element("h3","Проекты на поддержку"),
        element("p","Только игровые кредиты. Взнос резервируется на проект и не означает, что работы уже выполнены.","muted"));
      if(s.sponsorship?.projects>0)panel.append(commerceRow(s.sponsorship.title,"Выделено: "+commerceCredit(s.sponsorship.total)));
      const grants=commerceList(s.projectFunding).slice(-12);
      const projectStatuses={pending:"Ожидает решения",funded:"Бюджет выделен",declined:"Отклонено",expired:"Истёк"};
      for(const grant of grants){
        const row=commerceRow(grant.title,commerceContact(grant.requesterId)+(grant.role?" · "+grant.role:"")+" · "+(projectStatuses[grant.status]||"Статус уточняется"));
        row.append(element("small",grant.purpose),element("strong",commerceCredit(grant.amount)));
        if(grant.institutionId)row.append(element("small",grant.outcomeLabel?
          grant.outcomeLabel+" · взнос Макса: "+commerceCredit(grant.maxContribution)+(grant.outcomeText?" · "+grant.outcomeText:grant.remainingAmount?" · не хватает "+commerceCredit(grant.remainingAmount):""):
          "Срочность: "+grant.urgency+" · "+grant.impactIfDelayed));
        if(grant.status==="funded"&&grant.loyalty>0)row.append(element("small","Лояльность получателя за поддержку: +"+grant.loyalty));
        if(grant.status==="pending"){
          if(!data?.phoneCallsOnly)row.append(commerceButton("Открыть переписку",()=>showCityText(grant.requesterId),false));
          else{
            row.append(commerceButton("Позвонить",()=>void callCityContact(grant.requesterId),disabled),
              commerceButton("Одобрить",()=>quoteCommerce("fund_project",{requestId:grant.id,decision:"fund"},
                "Выделить "+commerceCredit(grant.amount)+" на проект «"+grant.title+"»?"),disabled||grant.amount>s.wallet.balance),
              commerceButton("Отклонить",()=>quoteCommerce("fund_project",{requestId:grant.id,decision:"decline"},
                "Отклонить заявку «"+grant.title+"»?"),disabled));
            if(grant.institutionId&&grant.amount>1){
              const partial=commerceNumber(0,grant.amount-1,"Часть суммы: "+grant.title);
              partial.disabled=disabled;
              row.append(commerceField("Часть суммы",partial),commerceButton("Оплатить часть",()=>{
                const amount=Number(partial.value);
                if(!Number.isSafeInteger(amount)||amount<1||amount>=grant.amount||amount>s.wallet.balance)return;
                quoteCommerce("fund_project",{requestId:grant.id,decision:"partial",amount},
                  "Выделить "+commerceCredit(amount)+" на проект «"+grant.title+"»?");
              },disabled));
            }
          }
        }
        panel.append(row);
      }
      if(!grants.length)panel.append(element("p",s.wallet.imbaEnabled?"Новых заявок пока нет.":"Заявки появляются, когда включён игровой режим «Имба».","muted"));
    }else if(commerceView==="items"||commerceView==="keys"){
      const inventory=s.inventory||{},contacts=commerceList(s.contacts);
      if(commerceView==="items"){
      panel.append(element("h3","Заказы"));
      const orders=commerceList(inventory.orders).slice(-10).reverse();
      for(const order of orders){
        const lines=commerceList(order.lines),firstSku=lines.length===1?lines[0].sku:null;
        const name=firstSku?commerceStock(firstSku)?.name:null;
        const row=commerceRow(name||"Заказ",commerceStatuses[order.delivery_status]||"Статус уточняется",firstSku);
        if(order.delivery_status==="ready")row.append(commerceButton("Получить",()=>quoteCommerce("item",{kind:"receive",orderId:order.id},"Получить заказ? Дополнительной оплаты нет."),commerceLock(true)||Boolean(commerceOperation)));
        panel.append(row);
      }
      if(!orders.length)panel.append(element("p","Заказов пока нет.","muted"));
      panel.append(element("h3","Вещи Макса"));
      const items=commerceList(inventory.items).slice(-20).reverse();
      for(const item of items){
        const product=commerceStock(item.sku),remaining=item.remaining??item.quantity??1;
        const row=commerceRow(product?.name||item.name||"Вещь","Количество: "+remaining,item.sku);
        const giftable=item.placement==="carried"&&remaining===item.quantity&&!commerceList(product?.locations).some(x=>["online_intimate","stripclub"].includes(x))
          &&!commerceList(inventory.gifts).some(g=>g.itemId===item.id&&g.status==="pending");
        if(contacts.length&&giftable){
          const who=commerceOptions(contacts.map(c=>[c.id,c.name]),"Получатель подарка");who.disabled=disabled;
          row.append(commerceField("Подарок для",who),commerceButton("Предложить подарок",()=>quoteCommerce("item",{kind:"offer_gift",itemId:item.id,recipientId:who.value},"Предложить подарок? Получатель: "+commerceContact(who.value)+"."),disabled));
        }
        panel.append(row);
      }
      if(!items.length)panel.append(element("p","Вещей пока нет.","muted"));
      }
      const cars=commerceList(inventory.assets).filter(a=>a.kind==="car");
      const carGifts=commerceList(inventory.assetGifts);
      if(cars.length||carGifts.length||commerceView==="keys")panel.append(element("h3","Автомобили и ключи Макса"));
      if(commerceView==="keys"&&!cars.length)panel.append(element("p","У Макса пока нет собственных автомобилей.","muted"));
      const here=contacts.filter(c=>c.canReceiveKeys===true);
      for(const car of cars){
        const gift=carGifts.find(g=>g.assetId===car.id&&g.status==="pending");
        const row=commerceRow(car.name,"Припаркован: "+(data?.locations?.find(l=>l.id===car.parkedAt)?.name||"городская парковка"),car.sku);
        if(!gift&&here.length){
          const who=commerceOptions(here.map(c=>[c.id,c.name]),"Кому передать ключи");who.disabled=disabled;
          row.append(commerceField("Кому передать ключи",who),commerceButton("Предложить ключи",()=>
            quoteCommerce("car_gift",{kind:"offer",assetId:car.id,recipientId:who.value},
              "Передать ключи: "+commerceContact(who.value)+"? Владелец изменится только после принятия."),disabled));
        }else if(!gift)row.append(element("small","Для передачи ключей нужно встретиться с получателем.","muted"));
        panel.append(row);
      }
      for(const gift of carGifts.slice().reverse().slice(0,8)){
        const row=commerceRow(gift.name+" · "+commerceContact(gift.toId),commerceStatuses[gift.status]||"Статус уточняется","car_keys");
        if(gift.fromId===s.playerId&&gift.status==="pending")row.append(commerceButton("Отозвать ключи",()=>quoteCommerce("car_gift",{kind:"cancel",giftId:gift.id},"Отозвать предложение ключей?"),disabled));
        panel.append(row);
      }
      if(commerceView==="keys")return;
      const vacations=commerceList(s.vacations);
      if(vacations.length){
        panel.append(element("h3","Поездки"));
        for(const v of vacations.slice().reverse())panel.append(commerceRow("Побережье · "+commerceContact(v.characterId),
          v.status==="away"?vacationAway(v.dueCityAt):v.status==="returned"?"Возвращение подтверждено · "+vacationDate(v.returnedCityAt):
          "Путёвка принята. Дата появится после отправления."));
      }
      panel.append(element("h3","Подарки"));
      const gifts=commerceList(inventory.gifts).slice(-10).reverse();
      for(const gift of gifts){
        const row=commerceRow(gift.toId===s.playerId?"От "+commerceContact(gift.fromId):"Для "+commerceContact(gift.toId),commerceStatuses[gift.status]||"Статус уточняется",gift.sku);
        if(gift.toId===s.playerId&&["pending","offered"].includes(gift.status)){
          row.append(commerceButton("Принять",()=>quoteCommerce("item",{kind:"accept_gift",giftId:gift.id},"Принять подарок?"),disabled),
            commerceButton("Отказаться",()=>quoteCommerce("item",{kind:"decline_gift",giftId:gift.id},"Отказаться от подарка?"),disabled));
        }
        panel.append(row);
      }
      if(!gifts.length)panel.append(element("p","Подарков пока нет.","muted"));
    }else{
      const family=s.family;
      panel.append(element("h3","Семейная карта Софии"),element("p","Это отдельное разрешение на игровые списания. Оно не включается автоматически.","muted"));
      if(!commerceList(s.contacts).some(x=>["софия","sofia"].includes(String(x.name).trim().toLocaleLowerCase("ru-RU")))){
        panel.append(element("p","Семейная карта пока недоступна.","muted"));return;
      }
      const daily=commerceNumber(family?.dailyLimit??0,commerceFamilyLimit,"Дневной лимит"),monthly=commerceNumber(family?.monthlyAllowance??0,commerceFamilyLimit,"Ежемесячное содержание");
      daily.disabled=monthly.disabled=disabled;
      panel.append(commerceRow(family?.enabled?"Карта включена":"Карта выключена",family?.enabled?"Осталось сегодня: "+commerceCredit(family.remainingToday):null),
        commerceField("Дневной лимит, ₵",daily),commerceField("Ежемесячное содержание, ₵",monthly));
      panel.append(commerceButton(family?.enabled?"Изменить лимиты":"Включить семейную карту",()=>{
        const dailyLimit=Number(daily.value),monthlyAllowance=Number(monthly.value);
        if(!Number.isSafeInteger(dailyLimit)||dailyLimit<0||dailyLimit>commerceFamilyLimit||!Number.isSafeInteger(monthlyAllowance)||monthlyAllowance<0||monthlyAllowance>commerceFamilyLimit){
          byId("commerce-status").textContent="Введи целые суммы от 0 до "+commerceCredit(commerceFamilyLimit)+".";return;
        }
        quoteCommerce("family_card",{enabled:true,dailyLimit,monthlyAllowance,expectedBankRevision:family?.revision??0},
          "Разрешить игровые покупки Софии до "+commerceCredit(dailyLimit)+" в день и содержание "+commerceCredit(monthlyAllowance)+" в месяц?");
      },disabled));
      if(family?.enabled)panel.append(commerceButton("Отключить разрешение",()=>quoteCommerce("family_card",{enabled:false,dailyLimit:0,monthlyAllowance:0,expectedBankRevision:family.revision},"Остановить автоматические игровые списания для Софии?"),disabled));
    }
  }
  function openCityBank(){
    businessStoryId=null;
    if(data?.commerceAvailable!==true&&!commerceState)return;
    bankBack=["settings-tab","phone-tab"].includes(activeTab)?activeTab:"map-tab";
    commerceView="bank";commerceOpen=true;commerceOperation=null;
    return selectTab("bank-tab");
  }
  byId("city-bank-open").addEventListener("click",()=>{if(data?.currentId==="bank")void openCityBank();});
  for(const id of ["city-wallet-open","settings-bank-open"])byId(id).addEventListener("click",openCityBank);
  byId("city-keys-open").addEventListener("click",()=>{
    if(data?.commerceAvailable!==true&&!commerceState)return;
    businessStoryId=null;bankBack="map-tab";commerceView="keys";commerceOpen=true;commerceOperation=null;
    return selectTab("bank-tab");
  });
  function openCityBusiness(storyId=null){
    if(data?.commerceAvailable!==true&&!commerceState)return;
    businessStoryId=storyId;
    bankBack=storyId?"stories-tab":activeTab==="phone-tab"?"phone-tab":"map-tab";
    commerceView="business";commerceOpen=true;commerceOperation=null;
    return selectTab("bank-tab");
  }
  byId("city-bank-case-open").addEventListener("click",()=>{
    businessStoryId=null;bankBack="map-tab";commerceView="case";commerceOpen=true;commerceOperation=null;void selectTab("bank-tab");
  });
  byId("city-business-open").addEventListener("click",()=>void openCityBusiness());
  byId("story-business-phone").addEventListener("click",()=>{
    if(transcriptData?.active&&cityHomeForBusiness(transcriptData?.stage?.id)&&!transcriptData?.blocked&&
      !transcriptData?.pendingTurnId&&!storyBusy&&!transcriptSending)void openCityBusiness(transcriptData.id);
  });
  byId("city-bank-back").addEventListener("click",()=>selectTab(bankBack));
  byId("commerce-toggle").addEventListener("click",()=>{
    if(!commerceState)return;
    commerceOpen=!commerceOpen;
    commerceOperation=null;renderCommerce();
  });
  byId("commerce-refresh").addEventListener("click",()=>{
    if(!commerceBusy){commerceOperation=null;return loadCommerce();}
  });
  let storyData=[],storyBusy=false,storyNeedsRefresh=true,storyVersion=0,storyComposer=false,storyAdultDefault=false;
  const storySelected=new Set();
  let transcriptId=null,transcriptVersion=0,transcriptData=null,transcriptSending=false,pendingSceneTravel=null;
  let storyReadWatch=null,storyReadTimer=null,storyReadFailures=0;
  function cancelStoryReadTimer(){
    if(storyReadTimer!==null){clearTimeout(storyReadTimer);storyReadTimer=null;}
  }
  function watchStoryRead(id){
    if(storyReadWatch!==id){storyReadWatch=id;storyReadFailures=0;}
  }
  function stopStoryRead(){
    cancelStoryReadTimer();storyReadWatch=null;storyReadFailures=0;
  }
  function storyReadVisible(id){
    return transcriptId===id&&activeTab==="stories-tab"&&!document.hidden;
  }
  function scheduleStoryRead(id,version){
    if(storyReadWatch!==id||!storyReadVisible(id)||storyReadFailures>5)return;
    cancelStoryReadTimer();
    storyReadTimer=setTimeout(()=>{
      storyReadTimer=null;
      if(version===transcriptVersion&&storyReadWatch===id&&storyReadVisible(id))void openStoryTranscript(id,true);
    },Math.min(15000,4000*2**storyReadFailures));
  }
  function wakeStoryRead(){
    if(storyReadWatch&&storyReadVisible(storyReadWatch)&&!storyBusy&&!transcriptSending){
      storyReadFailures=0;void openStoryTranscript(storyReadWatch,true);
    }
  }
  document.addEventListener?.("visibilitychange",()=>{
    if(document.hidden)cancelStoryReadTimer();
    else {wakeStoryRead();void checkCityUiBuild();}
  });
  window.addEventListener?.("online",wakeStoryRead);
  window.addEventListener?.("pageshow",event=>{if(event.persisted)wakeStoryRead();void checkCityUiBuild();});
  const storyDisplayChoices=new Map();
  const preferStoryChat=/(?:^|[?&])view=chat(?:&|$)/.test(window.location?.search||"");
  function fitStoryViewport(){
    const node=byId("story-transcript"),v=window.visualViewport;
    if(!node.hasAttribute?.("data-full")||!v||!node.style?.setProperty)return;
    const {width,height,offsetLeft,offsetTop}=v;
    if(![width,height,offsetLeft,offsetTop].every(Number.isFinite)||width<=0||height<=0)return;
    // A mobile viewport can remain panned after the keyboard or a browser zoom.
    // Do not trap the composer and fullscreen exit below the visible screen.
    const editing=document.activeElement===byId("story-draft")||document.activeElement===byId("story-send");
    const keyboardOpen=editing&&document.documentElement.clientHeight-height>=100&&Math.abs((v.scale??1)-1)<.05;
    const displaced=Math.abs(offsetTop)>Math.max(80,height*.2)||Math.abs(offsetLeft)>24;
    if(window.matchMedia?.("(pointer: coarse)")?.matches&&!keyboardOpen&&displaced){
      if(transcriptId)storyDisplayChoices.set(transcriptId,false);
      setStoryFullscreen(false);
      return;
    }
    for(const [name,value] of [["width",width],["height",height],["left",Math.max(0,offsetLeft)],["top",Math.max(0,offsetTop)]]){
      node.style.setProperty("--story-view-"+name,Math.floor(value)+"px");
    }
  }
  function showStoryConversation(show){
    const button=byId("story-full-chat-toggle");
    byId("story-conversation").hidden=!show;
    button.textContent=show?"Скрыть переписку":"Показать переписку";
    button.setAttribute("aria-expanded",String(show));
  }
  function setStoryFullscreen(on){
    const node=byId("story-transcript"),root=document.documentElement;
    const wasOpen=node.hasAttribute?.("data-full")===true;
    if(on){node.setAttribute("data-full","");root?.setAttribute?.("data-city-full-story","");}
    else{node.removeAttribute("data-full");root?.removeAttribute?.("data-city-full-story");if(wasOpen)showStoryConversation(true);}
    const toggle=byId("story-full-toggle");
    toggle.setAttribute("aria-pressed",String(on));
    toggle.textContent=on?"Выйти из полного экрана":"Во весь экран";
    byId("story-full-chat-toggle").hidden=!on;
    if(on)fitStoryViewport();
  }
  function syncStoryFullscreen(story){
    const offered=Boolean(story?.stage?.id);
    const toggle=byId("story-full-toggle");toggle.hidden=!offered;
    const on=offered&&activeTab==="stories-tab"&&(storyDisplayChoices.get(story.id)??(!preferStoryChat&&story.active===true));
    setStoryFullscreen(Boolean(on));
  }
  byId("story-full-toggle").addEventListener("click",()=>{
    if(!transcriptData?.stage?.id)return;
    const next=byId("story-full-toggle").getAttribute("aria-pressed")!=="true";
    storyDisplayChoices.set(transcriptData.id,next);setStoryFullscreen(next);
  });
  byId("story-full-chat-toggle").addEventListener("click",()=>showStoryConversation(byId("story-conversation").hidden));
  document.addEventListener?.("keydown",event=>{
    if(event.key!=="Escape"||!byId("story-transcript").hasAttribute?.("data-full"))return;
    if(transcriptId)storyDisplayChoices.set(transcriptId,false);
    setStoryFullscreen(false);
  });
  window.visualViewport?.addEventListener?.("resize",fitStoryViewport);
  window.visualViewport?.addEventListener?.("scroll",fitStoryViewport);
  window.addEventListener?.("resize",fitStoryViewport);

  function renderStoryDraft(){
    const d=transcriptData,draft=byId("story-draft"),send=byId("story-send");
    byId("story-send-row").hidden=!d?.active;
    byId("story-quick-gift").hidden=!d?.active||!d.participants?.length||!data?.commerceAvailable;
    fitStoryComposer();
    const blocked=!d?.active||d.blocked||transcriptSending||storyBusy;
    renderCareerPhone(d,blocked);
    byId("story-business-phone").hidden=!d?.active||!data?.commerceAvailable||!cityHomeForBusiness(d?.stage?.id);
    byId("story-business-phone").disabled=blocked||Boolean(d?.pendingTurnId);
    draft.disabled=blocked||Boolean(d?.pendingTurnId);send.disabled=blocked||(!d?.pendingTurnId&&!String(draft.value||"").trim());
    send.textContent=d?.finalizing?"Сохраняем…":d?.processing||transcriptSending?"Готовим ответ…":d?.pendingTurnId?"Восстановить ход":"Отправить";
    byId("story-transcript-back").disabled=transcriptSending;
    byId("story-transcript-refresh").disabled=transcriptSending;
    byId("story-transcript-finish").hidden=!d?.active;
    byId("story-transcript-finish").disabled=blocked;
    const adult=byId("story-adult-mode");
    adult.hidden=!d?.active;
    adult.disabled=blocked||Boolean(d?.pendingTurnId);
    adult.textContent=d?.adultMode?"18+: включён":"18+: выключен";
    adult.setAttribute("aria-pressed",d?.adultMode===true);
    byId("story-invite-panel").hidden=!d?.active;
    byId("story-invite-toggle").disabled=blocked||Boolean(d?.pendingTurnId);
    renderStoryInvitations(d,blocked||Boolean(d?.pendingTurnId));
    renderStoryParticipation(d,blocked||Boolean(d?.pendingTurnId));
    const p=pendingSceneTravel,ids=(d?.participants||[]).map(v=>v.characterId).sort();
    const ready=Boolean(p?.sent&&d?.active&&d.id===p.id&&d.lastId===p.lastId&&ids.length&&JSON.stringify(ids)===JSON.stringify(p.ids));
    byId("scene-travel-confirm-panel").hidden=!ready;
    byId("scene-travel-confirm").disabled=blocked||Boolean(d?.pendingTurnId)||!ready;
    byId("scene-travel-confirm-text").textContent=ready?"Переход в «"+p.dest+"». Подтверди только если все участники согласились.":"";
  }
  const dismissedParticipationOffers=new Set();
  function renderStoryParticipation(story,blocked){
    const panel=byId("story-participation-actions");
    panel.replaceChildren();
    const available=story?.participation,ids=(story?.participants||[]).map(p=>p.characterId);
    panel.hidden=!story?.active||!available?.actions?.length;
    if(panel.hidden)return;
    const offer=available.offer;
    const suggested=offer&&available.actions.find(a=>a.characterId===offer.characterId&&a.action===offer.action);
    const key=suggested?[story.id,available.locationId,offer.offerId,offer.characterId,offer.action].join(":"):"";
    if(suggested&&!dismissedParticipationOffers.has(key)){
      const notice=element("div","","entry");
      const reason={schedule:"По расписанию появились дела.",rest:"Возможно, пора отдохнуть.",personal:"Запланированы личные дела.",resume_conversation:"Есть возможность вернуться к разговору."}[offer.reason];
      if(reason){
        notice.append(element("p","Предложение: "+suggested.name+". "+reason));
        const accept=element("button",offer.action==="leave_scene"?"Подтвердить выход":"Подтвердить возвращение","secondary");
        const dismiss=element("button","Не сейчас","secondary");
        accept.disabled=blocked;dismiss.disabled=blocked;
        accept.addEventListener("click",()=>{
          if(transcriptData!==story||storyBusy||transcriptSending||story.blocked||story.pendingTurnId)return;
          dismissedParticipationOffers.add(key);
          return performInvitation(offer.action,{characterId:offer.characterId,locationId:available.locationId,lastId:story.lastId,expectedIds:ids});
        });
        dismiss.addEventListener("click",()=>{
          if(dismissedParticipationOffers.size>=128)dismissedParticipationOffers.delete(dismissedParticipationOffers.values().next().value);
          dismissedParticipationOffers.add(key);renderStoryParticipation(story,blocked);
        });
        notice.append(accept,dismiss);panel.append(notice);
      }
    }
    for(const entry of available.actions){
      const leaving=entry.action==="leave_scene";
      if(!leaving&&entry.action!=="return_scene")continue;
      if(leaving?ids.length<2||!ids.includes(entry.characterId):ids.length>=10||ids.includes(entry.characterId))continue;
      const button=element("button",entry.name+(leaving?" — покинуть сцену":" — вернуться в сцену"),"secondary");
      button.disabled=blocked;
      button.addEventListener("click",()=>{
        if(transcriptData!==story||storyBusy||transcriptSending||story.blocked||story.pendingTurnId)return;
        return performInvitation(entry.action,{characterId:entry.characterId,locationId:available.locationId,lastId:story.lastId,expectedIds:ids});
      });
      panel.append(button);
    }
    panel.hidden=!panel.children.length;
  }
  function renderStoryInvitations(story,blocked){
    const proposals=byId("story-invitations"),people=byId("story-invite-people");
    proposals.replaceChildren();people.replaceChildren();
    proposals.hidden=!story?.active||!story.invitations?.length;
    if(!story?.active){people.hidden=true;return;}
    const members=new Set((story.participants||[]).map(p=>p.characterId));
    for(const person of data?.characters||[]){
      if(members.has(person.characterId)||story.participation?.actions?.some(p=>p.characterId===person.characterId&&p.action==="return_scene"))continue;
      const button=element("button",person.name,"secondary");button.disabled=blocked||members.size>=10;
      button.addEventListener("click",()=>performInvitation("invite",{characterId:person.characterId}));
      people.append(button);
    }
    for(const proposal of story.invitations||[]){
      const name=(data?.characters||[]).find(p=>p.characterId===proposal.characterId)?.name||"Персонаж";
      const row=element("div","","entry");
      row.append(element("p",proposal.inviterName+" предлагает пригласить: "+name));
      for(const [action,label] of [["accept_invite","Пригласить"],["decline_invite","Отклонить"]]){
        const button=element("button",label,"secondary");button.disabled=blocked;
        button.addEventListener("click",()=>performInvitation(action,{token:proposal.token}));row.append(button);
      }
      proposals.append(row);
    }
  }
  let careerStoreStory=null,careerPurchasePending=false;
  function renderCareerPhone(story,blocked){
    const offer=story?.active?story.careerOffer:null,button=byId("story-career-phone");
    button.hidden=!offer;button.disabled=Boolean(blocked||careerPurchasePending);
    const open=Boolean(offer&&careerStoreStory===story.id);
    byId("story-career-store").hidden=!open;
    button.setAttribute("aria-expanded",String(open));
    if(!open)return;
    const paid=offer.paid,title=byId("story-career-asset"),buy=byId("story-career-buy");
    title.textContent=paid?(offer.ownedGift?"Передача Софии после завершения сцены.":"Оплачено. Передача Софии после завершения сцены."):offer.name+(offer.ownedGift?"": " · "+commerceCredit(offer.price));
    byId("story-career-details").textContent=paid?"":offer.details;
    buy.hidden=Boolean(paid);buy.disabled=Boolean(blocked||careerPurchasePending);
    if(!paid)buy.textContent=offer.listingId==="sofia-foundation"?"Открыть фонд для Софии":offer.ownedGift?"Подарить Софии":"Купить и подарить Софии";
  }
  byId("story-career-phone").addEventListener("click",()=>{
    if(!transcriptData?.careerOffer)return;
    careerStoreStory=careerStoreStory===transcriptData.id?null:transcriptData.id;
    byId("story-career-note").textContent="";
    renderStoryDraft();
  });
  byId("story-career-buy").addEventListener("click",async()=>{
    const d=transcriptData,o=d?.careerOffer;
    if(!d?.active||!o?.turnId||o.paid||storyBusy||transcriptSending||careerPurchasePending||d.blocked)return;
    if(!window.confirm(o.ownedGift?"Передать агентство Софии без списания денег?":"Оплатить "+commerceCredit(o.price)+" со счёта Макса?"))return;
    careerPurchasePending=true;storyBusy=true;renderStoryDraft();
    byId("story-career-note").textContent="Подтверждаем оплату…";
    let note;
    try{
      const payload={action:"purchase_career",id:d.id,turnId:o.turnId,listingId:o.listingId};
      const response=await cityFetch("/city-story-action",{method:"POST",
        headers:{...cityAuthHeaders(),"Content-Type":"application/json"},body:JSON.stringify(payload),cache:"no-store"});
      if(!response.ok&&response.status!==409)throw Error(String(response.status));
      const result=await response.json();note=result.message;
    }catch{note="Оплата не подтверждена. Обнови сцену, прежде чем повторять.";}
    finally{
      careerPurchasePending=false;storyBusy=false;
      if(transcriptId===d.id){await openStoryTranscript(d.id,true);byId("story-career-note").textContent=note;}
    }
  });
  async function performInvitation(action,payload){
    if(!transcriptData?.active||transcriptData.blocked||storyBusy||transcriptSending)return;
    const id=transcriptData.id;
    storyBusy=true;renderStoryDraft();
    byId("story-transcript-note").textContent="Обновление участников…";
    try{
      const response=await cityFetch("/city-story-action",{method:"POST",headers:{...cityAuthHeaders(),"Content-Type":"application/json"},body:JSON.stringify({action,id,...payload}),cache:"no-store"});
      if(!response.ok&&response.status!==409)throw Error(String(response.status));
      const result=await response.json();storyBusy=false;
      byId("story-invite-people").hidden=true;
      if(action==="join_nearby"&&result.ok&&data?.sceneJoinCandidates){data.sceneJoinCandidates=data.sceneJoinCandidates.filter(value=>value!==payload.characterId);}
      if(transcriptId===id){await openStoryTranscript(id);if(transcriptData)byId("story-transcript-note").textContent=result.message||"Состав обновлён.";}
    }catch{storyBusy=false;transcriptData=null;renderStoryDraft();byId("story-transcript-note").textContent="Результат не подтверждён. Обнови переписку перед повтором.";}
  }
  byId("story-invite-toggle").addEventListener("click",()=>{const p=byId("story-invite-people");p.hidden=!p.hidden;});
  byId("scene-travel-cancel").addEventListener("click",()=>{pendingSceneTravel=null;renderStoryDraft();});
  byId("scene-travel-confirm").addEventListener("click",async()=>{
    const p=pendingSceneTravel,d=transcriptData;
    if(!p?.sent||!d?.active||d.id!==p.id||d.lastId!==p.lastId||d.blocked||d.pendingTurnId||storyBusy||transcriptSending||
       JSON.stringify((d.participants||[]).map(v=>v.characterId).sort())!==JSON.stringify(p.ids))return;
    pendingSceneTravel=null;
    storyBusy=true;renderStoryDraft();
    byId("story-transcript-note").textContent="Фиксация перехода…";
    try{
      const response=await cityFetch("/city-story-action",{method:"POST",headers:{...cityAuthHeaders(),"Content-Type":"application/json"},body:JSON.stringify({action:"confirm_travel",id:p.id,from:p.from,to:p.to,lastId:p.lastId,confirmedIds:p.ids}),cache:"no-store"});
      if(!response.ok&&response.status!==409)throw Error(String(response.status));
      const result=await response.json();storyBusy=false;
      await openStoryTranscript(p.id);
      if(transcriptData)byId("story-transcript-note").textContent=result.message||"Проверь карту и переписку.";
    }catch{storyBusy=false;transcriptData=null;renderStoryDraft();byId("story-transcript-note").textContent="Результат не подтверждён. Обнови карту и переписку перед повтором.";}
  });
  async function sendStoryDraft(){
    const d=transcriptData,draft=byId("story-draft"),message=String(draft.value||"").trim();
    if(!d?.active||d.blocked||storyBusy||transcriptSending||(!d.pendingTurnId&&(!message||message.length>2000))||!hasCityIdentity())return;
    const id=d.id;
    const proposal=pendingSceneTravel?.id===id&&!pendingSceneTravel.sent&&!d.pendingTurnId&&message===pendingSceneTravel.message?pendingSceneTravel:null;
    pendingSceneTravel=null;
    transcriptSending=true;storyBusy=true;renderStoryDraft();renderStories();
    const started=Date.now();
    const showWait=()=>{if(transcriptSending&&transcriptId===id){const seconds=Math.max(0,Math.floor((Date.now()-started)/1000));byId("story-transcript-note").textContent="Обрабатывается ход · "+seconds+" с"+(seconds>=60?" · ответ занимает больше времени, повторно не отправляй":"");}};
    showWait();const waitTimer=window.setInterval(showWait,1000);
    try{
      const view=renderedSofiaOutfit;
      const frame=renderedSceneOutfits;
      const sceneOutfitView=frame?.storyId===id&&frame.locationId===d.stage?.id
        ?{locationId:frame.locationId,composition:frame.composition,people:[...frame.people].slice(0,20)}:null;
      const sofiaOutfitView=view?.storyId===id&&view.locationId===d.stage?.id
        ?{locationId:view.locationId,key:view.key}:null;
      const turn=d.pendingTurnId?{id,lastId:d.lastId,resumeId:d.pendingTurnId}:{id,lastId:d.lastId,message};
      const response=await cityFetch("/city-story-message",{method:"POST",headers:{...cityAuthHeaders(),"Content-Type":"application/json"},body:JSON.stringify({...turn,...(sofiaOutfitView?{sofiaOutfitView}:{}),...(sceneOutfitView?{sceneOutfitView}:{})}),cache:"no-store"});
      if(!response.ok&&response.status!==409)throw Error(String(response.status));
      const result=await response.json();
      // A 409 rejects the turn before acceptance. Keep the text while
      // refreshing the transcript, so the player can retry deliberately.
      if(result.ok){draft.value="";storyDrafts.drop(id);}
      transcriptSending=false;storyBusy=false;renderStoryDraft();renderStories();
      if(transcriptId===id){
        if(result.processing||result.finalizing)watchStoryRead(id);
        if(proposal&&result.processing)pendingSceneTravel={...proposal,waiting:true};
        await openStoryTranscript(id);
        if(proposal&&!result.processing&&result.ok&&transcriptData?.active&&transcriptData.id===id&&(!transcriptData.pendingTurnId||transcriptData.finalizing)&&transcriptData.lastId&&transcriptData.lastId!==d.lastId){
          pendingSceneTravel={...proposal,sent:true,lastId:transcriptData.lastId};renderStoryDraft();
        }
        if(transcriptData&&result.processing&&result.warning)byId("story-transcript-note").textContent=result.message;
        else if(transcriptData&&!result.processing&&!result.finalizing)byId("story-transcript-note").textContent=result.message||"Проверь сохранённые реплики.";
      }
    }catch{
      // Check the saved transcript after an interrupted request without resending the turn.
      draft.value="";storyDrafts.drop(id);transcriptData=null;transcriptSending=false;storyBusy=false;
      renderStoryDraft();renderStories();
      byId("story-send-row").hidden=false;
      byId("story-transcript-note").textContent="Соединение прервалось. Проверяем переписку…";
      if(transcriptId===id){watchStoryRead(id);await openStoryTranscript(id,true);}
    }finally{window.clearInterval(waitTimer);}
  }
  let storyComposerHoldUntil=0,storyComposerHoldTimer=null;
  function fitStoryComposer(){
    const root=document.documentElement,vp=window.visualViewport;
    if(!root?.setAttribute)return;
    const valid=vp&&[vp.width,vp.height,vp.offsetLeft,vp.offsetTop].every(Number.isFinite)&&vp.width>=136&&vp.height>70;
    const focused=document.activeElement===byId("story-draft")||document.activeElement===byId("story-send");
    const keyboard=valid&&(focused||Date.now()<storyComposerHoldUntil)&&!byId("story-send-row").hidden&&!byId("story-transcript").hidden&&
      (vp.scale==null||Math.abs(vp.scale-1)<.05)&&root.clientHeight-vp.height>=100;
    if(!keyboard){root.removeAttribute("data-story-keyboard");return;}
    const width=Math.min(536,vp.width-16);
    root.style.setProperty("--story-compose-left",Math.floor(vp.offsetLeft+(vp.width-width)/2)+"px");
    root.style.setProperty("--story-compose-width",Math.floor(width)+"px");
    root.style.setProperty("--story-compose-bottom",Math.floor(vp.offsetTop+vp.height-6)+"px");
    root.setAttribute("data-story-keyboard","");
  }
  window.visualViewport?.addEventListener?.("resize",fitStoryComposer);
  window.visualViewport?.addEventListener?.("scroll",fitStoryComposer);
  window.addEventListener?.("resize",fitStoryComposer);
  byId("story-send-row").addEventListener("focusin",fitStoryComposer);
  byId("story-send-row").addEventListener("focusout",()=>window.requestAnimationFrame(fitStoryComposer));
  // Keep the tap target in place if Safari blurs the draft before dispatching click.
  byId("story-send").addEventListener("pointerdown",()=>{
    if(!document.documentElement?.hasAttribute("data-story-keyboard"))return;
    storyComposerHoldUntil=Date.now()+520;
    if(storyComposerHoldTimer)window.clearTimeout(storyComposerHoldTimer);
    storyComposerHoldTimer=window.setTimeout(fitStoryComposer,540);
  });
  byId("story-draft").addEventListener("input",()=>{if(transcriptData?.active&&!transcriptData.pendingTurnId)storyDrafts.save(transcriptId,byId("story-draft").value);renderStoryDraft();});
  byId("story-send").addEventListener("click",sendStoryDraft);
  function closeStoryTranscript(){
    if(transcriptSending)return;
    if(transcriptData?.active&&!transcriptData.pendingTurnId)storyDrafts.save(transcriptId,byId("story-draft").value);
    stopStoryRead();pendingSceneTravel=null;transcriptId=null;transcriptVersion++;transcriptData=null;syncStoryFullscreen(null);clearStoryStage();byId("story-draft").value="";renderStoryDraft();byId("story-transcript").hidden=true;
    byId("story-list").hidden=false;renderStories();
  }
  window.setInterval(() => {
    if (document.hidden || activeTab !== "stories-tab" || !transcriptId || !transcriptData?.active ||
        byId("story-transcript").hidden || !hasCityIdentity()) return;
    void cityFetch("/city-story-transcript", { headers: { ...cityAuthHeaders(),
      "X-Story-Id": transcriptId, "X-Story-Presence": "1" }, cache: "no-store" }).catch(() => {});
  }, 60_000);
  let messagePaneStoryId=null,messagePaneKeys=[];
  function renderTranscriptMessages(story) {
    const pane=byId("story-transcript-messages");
    const same=messagePaneStoryId===story.id;
    const previous=same?messagePaneKeys:[];
    const keys=story.messages.map(message=>JSON.stringify([message.createdAt,message.role,message.name,message.text]));
    if(same&&keys.length===previous.length&&keys.every((key,index)=>key===previous[index]))return;

    // Sample the viewport when the response arrives, not when it was requested.
    // The reader can scroll up while the next participant is still replying.
    const top=Math.max(0,Number(pane.scrollTop)||0);
    const followEnd=!same||pane.scrollHeight-pane.clientHeight-top<=44;
    const nodes=same&&previous.length?Array.from(pane.children):[];
    const reusable=new Map();
    for(let i=0;i<previous.length;i++){
      const group=reusable.get(previous[i])||[];
      group.push(nodes[i]);reusable.set(previous[i],group);
    }
    const next=story.messages.map((message,index)=>{
      const existing=reusable.get(keys[index])?.shift();
      if(existing)return existing;
      const bubble=element("div","","story-message"+(message.role==="user"?" mine":""));
      bubble.append(element("strong",message.name),element("p",message.text));
      return bubble;
    });
    let anchor,anchorTop;
    if(!followEnd&&typeof pane.getBoundingClientRect==="function"){
      const viewport=pane.getBoundingClientRect();
      const retained=new Set(next);
      anchor=nodes.find(node=>{
        if(!retained.has(node))return false;
        const bounds=node.getBoundingClientRect();
        return bounds.bottom>viewport.top&&bounds.top<viewport.bottom;
      });
      if(anchor)anchorTop=anchor.getBoundingClientRect().top;
    }
    if(!next.length)pane.replaceChildren(element("p","Реплик пока нет.","muted"));
    else if(nodes.length&&nodes.length<next.length&&nodes.every((node,index)=>node===next[index])){
      pane.append(...next.slice(nodes.length));
    }else pane.replaceChildren(...next);

    messagePaneStoryId=story.id;messagePaneKeys=keys;
    const end=Math.max(0,pane.scrollHeight-pane.clientHeight);
    const anchored=anchor?pane.scrollTop+anchor.getBoundingClientRect().top-anchorTop:top;
    const target=followEnd?end:Math.max(0,Math.min(end,anchored));
    if(Number.isFinite(target)&&Math.abs(pane.scrollTop-target)>.5)pane.scrollTop=target;
  }

  let showerChoice=null;
  const showerSelect=byId("story-shower-angle");
  showerSelect.addEventListener("change",()=>{
    if(!transcriptData?.active||!transcriptData.stage?.postShower||!Object.hasOwn(showerViews,showerSelect.value))return;
    showerChoice={storyId:transcriptData.id,key:showerSelect.value};
    showStoryStage(transcriptData);
  });
  let storyStageKey=null,storyStageUrl=null,storyStageVersion=0,renderedSofiaOutfit=null,renderedSceneOutfits=null;
  const storyStageNode=byId("city-story-stage"),storyStageDepth=byId("city-story-stage-depth");
  let hallTouch=null;
  function shiftHall(amount=0){
    storyStageNode.style.setProperty("--hall-middle",(amount*3.0).toFixed(2)+"px");
    storyStageNode.style.setProperty("--hall-far",(amount*.65).toFixed(2)+"px");
    storyStageNode.style.setProperty("--hall-near",(amount*6.2).toFixed(2)+"px");
    storyStageNode.style.setProperty("--hall-actor",(amount*4.5).toFixed(2)+"px");
  }
  function resetHall(){hallTouch=null;shiftHall();}
  storyStageNode.addEventListener("pointerdown",event=>{
    if(storyStageNode.getAttribute("data-depth")==="hall"&&event.pointerType==="touch")hallTouch={id:event.pointerId,x:event.clientX};
  });
  storyStageNode.addEventListener("pointermove",event=>{
    if(storyStageNode.getAttribute("data-depth")!=="hall"||reducedCastMotion())return;
    if(event.pointerType==="touch"&&hallTouch?.id!==event.pointerId)return;
    const rect=storyStageNode.getBoundingClientRect();
    const relative=event.pointerType==="touch"?(event.clientX-hallTouch.x)/61:(event.clientX-rect.left-rect.width*.5)/(rect.width*.5);
    shiftHall(Math.max(-1,Math.min(1,relative)));
  });
  for(const name of ["pointerleave","pointerup","pointercancel"])storyStageNode.addEventListener(name,()=>{
    if(storyStageNode.getAttribute("data-depth")==="hall")resetHall();
  });

  function clearStoryStage(){
    storyStageVersion++;storyStageKey=null;renderedSofiaOutfit=null;renderedSceneOutfits=null;
    byId("city-story-stage").hidden=true;
    storyStageNode.removeAttribute("data-composition");
    storyStageNode.removeAttribute("data-framing");
    storyStageNode.removeAttribute("data-living-photo");
    storyStageNode.removeAttribute("data-after-shower");
    showerSelect.hidden=true;
    storyStageNode.removeAttribute("data-location-depth");
    storyStageNode.removeAttribute("data-layout");
    byId("city-story-stage-bg").alt="";
    if(storyStageNode.getAttribute("data-depth")==="hall"){
      resetHall();
      storyStageNode.removeAttribute("data-depth");
      storyStageDepth.hidden=true;
      for(const layer of storyStageDepth.querySelectorAll("img"))layer.removeAttribute("src");
    }
    byId("city-story-stage-bg").removeAttribute("src");
    byId("city-story-stage-cast").replaceChildren();
    if(storyStageUrl)URL.revokeObjectURL(storyStageUrl);
    storyStageUrl=null;
  }
  function showStoryStage(story){
    const place=story?.stage;
    const people=[...new Map((story?.participants||[]).filter(p=>p.characterId).map(p=>[p.characterId,p])).values()];
    if(!place?.id||!place.name||!people.length||typeof URL.createObjectURL!=="function"){if(storyStageKey)clearStoryStage();return;}
    const look=sofiaCutoutLook(sofiaId,place)||"wardrobe-v2-everyday-milk-cardigan";
    const newShower=story.active===true&&place.id==="homebathroom"&&place.postShower===true&&
      people.length===1&&people[0].characterId===sofiaId;
    const livingFrame=story.active===true&&!selectedSofiaLook&&place.id===livingRoom&&people.length===1&&people[0].characterId===sofiaId?
      livingComposition(story.id,Object.keys(livingLooks)):null;
    const wantsComposition=livingFrame||(newShower?(showerChoice?.storyId===story.id?showerChoice.key:Object.keys(showerViews)[0]):
      story.active===true&&place.id==="homebedroom"&&!(selectedSofiaLook&&people.length===1&&people[0].characterId===sofiaId)
      ?Object.keys(bedroomCasts).sort((a,b)=>Number(b===place.bedroomMoment)-Number(a===place.bedroomMoment)).find(key=>
        (!Object.hasOwn(bedroomMoments,key)||place.bedroomMoment===key)&&bedroomCasts[key].length===people.length&&
        bedroomCasts[key].every(id=>people.some(person=>person.characterId===id))):null);
    const key=JSON.stringify([story.id,place.id,look,wantsComposition,people.map(p=>[p.characterId,p.name,p.hasCutout])]);
    if(storyStageKey===key)return;
    clearStoryStage();
    if(story.active&&people.some(p=>p.characterId===sofiaId))renderedSofiaOutfit={storyId:story.id,locationId:place.id,key:"not-visible"};
    renderedSceneOutfits=story.active?{storyId:story.id,locationId:place.id,composition:null,people:new Map()}:null;
    storyStageKey=key;
    const rev=storyStageVersion;
    const live=()=>rev===storyStageVersion&&transcriptId===story.id&&hasCityIdentity();
    const stage=byId("city-story-stage"),bg=byId("city-story-stage-bg"),cast=byId("city-story-stage-cast");
    const fail=()=>{if(live())clearStoryStage();};
    const decode=img=>typeof img.decode==="function"?img.decode():img.complete?Promise.resolve():new Promise((resolve,reject)=>{
      img.addEventListener("load",resolve,{once:true});
      img.addEventListener("error",reject,{once:true});
    });
    cast.dataset.count=String(people.length);
    cast.classList.toggle("story-stage-overflow",people.length>3);
    const depth=getLocationDepth(place.id);
    applyLocationDepth(stage,depth);
    stage.style?.setProperty("--story-floor",depth.storyFloor+"%");
    stage.style?.setProperty("--story-scale",String(depth.scale));
    const slots=people.map(person=>{
      const slot=element("div","","story-stage-person");
      slot.style?.setProperty("--story-person-scale",String(standingScale(person.characterId,castRatios,.90)));
      slot.dataset.characterId=person.characterId;
      slot.setAttribute("role","img");slot.setAttribute("aria-label",person.name+" в полный рост");
      const fallbackFigure=cityCharacterFigure(person,"full");
      slot.append(fallbackFigure,element("span",person.name,"story-stage-name"));
      return {person,slot,fallbackFigure};
    });
    cast.replaceChildren(...slots.map(entry=>entry.slot));
    cast.scrollLeft=0;
    const fetchBackdrop=async(wantsComposition)=>{
      try{
        const response=await cityFetch("/city-story-backdrop",{headers:{...cityAuthHeaders(),
          "X-Story-Id":story.id,"X-Story-Location":place.id,...(wantsComposition?{"X-Story-Composition":wantsComposition}:{})},cache:"no-store"});
        if(response.ok&&live()){
          const composition=response.headers.get("X-City-Story-Composition");
          if(composition&&(!wantsComposition||composition!==wantsComposition))return null;
          const blob=await response.blob();
          if(!live())return null;
          if(["image/jpeg","image/png","image/webp"].includes(blob.type)&&blob.size>0&&blob.size<=8*1024*1024){
            return {src:URL.createObjectURL(blob),composition};
          }
        }
      }catch{}
      return null;
    };
    const prepareImage=async frame=>{
      if(!frame||!live()){
        if(frame?.src.startsWith("blob:"))URL.revokeObjectURL(frame.src);
        return false;
      }
      if(frame.src.startsWith("blob:"))storyStageUrl=frame.src;
      bg.src=frame.src;
      try{
        await decode(bg);
        if(bg.naturalWidth>0&&live())return true;
      }catch{}
      if(live()){
        bg.removeAttribute("src");
        if(storyStageUrl)URL.revokeObjectURL(storyStageUrl);
        storyStageUrl=null;
      }
      return false;
    };
    void (async()=>{
      let frame=await fetchBackdrop(wantsComposition);
      if(Object.hasOwn(bedroomMoments,wantsComposition)&&frame?.composition!==wantsComposition&&live()){
        if(frame?.src.startsWith("blob:"))URL.revokeObjectURL(frame.src);
        frame=await fetchBackdrop(pairBedroom);
      }
      let backgroundReady=await prepareImage(frame);
      // A prepared picture may be unavailable or fail image decoding in this
      // browser. Retry without asking the server for the optional composition.
      if(!backgroundReady&&wantsComposition&&live()){
        frame=await fetchBackdrop(false);
        backgroundReady=await prepareImage(frame);
      }
      if(!backgroundReady&&live()){
        frame={src:venueArt.get(place.id)?.src||"",composition:null};
        backgroundReady=Boolean(frame.src)&&await prepareImage(frame);
      }
      if(!live())return;
      const src=frame?.src;
      if(backgroundReady&&frame.composition){
        cast.replaceChildren();
        if(renderedSceneOutfits)renderedSceneOutfits.composition=frame.composition;
        renderedSofiaOutfit=story.active?{storyId:story.id,locationId:place.id,key:frame.composition}:null;
        if(Object.hasOwn(showerViews,frame.composition)){
          stage.setAttribute("data-after-shower","");
          showerSelect.value=frame.composition;showerSelect.hidden=false;
        }
        const living=Object.hasOwn(livingLooks,frame.composition)?livingLooks[frame.composition]:null;
        if(living)stage.setAttribute("data-living-photo","");
        if(frame.composition===seatedDuoBedroom)stage.dataset.layout="bedroom-duo-seated";
        if(frame.composition===familyBedroom)stage.dataset.layout="bedroom-duo";
        bg.alt=frame.composition===familyBedroom?"София и Виктория отдыхают на кровати и нежно обнимаются":frame.composition===seatedDuoBedroom?"София и Дмитрий сидят рядом на краю кровати":living?living[2]:Object.hasOwn(showerViews,frame.composition)?"София после душа: "+showerViews[frame.composition]:frame.composition===trioBedroom?"София, Артём и Влад разговаривают в спальне":Object.hasOwn(bedroomMoments,frame.composition)?bedroomMoments[frame.composition]:frame.composition===pairBedroom?"София на кровати и Артём в кресле в спальне":"София в домашней одежде сидит на кровати";
        stage.dataset.framing=frame.composition;
        byId("city-story-stage-place").textContent=place.name;
        stage.hidden=false;showNearbySpeaker(null);
        return;
      }
      if(backgroundReady&&place.id==="homebedroom"&&people.length===2)stage.dataset.layout="bedroom-duo";
      if(backgroundReady&&place.id==="residential"&&people.length===1)stage.dataset.layout="residential-single";
      if(backgroundReady&&place.id==="homehall"){
        for(const layer of storyStageDepth.querySelectorAll("img"))layer.src=src;
        stage.setAttribute("data-depth","hall");
        storyStageDepth.hidden=false;
      }
      byId("city-story-stage-place").textContent=place.name;
      stage.hidden=false;showNearbySpeaker(null);
      for(const {person,slot,fallbackFigure} of slots){
        const install=(img,visibleLook)=>void decode(img).then(()=>{
          if(!live()||fallbackFigure.parentNode!==slot)return;
          fallbackFigure.replaceWith(img);
          if(renderedSceneOutfits)renderedSceneOutfits.people.set(person.characterId,visibleLook||"default");
          if(person.characterId===sofiaId&&visibleLook&&story.active)renderedSofiaOutfit={storyId:story.id,locationId:place.id,key:visibleLook};
          if(backgroundReady&&place.id==="homehall"&&people.length===1&&person.characterId===sofiaId){
            stage.dataset.composition="home-sofia";
          }
        }).catch(()=>{});
        const isSofia=person.characterId===sofiaId;
        const fallback=isSofia?()=>pictureForCityCharacter(person,"full",install,null,false,null):null;
        const sceneLook=isSofia?look:defaultFriendLook(friendWardrobe,person.characterId,place);
        pictureForCityCharacter(person,"full",img=>install(img,sceneLook),place,false,sceneLook,fallback);
      }
    })().catch(fail);
  }

  async function openStoryTranscript(id, quiet=false){
    if(!hasCityIdentity()||storyBusy)return;
    cancelStoryReadTimer();
    if(storyReadWatch!==null&&storyReadWatch!==id)stopStoryRead();
    const version=++transcriptVersion;
    if(!quiet&&(transcriptId!==id||messagePaneStoryId!==id)){
      if(transcriptId!==id){
        if(transcriptData?.active&&!transcriptData.pendingTurnId)storyDrafts.save(transcriptId,byId("story-draft").value);
        byId("story-draft").value=storyDrafts.read(id);
      }
      transcriptId=id;transcriptData=null;syncStoryFullscreen(null);clearStoryStage();renderStoryDraft();
      showNearbySpeaker(null);
      byId("story-transcript").hidden=false;byId("story-list").hidden=true;
      byId("story-transcript-title").textContent="История";
      byId("story-transcript-note").textContent="Загрузка переписки…";
      byId("story-transcript-scene").textContent="";
      byId("story-transcript-roster").replaceChildren();
      byId("story-transcript-messages").replaceChildren();
      messagePaneStoryId=null;messagePaneKeys=[];
    }
    try{
      const response=await cityFetch("/city-story-transcript",{headers:{...cityAuthHeaders(),"X-Story-Id":id},cache:"no-store"});
      if(!response.ok)throw Error(String(response.status));
      const story=await response.json();if(version!==transcriptVersion||transcriptId!==id||story.id!==id)return;
      byId("story-transcript-title").textContent=story.title;
      byId("story-transcript-scene").textContent=story.scene?"Начальная обстановка: "+story.scene:"";
      const roster=byId("story-transcript-roster");roster.replaceChildren();
      for(const person of story.participants){const row=element("div","","story-roster-person"+(person.characterId===sofiaId?" story-roster-featured":""));row.append(portraitThumbnail(person),element("span",person.name));roster.append(row);}
      if(byId("city-story-stage").hidden)showNearbySpeaker(story);
      showStoryStage(story);
      renderTranscriptMessages(story);
      transcriptData=story;
      if(!story.active||story.pendingTurnId){storyDrafts.drop(id);byId("story-draft").value="";}
      syncStoryFullscreen(story);
      if(pendingSceneTravel?.id===id&&pendingSceneTravel.waiting&&!story.processing&&!story.finalizing){
        pendingSceneTravel=story.active&&!story.pendingTurnId&&story.lastId
          ? {...pendingSceneTravel,waiting:false,sent:true,lastId:story.lastId} : null;
      }
      renderStoryDraft();
      byId("story-transcript-note").textContent=(story.active?"Активная история. ":"Сохранённая история. ")+(story.hasOlder?"Показаны последние 60 реплик. ":"")+(story.active?(story.blockReason||(story.pendingTurnId?"Есть незавершённый ход. Нажми «Восстановить ход».":"Пиши от лица Макса.")):"Только просмотр.");
      if(story.processing||story.finalizing){
        watchStoryRead(id);storyReadFailures=0;scheduleStoryRead(id,version);
      }else stopStoryRead();
    }catch{
      if(version!==transcriptVersion)return;
      if(storyReadWatch===id){
        storyReadFailures++;
        byId("story-transcript-note").textContent=storyReadFailures<=5
          ?"Связь прервалась. Проверяем ответ снова, повторно отправлять не нужно."
          :"Не удалось проверить ответ. Нажми «Обновить», не отправляй реплику повторно.";
        scheduleStoryRead(id,version);
      }else byId("story-transcript-note").textContent="Не удалось загрузить переписку. Нажми обновление.";
    }
  }
  byId("story-transcript-back").addEventListener("click",closeStoryTranscript);
  byId("story-transcript-finish").addEventListener("click",()=>{if(transcriptData?.active)performStory("finish",{id:transcriptData.id});});
  byId("story-adult-mode").addEventListener("click",async()=>{
    const story=transcriptData;
    if(!story?.active||byId("story-adult-mode").disabled||!hasCityIdentity())return;
    const id=story.id;
    storyBusy=true;renderStoryDraft();renderStories();
    try{
      const response=await cityFetch("/city-story-action",{method:"POST",
        headers:{...cityAuthHeaders(),"Content-Type":"application/json"},
        body:JSON.stringify({action:"set_adult_mode",id,adultMode:!story.adultMode}),cache:"no-store"});
      if(!response.ok&&response.status!==409)throw Error(String(response.status));
      const result=await response.json();
      storyBusy=false;
      if(transcriptId===id){
        await openStoryTranscript(id,true);
        if(transcriptId===id&&!result.ok)byId("story-transcript-note").textContent=result.message||"Не удалось переключить режим.";
      }
    }catch{if(transcriptId===id)byId("story-transcript-note").textContent="Режим не подтверждён. Обнови переписку.";}
    finally{storyBusy=false;renderStoryDraft();renderStories();}
  });
  byId("story-transcript-refresh").addEventListener("click",()=>{if(transcriptId)openStoryTranscript(transcriptId);});
  function renderStories(){
    const panel=byId("story-list");panel.replaceChildren();
    const active=storyData.some(s=>s.active);
    const disabled=storyBusy||storyNeedsRefresh;
    for(const story of storyData){
      const row=element("div","","entry");
      row.append(element("strong",story.title),element("p",story.active?"Активная история":"Архив · "+String(story.createdAt||"").slice(0,10),"muted"));
      if(story.id){
        if(story.active){
          const button=element("button","Завершить и сохранить","secondary");
          button.disabled=disabled;
          button.addEventListener("click",()=>performStory("finish",{id:story.id}));
          row.append(button);
        }
        if(story.active&&storyDrafts.read(story.id))row.append(element("p","Есть черновик","muted"));
        const read=element("button",story.active?"Переписка":"Читать переписку","secondary");read.disabled=disabled;
        read.addEventListener("click",()=>openStoryTranscript(story.id));row.append(read);
      }
      panel.append(row);
    }
    if(!storyData.length)panel.append(element("p","Историй пока нет.","muted"));
    byId("new-mini-story").disabled=disabled||active;
    byId("story-compose").hidden=!storyComposer||active;
    byId("mini-story-title").disabled=disabled;byId("mini-story-scene").disabled=disabled;
    byId("mini-story-create").disabled=disabled||!storySelected.size;
    byId("mini-story-cancel").disabled=storyBusy;
    const people=byId("story-people");people.replaceChildren();
    for(const person of data?.characters||[]){
      const button=element("button",person.name,"secondary");button.disabled=disabled;
      button.setAttribute("aria-pressed",String(storySelected.has(person.characterId)));
      button.addEventListener("click",()=>{
        if(storyBusy||storyNeedsRefresh)return;
        if(storySelected.has(person.characterId))storySelected.delete(person.characterId);
        else if(storySelected.size<10)storySelected.add(person.characterId);
        renderStories();
      });people.append(button);
    }
  }
  async function loadStories(){
    if(!hasCityIdentity()||storyBusy)return;
    const version=++storyVersion;storyNeedsRefresh=true;renderStories();
    byId("story-status").textContent="Загрузка…";
    try{
      const response=await cityFetch("/city-stories",{headers:{...cityAuthHeaders()},cache:"no-store"});
      if(!response.ok)throw Error(String(response.status));
      const result=await response.json();if(version!==storyVersion)return;
      storyData=result.stories;storyAdultDefault=result.adultDefault===true;storyNeedsRefresh=false;renderStories();
      byId("story-status").textContent=storyData.some(s=>s.active)?"Одна активная история. Заверши её перед созданием новой.":"Читай архив или создай новую историю.";
    }catch{if(version===storyVersion)byId("story-status").textContent="Не удалось загрузить истории. Обнови список.";}
  }
  async function performStory(action,payload){
    if(storyBusy||storyNeedsRefresh||!hasCityIdentity())return;
    if(action==="finish"&&typeof window.confirm==="function"&&!window.confirm("Завершить историю и сохранить память персонажей?"))return;
    closeStoryTranscript();storyBusy=true;renderStories();byId("story-status").textContent=action==="finish"?"Сохранение памяти…":"Выполняется действие…";
    try{
      const response=await cityFetch("/city-story-action",{method:"POST",headers:{...cityAuthHeaders(),"Content-Type":"application/json"},body:JSON.stringify({action,...payload}),cache:"no-store"});
      if(!response.ok&&response.status!==409)throw Error(String(response.status));
      const result=await response.json();storyBusy=false;
      if(result.ok){if(action==="finish")storyDrafts.drop(payload.id);storyComposer=false;storySelected.clear();byId("mini-story-template").value="";byId("mini-story-title").value="";byId("mini-story-scene").value="";}
      await loadStories();
      if(!storyNeedsRefresh)byId("story-status").textContent=result.message||"Состояние истории обновлено.";
      if(result.ok){if(action==="finish"){selectTab("map-tab");await load();}else{if(result.storyId)await openStoryTranscript(result.storyId);load();}}
    }catch{storyBusy=false;storyNeedsRefresh=true;renderStories();byId("story-status").textContent="Результат не подтверждён. Обнови список перед повтором.";}
  }
  let observationBusy=false;
  byId("advance-encounter-observation").addEventListener("click",async()=>{
    const button=byId("advance-encounter-observation");
    const witness=data?.witnessedEncounter;
    if(button.hidden||button.disabled||!witness?.encounterId||!hasCityIdentity())return;
    observationBusy=true;render();
    const status=byId("encounter-observation-status");
    status.textContent="Обновляем сцену…";
    try{
      const response=await cityFetch("/city-story-action",{method:"POST",
        headers:{...cityAuthHeaders(),"Content-Type":"application/json"},
        body:JSON.stringify({action:"advance_observation",encounterId:witness.encounterId,observedAt:witness.observedAt}),
        cache:"no-store"});
      if(!response.ok&&response.status!==409)throw Error(String(response.status));
      const result=await response.json();
      await load();
      if(data?.witnessedEncounter?.encounterId===witness.encounterId)
        status.textContent=result.ok?"":result.message||"Новых деталей пока нет.";
    }catch{status.textContent="Не удалось обновить сцену.";}
    finally{observationBusy=false;if(data)render();}
  });
  byId("join-current-encounter").addEventListener("click",async()=>{
    const button=byId("join-current-encounter");
    const encounterId=data?.witnessedEncounter?.encounterId;
    const acceptInvitation=Boolean(data?.witnessedEncounter?.invitation);
    if(button.hidden||button.disabled||!encounterId)return;
    button.disabled=true;
    await selectTab("stories-tab");
    await performStory("join_encounter",{encounterId,acceptInvitation});
  });
  byId("new-mini-story").addEventListener("click",()=>{if(storyBusy||storyNeedsRefresh||storyData.some(s=>s.active))return;closeStoryTranscript();byId("mini-story-adult").checked=storyAdultDefault;storyComposer=true;renderStories();});
  byId("mini-story-cancel").addEventListener("click",()=>{storyComposer=false;storySelected.clear();renderStories();});
  byId("mini-story-template").addEventListener("change",()=>{
    const template=templates.find(t=>t.id===byId("mini-story-template").value);
    if(!template)return;
    const title=byId("mini-story-title"),scene=byId("mini-story-scene");
    if((String(title.value||"").trim()||String(scene.value||"").trim())&&typeof window.confirm==="function"&&!window.confirm("Заменить текущую завязку выбранным сценарием?")){byId("mini-story-template").value="";return;}
    title.value=template.title;scene.value=template.scene;
  });
  byId("mini-story-create").addEventListener("click",()=>{
    const title=String(byId("mini-story-title").value||"").trim(),scene=String(byId("mini-story-scene").value||"").trim();
    if(!title||!scene||!storySelected.size){byId("story-status").textContent="Укажи название, обстановку и участников.";return;}
    performStory("create",{title,scene,adultMode:byId("mini-story-adult").checked===true,characterIds:[...storySelected]});
  });
  // A restored PWA or Telegram webview can retain a running old document.
  // Never reload unsaved input or interrupt an active conversation.
  const uiBuild=byId("city-ui-build")?.content;
  let latestUiBuild="",lastUiCheck=0;
  async function checkCityUiBuild(){
    if(!/^[a-f0-9]{32}$/u.test(uiBuild||"")||document.hidden||Date.now()-lastUiCheck<15000)return;
    lastUiCheck=Date.now();
    try{
      const answer=await fetch("/city-app-version",{cache:"no-store",credentials:"omit"});
      if(!answer.ok)return;
      const {build}=await answer.json();
      if(/^[a-f0-9]{32}$/u.test(build||"")&&build!==uiBuild){
        latestUiBuild=build;
        byId("city-ui-update").hidden=false;
      }
    }catch{}
  }
  byId("city-ui-update-button")?.addEventListener("click",()=>{
    if(!latestUiBuild)return;
    if((storyDrafts.has()||String(byId("story-draft").value||"").trim())&&typeof window.confirm==="function"&&!window.confirm("Есть несохранённый черновик. Обновить страницу и удалить его?"))return;
    const url=new URL(location.href);
    url.searchParams.set("v",latestUiBuild);
    location.replace(url.href);
  });
  const socialWindow=byId("city-social-dialog"),newsWindow=byId("city-news-dialog");
  let socialFeed=null,socialAuthor="",newsOutlet="",socialMature=false,socialNews=false,socialBusy=false,socialGeneration=0;
  const socialDrafts=new Map(),openSocialComments=new Set();
  const socialMode=()=>socialNews?"news":socialMature?"mature":"public";
  const activeFeedWindow=()=>socialNews?newsWindow:socialWindow;
  const socialNotice=()=>byId(socialNews?"city-news-notice":"city-social-notice");
  const socialSceneCache=new Map();
  function paintCitySocial(){
    const posts=byId(socialNews?"city-news-posts":"city-social-posts"),feed=socialFeed;
    posts.replaceChildren();
    const outlet=byId("city-news-outlet"),outletWrap=byId("city-news-outlet-wrap");
    outletWrap.hidden=!socialNews||!feed;
    if(socialNews&&feed){
      const listed=Array.isArray(feed.outlets)?feed.outlets.filter(o=>typeof o?.name==="string"):[];
      const names=[...new Set([...listed.map(o=>o.name),...feed.posts.map(p=>p.publication).filter(Boolean)])];
      const chosen=listed.find(o=>o.name===newsOutlet);
      byId("city-news-outlet-note").textContent=chosen?.description||"";
      if(newsOutlet&&!names.includes(newsOutlet))newsOutlet="";
      const opts=[["","Все издания"],...names.map(n=>[n,n])];
      outlet.replaceChildren(...opts.map(([value,name])=>{const option=element("option",name);option.value=value;return option;}));
      outlet.value=newsOutlet;
    }
    byId("city-social-feature").hidden=socialNews||!feed?.creatorId&&!socialMature;
    const creator=feed?.authors.find(a=>a.id===feed.creatorId);
    byId("city-social-creator").textContent=creator?.name||"София";
    const avatar=byId("city-social-avatar");
    const person=creator&&data?.characters?.find(c=>c.characterId===creator.id);
    if(person&&avatar.dataset.id!==creator.id){avatar.dataset.id=creator.id;placeCityCharacterArt(avatar,person);}
    if(!creator&&!socialMature){avatar.replaceChildren();delete avatar.dataset.id;}
    byId("city-social-all").setAttribute("aria-pressed",String(!socialAuthor&&!socialMature&&!socialNews));
    byId("city-social-profile").setAttribute("aria-pressed",String(Boolean(creator&&socialAuthor===creator.id&&!socialMature)));
    byId("city-social-mature").textContent=socialMature?"Скрыть 18+":"Показать 18+";
    byId("city-social-mature").setAttribute("aria-pressed",String(socialMature));
    byId(socialNews?"city-news-refresh":"city-social-refresh").disabled=socialBusy;
    if(!feed)return;
    const authors=new Map(feed.authors.map(author=>[author.id,author]));
    const visible=feed.posts.filter(p=>p.mature===socialMature&&(!socialAuthor||p.characterId===socialAuthor)&&(!socialNews||!newsOutlet||p.publication===newsOutlet));
    for(const p of visible){
      const author=authors.get(p.characterId);
      if(!author&&!socialNews)continue;
      const article=element("article","","city-social-post"),line=element("div","","city-social-byline");
      article.dataset.postId=p.id;
      const name=socialNews?element("span",p.publication||(p.at===null?"Городской путеводитель":p.byline||"Новости города")):element("button",author.name,"secondary");
      if(!socialNews)name.addEventListener("click",()=>{socialAuthor=author.id;paintCitySocial();});
      const time=element("time",p.at===null?"":new Date(p.at).toISOString().slice(5,socialNews?10:16).replace("T"," · ")+" · игровое время");
      line.append(name,time);
      const like=element("button",p.liked?"♥ Нравится":"♡ Нравится","secondary");
      like.disabled=socialBusy;like.setAttribute("aria-pressed",String(p.liked));
      like.addEventListener("click",()=>toggleCitySocialLike(p));
      article.append(line);
      if(socialNews&&p.format)article.append(element("p",p.format,"city-news-gallery-hint"));
      if(socialNews&&p.byline&&p.byline!==p.publication)article.append(element("p",p.byline,"city-news-gallery-hint"));
      if(socialNews&&p.sponsored===true)article.append(element("p","Оплачено штабом Гранова","city-news-gallery-hint"));
      if(p.mature)article.append(element("p","18+ · Ночная редакция","city-social-locked"));
      article.append(element("h3",p.title));
      if(!socialNews&&p.editorial===true)article.append(element("p","Постановочная съёмка","city-news-gallery-hint"));
      const newsArt=(socialNews||p.editorial===true)&&!p.mature?(Array.isArray(p.gallery)?p.gallery.slice(0,12):[p.illustration]).map(id=>holidayArt.get(id)).filter(Boolean):[];
      const gallery=newsArt.length>1?element("div","","city-news-gallery"):article;
      if(gallery!==article){
        gallery.tabIndex=0;
        gallery.setAttribute("role","region");gallery.setAttribute("aria-label","Фотогалерея: "+p.title);
        article.append(element("p",newsArt.length+" кадров · листайте вправо","city-news-gallery-hint"),gallery);
      }
      for(const art of newsArt){
        const picture=element("figure","","city-social-look"),img=element("img");
        img.alt=art.alt;img.loading="lazy";img.decoding="async";img.src=art.src;
        picture.append(img);
        if(gallery!==article&&art.caption)picture.append(element("figcaption",art.caption));
        gallery.append(picture);
      }
      if(!p.mature&&illustratedGiftSkus.has(p.giftArt)){
        const photo=element("figure","","commerce-gift-thumb city-social-gift-photo");
        photo.dataset.giftArt=p.giftArt;photo.setAttribute("role","img");
        photo.setAttribute("aria-label",p.title);article.append(photo);
      }
      if(author?.id===feed.creatorId&&typeof p.scene==="string"){
        const picture=element("figure","","city-social-look");picture.hidden=true;article.append(picture);
        const mode=p.mature?"mature":"public",rev=socialGeneration;
        const key=mode+":"+p.scene;
        if(!socialSceneCache.has(key)){
          const pending=(async()=>{
            try{
              const response=await cityFetch("/city-social-art",{headers:{...cityAuthHeaders(),"X-City-Social-Mode":mode,"X-City-Social-Scene":p.scene},cache:"no-store"});
              if(!response.ok)return null;
              const blob=await response.blob();
              return blob.type==="image/webp"&&blob.size>0&&blob.size<=205000?blob:null;
            }catch{return null;}
          })();
          socialSceneCache.set(key,pending);
          void pending.then(blob=>{if(!blob&&socialSceneCache.get(key)===pending)socialSceneCache.delete(key);});
        }
        void socialSceneCache.get(key).then(blob=>{
          if(!blob||rev!==socialGeneration||!picture.isConnected||!socialWindow.open||socialMature!==p.mature)return;
          const img=element("img");img.alt="София в сюжете поста: "+p.title;img.decoding="async";
          const url=URL.createObjectURL(blob);
          img.addEventListener("load",()=>{URL.revokeObjectURL(url);if(picture.isConnected)picture.hidden=false;},{once:true});
          img.addEventListener("error",()=>URL.revokeObjectURL(url),{once:true});
          picture.append(img);img.src=url;
        });
      }
      const reactions=element("div","","city-social-actions");
      const comments=Array.isArray(p.comments)?p.comments:[];
      const commentButton=element("button",comments.length?"Комментарии ("+comments.length+")":"Комментировать","secondary");
      commentButton.setAttribute("aria-expanded",String(openSocialComments.has(p.id)));
      commentButton.addEventListener("click",()=>{
        if(openSocialComments.has(p.id))openSocialComments.delete(p.id);else openSocialComments.add(p.id);
        paintCitySocial();
      });
      reactions.append(like,commentButton);
      const crowd=p.background;
      if(crowd?.likes>0){
        const fmt=new Intl.NumberFormat("ru-RU");
        reactions.append(element("small",fmt.format(crowd.likes)+" лайков от горожан","muted"));
        if(crowd.commentCount>0){
          const crowdButton=element("button","Горожане ("+fmt.format(crowd.commentCount)+")","secondary");
          crowdButton.setAttribute("aria-expanded",String(openSocialComments.has(p.id)));
          crowdButton.addEventListener("click",()=>{
            if(openSocialComments.has(p.id))openSocialComments.delete(p.id);else openSocialComments.add(p.id);
            paintCitySocial();
          });
          reactions.append(crowdButton);
        }
      }
      if(!socialNews&&typeof p.relatedNewsId==="string"&&/^[a-f0-9]{32}$/u.test(p.relatedNewsId)){
        const original=element("button","Открыть интервью","secondary");
        original.addEventListener("click",async()=>{
          newsOutlet="";
          await openFeed(true);
          if(!newsWindow.open)return;
          const source=byId("city-news-posts").querySelector('[data-post-id="'+p.relatedNewsId+'"]');
          if(source)source.scrollIntoView({block:"start"});else socialNotice().textContent="Оригинал этого интервью сейчас не показан в новостях.";
        });
        reactions.append(original);
      }
      const body=element("p",p.text);
      if(socialNews&&p.byline&&/^Интервью/u.test(p.title))body.style.whiteSpace="pre-wrap";
      article.append(body,reactions);
      if(openSocialComments.has(p.id)){
        const thread=element("div","","city-social-comments");
        for(const c of comments){
          const comment=element("p",c.author+": "+c.text,c.replyTo?"social-thread-reply":"");
          if(c.author==="Макс"&&holidayArt.has("max")){
            const avatar=element("img","","city-max-comment-avatar");
            avatar.alt="";avatar.loading="lazy";avatar.src=holidayArt.get("max").src;
            comment.prepend(avatar);
          }
          thread.append(comment);
        }
        if(crowd?.samples?.length){
          thread.append(element("small","Из комментариев горожан","muted"));
          for(const row of crowd.samples)thread.append(element("p",row.author+": "+row.text));
        }
        const form=element("form","","city-social-comments"),input=element("textarea");
        const draft=socialDrafts.get(p.id)||{};
        input.maxLength=400;input.required=true;input.disabled=socialBusy;input.value=draft.text||"";
        input.setAttribute("aria-label","Комментарий");
        input.addEventListener("input",()=>socialDrafts.set(p.id,{text:input.value}));
        const submit=element("button","Отправить комментарий","secondary");
        submit.type="submit";submit.disabled=socialBusy;
        form.append(input,submit);form.addEventListener("submit",event=>{event.preventDefault();void submitSocialComment(p,input.value);});
        thread.append(form);article.append(thread);
      }
      posts.append(article);
    }
    if(!visible.length)posts.append(element("p","В этом разделе пока нет публикаций.","muted"));
  }
  async function loadCitySocial(){
    if(!activeFeedWindow().open||!hasCityIdentity())return;
    const rev=++socialGeneration,mode=socialMode();
    socialBusy=true;socialFeed=null;socialNotice().textContent="Загружаем публикации…";paintCitySocial();
    try{
      const response=await cityFetch("/city-social",{headers:{...cityAuthHeaders(),"X-City-Social-Mode":mode},cache:"no-store"});
      if(!response.ok)throw Error(String(response.status));
      const {feed}=await response.json();
      if(rev!==socialGeneration||!activeFeedWindow().open)return;
      if(!feed||!Array.isArray(feed.posts)||!Array.isArray(feed.authors)||feed.mature!==socialMature||Boolean(feed.news)!==socialNews)throw Error("invalid feed");
      socialFeed=feed;socialNotice().textContent=socialMature?"Закрытый раздел. Личные встречи сюда не публикуются.":"";
    }catch{if(rev===socialGeneration)socialNotice().textContent="Не удалось загрузить ленту. Попробуй обновить.";}
    finally{if(rev===socialGeneration){socialBusy=false;paintCitySocial();}}
  }
  async function toggleCitySocialLike(post){
    if(socialBusy||!activeFeedWindow().open||!hasCityIdentity())return;
    const rev=socialGeneration;
    socialBusy=true;paintCitySocial();
    try{
      const response=await cityFetch("/city-social-like",{method:"POST",headers:{...cityAuthHeaders(),"X-City-Social-Mode":socialMode(),"Content-Type":"application/json"},
        body:JSON.stringify({id:post.id,liked:!post.liked}),cache:"no-store"});
      if(!response.ok)throw Error(String(response.status));
      const result=await response.json();
      if(rev!==socialGeneration||!activeFeedWindow().open)return;
      if(result.ok!==true||typeof result.liked!=="boolean")throw Error("invalid reaction");
      post.liked=result.liked;
    }catch{if(rev===socialGeneration)socialNotice().textContent="Реакция не подтверждена. Обнови ленту.";}
    finally{if(rev===socialGeneration){socialBusy=false;paintCitySocial();}}
  }
  async function submitSocialComment(post,text){
    if(socialBusy||!text.trim()||!activeFeedWindow().open||!hasCityIdentity())return;
    const rev=socialGeneration,mode=socialMode(),draft=socialDrafts.get(post.id);
    const nonce=draft?.text===text&&draft.nonce?draft.nonce:crypto.randomUUID();
    socialDrafts.set(post.id,{text,nonce});
    socialBusy=true;paintCitySocial();
    try{
      const response=await cityFetch("/city-social-comment",{method:"POST",
        headers:{...cityAuthHeaders(),"X-City-Social-Mode":mode,"Content-Type":"application/json"},
        body:JSON.stringify({id:post.id,nonce,text}),cache:"no-store"});
      if(!response.ok)throw Error(String(response.status));
      const result=await response.json();
      if(rev!==socialGeneration||!activeFeedWindow().open)return;
      if(result.ok!==true||typeof result.comment?.id!=="string"||typeof result.comment?.text!=="string")throw Error("invalid comment");
      const old=post.comments||[];
      if(!old.some(c=>c.id===result.comment.id))post.comments=[...old,result.comment];
      socialDrafts.delete(post.id);
      socialNotice().textContent="";
    }catch{if(rev===socialGeneration)socialNotice().textContent="Комментарий не подтверждён. Можно повторить отправку.";}
    finally{if(rev===socialGeneration){socialBusy=false;paintCitySocial();}}
  }
  byId("city-news-outlet").addEventListener("change",event=>{newsOutlet=event.target.value;paintCitySocial();});
  function resetActiveFeed(){
    socialSceneCache.clear();socialGeneration++;socialBusy=false;socialFeed=null;
    socialAuthor="";socialMature=false;openSocialComments.clear();socialDrafts.clear();
    socialNotice().textContent="";
  }
  async function openFeed(news){
    if(!hasCityIdentity())return;
    if(activeFeedWindow().open&&socialNews===news)return;
    const previous=activeFeedWindow();
    resetActiveFeed();socialNews=news;
    if(previous.open)previous.close();
    activeFeedWindow().showModal();
    await loadCitySocial();
  }
  byId("open-city-news").addEventListener("click",()=>void openFeed(true));
  byId("open-city-social").addEventListener("click",()=>void openFeed(false));
  byId("close-city-social").addEventListener("click",()=>socialWindow.close());
  byId("close-city-news").addEventListener("click",()=>newsWindow.close());
  for(const win of [socialWindow,newsWindow])win.addEventListener("close",()=>{
    if(win!==activeFeedWindow()||win.open)return;
    resetActiveFeed();paintCitySocial();
  });
  byId("city-social-refresh").addEventListener("click",loadCitySocial);
  byId("city-news-refresh").addEventListener("click",loadCitySocial);
  byId("city-social-profile").addEventListener("click",()=>{
    if(!socialFeed?.creatorId)return;
    if(socialMature){socialAuthor=socialFeed.creatorId;socialMature=false;loadCitySocial();}
    else{socialAuthor=socialFeed.creatorId;paintCitySocial();}
  });
  byId("city-social-all").addEventListener("click",()=>{
    socialAuthor="";
    if(socialMature||socialNews){socialMature=false;socialNews=false;loadCitySocial();}
    else paintCitySocial();
  });
  byId("city-social-mature").addEventListener("click",()=>{
    socialAuthor="";socialMature=!socialMature;loadCitySocial();
  });
  const moreToggle=byId("city-more-toggle"),morePanel=byId("city-more-panel"),moreScrim=byId("city-more-scrim");
  function setMoreMenu(open,restoreFocus=false){
    morePanel.hidden=moreScrim.hidden=!open;
    moreToggle.setAttribute("aria-expanded",String(open));
    if(open)byId("city-more-close").focus?.();
    else if(restoreFocus)moreToggle.focus?.();
  }
  moreToggle.addEventListener("click",()=>setMoreMenu(morePanel.hidden));
  for(const id of ["city-more-close","city-more-scrim"])byId(id).addEventListener("click",()=>setMoreMenu(false,true));
  document.addEventListener?.("keydown",event=>{if(event.key==="Escape"&&!morePanel.hidden){setMoreMenu(false,true);event.preventDefault();}});
  function selectTab(id,refreshMap=true){
    const previous=activeTab;
    setMoreMenu(false);
    activeTab=id;
    if(id!=="phone-tab")renderMissedCalls();
    syncStoryFullscreen(id==="stories-tab"?transcriptData:null);
    if(id!=="bank-tab"){commerceOperation=null;businessStoryId=null;}
    if(id!=="map-tab"){
      if(mapWindow.open){mapResume=false;mapWindow.close();}
      closeLocationWindow();observationsOpen=false;byId("city-observations-toggle").setAttribute("aria-pressed","false");clearCityVisual();
    }
    renderCityVisual();
    syncPhoneScreen();
    byId("calendar").setAttribute("aria-selected",String(id==="calendar"));
    for(const key of navKeys)byId(key).setAttribute("aria-selected",String(key===(id==="calendar"?"map-tab":id==="bank-tab"?bankBack:id)));
    moreToggle.setAttribute("aria-selected",String(id==="settings-tab"||id==="journal"||id==="bank-tab"&&bankBack==="settings-tab"));
    for(const [key,panel] of [["map-tab","map-panel"],["characters-tab","characters-panel"],["stories-tab","stories-panel"],["phone-tab","phone-panel"],["bank-tab","city-bank-panel"],["settings-tab","settings-panel"]])byId(panel).hidden=id!==key;
    if(id==="settings-tab"&&!webSurface)refreshWebPairIfDue();
    byId("list-panel").hidden=!["journal","calendar"].includes(id);
    byId("screen-title").textContent=({"map-tab":"Новоленд","characters-tab":"Персонажи","stories-tab":"Истории","phone-tab":"Телефон","bank-tab":"Игровой банк","journal":"Журнал","calendar":"События","settings-tab":"Настройки"})[id];
    if(id==="journal"||id==="calendar"){byId("list-title").textContent=id==="calendar"?"Планы города":"Журнал перемещений";loadList(id);}
    else{listVersion++;if(id==="stories-tab"){if(previous!==id)wakeStoryRead();return loadStories();}if(id==="phone-tab"){
      paintPhoneSections();if(!byId("city-text-inbox").hidden)void loadCityText(true);
      byId("phone-panel").scrollIntoView?.({block:"start"});return loadPhone();
    }if(id==="bank-tab"){renderCommerce();return loadCommerce();}if(id==="map-tab"&&previous!=="map-tab"&&refreshMap)load();if(id==="characters-tab"&&data)renderCatalog(data.locations.find(x=>x.id===data.currentId));}
  }
  for(const key of navKeys)byId(key).addEventListener("click",()=>selectTab(key));
  byId("calendar").addEventListener("click",()=>selectTab("calendar"));
  for(const [key,value] of [["all-filter","all"],["places-filter","places"],["people-filter","people"],["meetings-filter","meetings"]])byId(key).addEventListener("click",()=>{if(!data||busy)return;cityFilter=value;if(value==="meetings")selected=data.currentId;render();});
  byId("map-scale").addEventListener("click",()=>{overviewMap=!overviewMap;if(data)render();});
  byId("show-map").addEventListener("click",()=>openMapWindow());
  byId("show-people").addEventListener("click",()=>selectTab("characters-tab"));
  byId("refresh").addEventListener("click",()=>["journal","calendar"].includes(activeTab)?loadList(activeTab):activeTab==="stories-tab"?loadStories():activeTab==="phone-tab"?loadPhone():activeTab==="bank-tab"?loadCommerce():load());
  for(const key of ["close","open-stories","open-settings","phone-return"])byId(key).addEventListener("click",()=>app?.close());
  byId("auto-refresh").addEventListener("click",()=>{
    if(autoTimer!==null){clearInterval(autoTimer);autoTimer=null;}else autoTimer=setInterval(()=>{if(!busy&&["map-tab","characters-tab"].includes(activeTab)&&!document.hidden)load();},60000);
    byId("auto-refresh").textContent=autoTimer===null?"Автообновление: выкл.":"Автообновление: вкл.";
    byId("auto-refresh").setAttribute("aria-pressed",String(autoTimer!==null));
  });
  let carState = null;
  let carBusy = false;
  let carTimer = null;
  const carPanel = byId("city-car-panel");
  const carDestination = byId("city-car-destination");
  const locationName = id => data?.locations.find(location => location.id === id)?.name || id;
  const parkingName = id => id === "home" ? "у дома" : locationName(id);

  function renderCarDestination() {
    const route = carState?.routes.find(item => item.destinationId === carDestination.value);
    byId("city-car-estimate").textContent = route
      ? "Парковка: " + parkingName(route.parkingId)
      : "";
    byId("city-car-drive").disabled = carBusy || !route;
  }

  function renderCar() {
    const status = carState?.status;
    byId("city-car-seat").hidden = status !== "parked";
    byId("city-car-seat").disabled = carBusy || !carState?.canSeat;
    byId("city-car-exit").hidden = !["seated", "arrived"].includes(status);
    byId("city-car-exit").disabled = carBusy;
    byId("city-car-drive").hidden = status !== "seated";
    carDestination.hidden = byId("city-car-destination-label").hidden = status !== "seated";
    carDestination.disabled = carBusy;
    if (!carState) return;

    const previousDestination = carDestination.value;
    const options = [element("option", "Выбери локацию")];
    options[0].value = "";
    for (const route of carState.routes) {
      const option = element("option", locationName(route.destinationId));
      option.value = route.destinationId;
      options.push(option);
    }
    carDestination.replaceChildren(...options);
    carDestination.value = carState.routes.some(route => route.destinationId === previousDestination) ? previousDestination : "";
    byId("city-car-state").textContent = ({
      parked: "Машина припаркована: " + parkingName(carState.parkingId) + (carState.canSeat ? "" : ". Чтобы поехать, вернись к машине и заверши активные действия."),
      seated: "Ты за рулём. Выбери пункт назначения.",
      driving: "В пути к локации «" + locationName(carState.destinationId) + "».",
      arrived: "Прибыли. Парковка: " + parkingName(carState.parkingId) + ". После выхода можно идти пешком.",
    })[status];
    const progress = byId("city-car-progress");
    progress.hidden = status !== "driving";
    if (status === "driving") {
      const start = Date.parse(carState.startedAt), end = Date.parse(carState.arrivesAt);
      progress.value = end > start ? Math.max(0, Math.min(100, 100 * (Date.now() - start) / (end - start))) : 0;
    }
    renderCarDestination();
  }

  function updateCarTimer() {
    const shouldPoll = !carPanel.hidden && carState?.status === "driving";
    if (shouldPoll && carTimer === null && typeof window.setInterval === "function") {
      carTimer = window.setInterval(() => { if (!document.hidden) void loadCar(); }, 3000);
    } else if (!shouldPoll && carTimer !== null) {
      window.clearInterval(carTimer);
      carTimer = null;
    }
  }

  async function loadCar(action = null) {
    if (carBusy || !hasCityIdentity()) return;
    carBusy = true;
    renderCar();
    try {
      const headers = { ...cityAuthHeaders() };
      if (action) {
        headers["X-City-Car-Action"] = action;
        headers["X-City-Car-Revision"] = String(carState.revision);
        if (action === "drive") headers["X-City-Car-Destination"] = carDestination.value;
      }
      const response = await cityFetch(action ? "/city-car-action" : "/city-car", { method: action ? "POST" : "GET", headers, cache: "no-store" });
      if (!response.ok && response.status !== 409) throw new Error("Car state unavailable");
      const result = await response.json();
      const changed = carState?.status !== result.car.status;
      carState = result.car;
      renderCar();
      renderCityVisual();
      if (!result.ok) byId("city-car-state").textContent = ({
        blocked: "Машина недоступна во время истории, звонка или перемотки.",
        changed: "Состояние машины обновилось. Проверь текущий этап.",
        route_unavailable: "Пункт назначения недоступен для машины.",
      })[result.code] || "Действие сейчас недоступно.";
      if (action === "drive" && result.ok) {
        selected = carState.parkingId;
        byId("city-car-state").textContent = "Прибыли: " + parkingName(carState.parkingId) + ".";
      }
      if (changed) void load();
    } catch {
      byId("city-car-state").textContent = "Не удалось подтвердить состояние машины. Открой карточку снова и проверь поездку.";
    } finally {
      carBusy = false;
      carDestination.disabled = !carState;
      byId("city-car-seat").disabled = !carState?.canSeat;
      byId("city-car-exit").disabled = !carState;
      renderCarDestination();
      updateCarTimer();
    }
  }

  function openCarPanel() {
    carPanel.hidden = false;
    byId("city-car-toggle").setAttribute("aria-expanded", "true");
    void loadCar();
  }
  byId("city-car-toggle").addEventListener("click", () => {
    if (carPanel.hidden) openCarPanel();
    else {
      carPanel.hidden = true;
      byId("city-car-toggle").setAttribute("aria-expanded", "false");
      updateCarTimer();
    }
  });
  carDestination.addEventListener("change", renderCarDestination);
  for (const action of ["seat", "drive", "exit"]) {
    byId("city-car-" + action).addEventListener("click", () => { if (carState) void loadCar(action); });
  }

  if(webSurface){
    for(const id of ["close","open-stories","open-settings","phone-return"])byId(id).hidden=true;
    byId("city-web-logout").hidden=false;
    const standalone=navigator.standalone===true||window.matchMedia("(display-mode: standalone)").matches;
    byId("city-web-install-guide").hidden=standalone;
    void openStandaloneCity();
  }else{
    app?.ready();app?.expand();load();
  }
})();
`;
