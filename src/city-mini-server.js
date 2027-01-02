import {cityCivicAsset,cityCivicPortrait} from "./city-civic-art.js";
import {readCityBackgroundPopulation} from "./city-background-population.js";
import {cityBusinessListing} from "./living-world/business-market-catalog.js";
import {cityHolidayClubAsset} from "./city-holiday-club-art.js";
import {cityHolidayBanner,activeHolidayEvents} from "./city-holiday-season.js";
import {cityNewYearParty} from "./night-club.js";
import {parseCityTextSend} from "./city-text-inbox.js";
import {parseCityFavorAction} from "./living-world/resident-favors.js";
import {readQuietPresenceActivity} from "./city-quiet-presence.js";
import {parseCitySceneOutfitView} from "./city-scene-outfits.js";
import {parseCitySofiaOutfitView} from "./city-sofia-outfit-context.js";
import {parseCitySocialComment} from "./city-social-comments.js";
import {isCitySocialScene} from "./city-social-art.js";
import {parseCitySocialLike} from "./city-social.js";
import { hasCityInitiativePresence } from "./city-initiative.js";
import { cityMeetingSceneForDisplay } from "./city-meetings.js";
import { permitsNeutralArt } from "./city-scene-selector.js";
import { verifyCityInitData } from "./city-mini-auth.js";
import { createCityWebAuth, readCityWebProof } from "./city-web-auth.js";
import { cityWebInstallAsset } from "./city-web-install.js";
import {sendStaticCityBody,staticCityBody} from "./city-web-static.js";
import { readCityResidentCreate } from "./city-resident-create.js";
import { cityMiniHtml, cityMiniWebHtml, cityMiniScript } from "./city-mini-page.js";
import { cityCutoutLooks, isCityPortraitLook, isCityFriendLook } from "./city-character-cutouts.js";
import {citySofiaId,isCitySofiaWardrobeLook} from "./city-sofia-wardrobe.js";
import {resolveCityStoryStage} from "./city-story-stage.js";
import {cityCompositionRoom,bedroomActionCompositions} from "./city-story-compositions.js";
import { cityGymAsset,cityGym3DAvailable } from "./city-gym-assets.js";
import { cityGiftAsset } from "./city-gift-art.js";
import { cityVenueAsset } from "./city-venue-art.js";
import { CITY_LOCATIONS, getCityLocation, validateCityMove, isSharedHomeLocation, isStripClubOpen, cityPlaceIdentity, isNegotiatedCityRoom } from "./city-navigation.js";
import { sanitizeCityProfile } from "./city-profile.js";
import { desireEdit, readDesire } from "./character-desire.js";
import { projectCityRelationshipEdges } from "./city-relationship-map.js";
import { sanitizeWorldLocation, sanitizePublicMovement, isPublicMovementLocation } from "./city-world-location.js";
import { validStoryCursor } from "./city-story-dialogue.js";
import { CITY_SKIP_HOURS, validCityClockRate } from "./city-clock.js";
import { sanitizeLivingWorldPreview } from "./living-world/live-preview.js";
import {PLAYER_INVITATION_VENUES,parseCityPlayerInvitation} from "./city-player-invitations.js";
import { parseCommercePhoneAction } from "./living-world/commerce-phone.js";

// These are compile-time public assets, not user data. Cache only the exact
// fingerprinted browser bundle; the entry document and all APIs remain no-store.
const cityScriptBody=staticCityBody(cityMiniScript,"application/javascript; charset=utf-8");
const cityScriptSearch="?v="+cityScriptBody.fingerprint;
const cityDocument=html=>staticCityBody(
  html.replace('src="/city-app.js"','src="/city-app.js'+cityScriptSearch+'"')
    .replace("__CITY_UI_BUILD__",cityScriptBody.fingerprint),
  "text/html; charset=utf-8",
);
const cityWebBody=cityDocument(cityMiniWebHtml);
const cityAppBody=cityDocument(cityMiniHtml);

const meetingId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const participationCursor=id=>typeof id==="string"&&/^[1-9][0-9]{0,18}$/.test(id)&&BigInt(id)<=9223372036854775807n;
const pngSignature=Buffer.from([137,80,78,71,13,10,26,10]);
function validCharacterCutout({bytes,contentType}={}){
  if(!Buffer.isBuffer(bytes)||bytes.length<24||bytes.length>512*1024)return false;
  if(contentType==="image/png")return bytes.subarray(0,8).equals(pngSignature)&&bytes.toString("ascii",12,16)==="IHDR";
  if(contentType==="image/webp")return bytes.toString("ascii",0,4)==="RIFF"&&
    bytes.toString("ascii",8,12)==="WEBP"&&["VP8 ","VP8L","VP8X"].includes(bytes.toString("ascii",12,16));
  return false;
}

export function projectParticipationControls(p){
 if(!isPublicMovementLocation(p?.locationId)||!Array.isArray(p?.actions))return null;
 const actions=p.actions.slice(0,100).filter(a=>a&&typeof a.characterId==="string"&&meetingId.test(a.characterId)&&["leave_scene","return_scene"].includes(a.action)).map(a=>({characterId:a.characterId,action:a.action,name:String(a.name||"Персонаж").slice(0,80)}));
 const offer=p.offer;
 const allowed=offer&&typeof offer.offerId==="string"&&/^\d{1,12}$/.test(offer.offerId)&&actions.some(a=>a.characterId===offer.characterId&&a.action===offer.action)&&
 (offer.action==="leave_scene"?["schedule","rest","personal"].includes(offer.reason):offer.action==="return_scene"&&offer.reason==="resume_conversation");
 return {locationId:p.locationId,actions,...(allowed?{offer:{characterId:offer.characterId,action:offer.action,reason:offer.reason,offerId:offer.offerId}}:{})};
}

export function createCityMiniHandler({ botToken, allowedUsers, loadState, moveState, npcOpening, meetState, loadCalendar, loadJournal, loadStories, storyAdultDefault = () => false, storyAction, loadStoryTranscript, loadStoryBackdrop, markStoryViewed, storyMessage, loadPhone, phoneAction, phoneMessage, cityText, cityFavors, desireAction, clockAction, carAction, commercePhone, playerInvitationAction, citySocial, citySocialArt, portraitOrigin, visualService, cityOutfits, operatorAccess = () => false, participationEnabled = () => false, isReady = () => true, createResident, hasCharacterCutout, residentPortraitCutouts = false, loadCharacterCutout, webAccessEnabled = false, webOrigin, directAccessHash, directUserId, webSessionSecret }) {
  const webAuth = createCityWebAuth({ enabled: webAccessEnabled, origin: webOrigin, botToken, allowedUsers, directAccessHash, directUserId, sessionSecret: webSessionSecret });
  const cutoutFlag=(id,portrait)=>{
    if(typeof loadCharacterCutout!=="function"||typeof id!=="string"||!meetingId.test(id))return {};
    try{return hasCharacterCutout?.(id)===true||(residentPortraitCutouts&&safePortrait(portrait))?{hasCutout:true}:{};}
    catch{return {};}
  };
  let imageOrigin = "";
  try {
    const origin = new URL(portraitOrigin);
    if(origin.protocol==="https:"&&!origin.username&&!origin.password) imageOrigin=origin.origin;
  }catch{}
  const safePortrait = (value,id) => {
    const civic=cityCivicPortrait(id,value);if(civic)return civic;
    try {
      const url=new URL(value);
      if(imageOrigin && url.origin===imageOrigin && !url.username && !url.password && url.pathname.startsWith("/storage/v1/object/public/character-portraits/") && !url.search && !url.hash)return url.href;
    }catch{}
    return null;
  };
  const headers = {
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "content-security-policy": "default-src 'none'; script-src 'self' https://telegram.org; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:"+(imageOrigin?" "+imageOrigin:"")+"; base-uri 'none'; form-action 'none'",
  };
  const webRoutes = new Map([
    ["/city-web","GET"],["/city-web-pair-link","POST"],["/city-web-exchange","POST"],
    ["/city-web-session","GET"],["/city-web-logout","POST"],
  ]);
  const webHeaders = {...headers,
    "content-security-policy":headers["content-security-policy"].replace(" https://telegram.org","")+"; frame-ancestors 'none'; manifest-src 'self'",
    "x-frame-options":"DENY",
    "x-robots-tag":"noindex, nofollow",
  };
  return function handle(request, response, path) {
    const installAsset = cityWebInstallAsset(path);
    if(installAsset){
      if(!webAuth)return false;
      if(!["GET","HEAD"].includes(request.method)){
        response.writeHead(405,{...webHeaders,allow:"GET, HEAD"});response.end();return true;
      }
      const {bytes,contentType}=installAsset;
      response.writeHead(200,{...webHeaders,"content-type":contentType,"content-length":bytes.length,
        "cache-control":"public, max-age=3600"});
      response.end(request.method==="HEAD"?undefined:bytes);return true;
    }
    if(path==="/city-app-version"){
      const ok=request.method==="GET";
      response.writeHead(ok?200:405,{...headers,"content-type":"application/json; charset=utf-8",...(!ok?{allow:"GET"}:{})});
      response.end(JSON.stringify(ok?{build:cityScriptBody.fingerprint}:{error:"method_not_allowed"}));
      return true;
    }
    if(webRoutes.has(path)){
      if(!webAuth)return false;
      const sendWeb=(status,body,more={})=>{
        response.writeHead(status,{...webHeaders,"content-type":"application/json; charset=utf-8",...more});
        response.end(JSON.stringify(body));
      };
      if(request.method!==webRoutes.get(path)){sendWeb(405,{error:"method_not_allowed"},{allow:webRoutes.get(path)});return true;}
      if(path==="/city-web"){
        sendStaticCityBody(request,response,cityWebBody,webHeaders);
        return true;
      }
      if(path==="/city-web-pair-link"){
        const id=verifyCityInitData(request.headers["x-telegram-init-data"],botToken,allowedUsers);
        if(id===null){sendWeb(401,{error:"unauthorized"});return true;}
        if(!webAuth.browserRequest(request)){sendWeb(403,{error:"invalid_origin"});return true;}
        if(!isReady()){sendWeb(503,{error:"not_ready"});return true;}
        const link=webAuth.issue(id);
        if(link)sendWeb(200,link);
        else sendWeb(429,{error:"too_many_pending_links"});
        return true;
      }
      if(!webAuth.browserRequest(request)||
        (request.method==="POST"&&!webAuth.sameOrigin(request))){
        sendWeb(403,{error:"invalid_origin"});return true;
      }
      if(path==="/city-web-exchange"){
        if(!isReady()){sendWeb(503,{error:"not_ready"});return true;}
        void readCityWebProof(request).then(({status,proof})=>{
          if(status!==200){sendWeb(status,{error:"invalid_request"},status===413?{connection:"close"}:{});return;}
          const cookie=webAuth.exchange(proof);
          if(!cookie){sendWeb(401,{error:"invalid_pairing"});return;}
          sendWeb(200,{ok:true},{"set-cookie":cookie});
        }).catch(()=>{if(!response.headersSent&&!response.destroyed)sendWeb(400,{error:"invalid_request"});});
        return true;
      }
      if(path==="/city-web-logout"){
        sendWeb(200,{ok:true},{"set-cookie":webAuth.clear});return true;
      }
      if(webAuth.identify(request.headers.cookie)===null){sendWeb(401,{error:"unauthorized"});return true;}
      sendWeb(200,{ok:true});
      return true;
    }
    // Static code and originally authored demo meshes; no world records, photos, or presence.
    const gym=cityGymAsset(path);
    if(gym){
      if(!["GET","HEAD"].includes(request.method)){
        response.writeHead(405,{...headers,allow:"GET, HEAD"});response.end();return true;
      }
      response.writeHead(200,{...headers,"content-type":"application/javascript; charset=utf-8",
        "content-length":gym.length,"cache-control":"public, max-age=3600"});
      response.end(request.method==="HEAD"?undefined:gym);return true;
    }
    // These content-addressed, bundled backgrounds contain no world or character data.
    const venueArt = cityVenueAsset(path) ?? cityGiftAsset(path) ?? cityHolidayClubAsset(path) ?? cityCivicAsset(path);
    if (venueArt) {
      if (!["GET", "HEAD"].includes(request.method)) {
        response.writeHead(405, { ...headers, allow: "GET, HEAD" });
        response.end();
        return true;
      }
      response.writeHead(200, {
        ...headers,
        "cache-control": "public, max-age=31536000, immutable",
        "content-type": "image/webp",
        "content-length": venueArt.length,
      });
      response.end(request.method === "HEAD" ? undefined : venueArt);
      return true;
    }
    if (!["/city-favors","/city-favor-action","/city-app","/city-app.js","/city-api","/city-move","/city-meet","/city-npc-opening","/city-calendar","/city-journal","/city-stories","/city-phone","/city-text","/city-phone-action","/city-phone-message","/city-text-send","/city-story-action","/city-story-transcript","/city-story-backdrop","/city-story-message","/city-desire","/city-clock-skip","/city-car","/city-car-action","/city-visual","/city-scene-image","/city-location-backdrop","/city-character-outfit","/city-character-cutout","/city-commerce","/city-commerce-action","/city-character-create","/city-player-invitation","/city-social","/city-social-like","/city-social-comment","/city-social-art"].includes(path)) return false;
    const send = (status,type,body) => {
      response.writeHead(status,{...headers,"content-type":type+"; charset=utf-8"});
      response.end(body);
    };
    const json = (status,body) => send(status,"application/json",JSON.stringify(body));
    if(request.method!==(["/city-favor-action","/city-move","/city-meet","/city-npc-opening","/city-phone-action","/city-phone-message","/city-text-send","/city-story-action","/city-story-message","/city-desire","/city-clock-skip","/city-car-action","/city-commerce-action","/city-character-create","/city-player-invitation","/city-social-like","/city-social-comment"].includes(path)?"POST":"GET")){json(405,{error:"method_not_allowed"});return true;}
    if(path==="/city-app"){sendStaticCityBody(request,response,cityAppBody,headers);return true;}
    if(path==="/city-app.js"){
      const versioned=request.url==="/city-app.js"+cityScriptSearch;
      sendStaticCityBody(request,response,cityScriptBody,headers,
        versioned?"public, max-age=31536000, immutable":"no-store");
      return true;
    }
    const initData=request.headers["x-telegram-init-data"];
    const telegramIdentity=initData!==undefined;
    const userId=telegramIdentity ? verifyCityInitData(initData,botToken,allowedUsers) : webAuth?.identify(request.headers.cookie)??null;
    if(userId===null){json(401,{error:"unauthorized"});return true;}
    if(!telegramIdentity&&(!webAuth.browserRequest(request)||(request.method==="POST"&&!webAuth.sameOrigin(request)))){
      json(403,{error:"invalid_origin"});return true;
    }
    if(!isReady()){json(503,{error:"not_ready"});return true;}
    if(path==="/city-favors"||path==="/city-favor-action"){
      if(typeof cityFavors!=="function"){json(503,{error:"unavailable"});return true;}
      void (async()=>{
        let payload=null;
        if(path==="/city-favor-action"){
          if(!/^application\/json(?:\s*;|$)/i.test(String(request.headers["content-type"]||""))){json(415,{error:"invalid_content_type"});return;}
          let bytes=0;const chunks=[];
          for await(const chunk of request){
            bytes+=chunk.length;
            if(bytes>4096){json(413,{error:"request_too_large"});return;}
            chunks.push(chunk);
          }
          try{payload=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{}
          if(!parseCityFavorAction(payload)){json(400,{error:"invalid_favor"});return;}
        }
        const data=await cityFavors(userId,payload);
        json(data?data.ok?200:409:503,data||{error:"unavailable"});
      })().catch(()=>{if(!response.headersSent)json(503,{error:"unavailable"});});
      return true;
    }
    if(path==="/city-social-art"){
      const mode=request.headers["x-city-social-mode"],scene=request.headers["x-city-social-scene"];
      if(!["public","mature"].includes(mode)||!isCitySocialScene(scene,mode==="mature")){json(404,{error:"unavailable"});return true;}
      void Promise.resolve().then(()=>citySocialArt?.(userId,scene,mode==="mature")).then(art=>{
        if(!art||!Buffer.isBuffer(art.bytes)||art.contentType!=="image/webp"||!art.bytes.length||art.bytes.length>205000){json(404,{error:"unavailable"});return;}
        response.writeHead(200,{...headers,"content-type":"image/webp","content-length":art.bytes.length});
        response.end(art.bytes);
      }).catch(()=>{if(!response.headersSent&&!response.destroyed)json(503,{error:"unavailable"});});
      return true;
    }
    if(["/city-social","/city-social-like","/city-social-comment"].includes(path)){
      if(typeof citySocial!=="function"){json(404,{error:"unavailable"});return true;}
      const mode=request.headers["x-city-social-mode"];
      if(!["public","mature","news"].includes(mode)){json(400,{error:"invalid_feed"});return true;}
      void (async()=>{
        let action=null;
        const commenting=path==="/city-social-comment";
        if(path!=="/city-social"){
          if(!/^application\/json(?:\s*;|$)/i.test(String(request.headers["content-type"]||""))){json(415,{error:"invalid_content_type"});return;}
          let size=0;const chunks=[];
          for await(const chunk of request){size+=chunk.length;if(size>(commenting?3000:256)){json(413,{error:"too_large"});return;}chunks.push(chunk);}
          try{action=(commenting?parseCitySocialComment:parseCitySocialLike)(JSON.parse(Buffer.concat(chunks).toString("utf8")));}catch{}
          if(!action){json(400,{error:"invalid_action"});return;}
        }
        const result=await citySocial(userId,mode==="mature",action,mode==="news");
        if(!result){json(action?409:503,{ok:false,error:"unavailable"});return;}
        json(200,action?(commenting?{ok:true,comment:result.comment}:{ok:true,liked:result.liked===true}):{ok:true,feed:result});
      })().catch(()=>{if(!response.headersSent&&!response.destroyed)json(503,{error:"unavailable"});});
      return true;
    }
    if(path==="/city-player-invitation"){
      if(typeof playerInvitationAction!=="function"){json(404,{error:"unavailable"});return true;}
      void (async()=>{
        if(!/^application\/json(?:\s*;|$)/i.test(String(request.headers["content-type"]||""))){json(415,{error:"invalid_content_type"});return;}
        let size=0;const chunks=[];
        for await(const chunk of request){
          size+=chunk.length;
          if(size>768){json(413,{error:"too_large"});return;}
          chunks.push(chunk);
        }
        let body;
        try{body=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{json(400,{error:"invalid_json"});return;}
        const action=parseCityPlayerInvitation(body);
        if(!action){json(400,{error:"invalid_action"});return;}
        const result=await playerInvitationAction(userId,action);
        json(result?.ok?200:409,{ok:Boolean(result?.ok),message:String(result?.message||"").slice(0,200),
          ...(result?.ok&&meetingId.test(result.storyId||"")?{storyId:result.storyId}:{})});
      })().catch(()=>{if(!response.headersSent&&!response.destroyed)json(503,{error:"unavailable"});});
      return true;
    }
    if(path==="/city-character-create"){
      if(typeof createResident!=="function"){json(404,{error:"unavailable"});return true;}
      void (async()=>{
        const {status,error,resident}=await readCityResidentCreate(request);
        if(status!==200){
          if(status===413){
            response.writeHead(status,{...headers,"content-type":"application/json; charset=utf-8",connection:"close"});
            response.end(JSON.stringify({error}));
          }else json(status,{error});
          return;
        }
        const result=await createResident(userId,resident);
        if(result?.error==="duplicate_name"||result?.error==="roster_full"||result?.error==="busy"){json(409,{error:result.error});return;}
        if(!meetingId.test(result?.characterId??"")||result?.name!==resident.name){json(503,{error:"unavailable"});return;}
        json(201,{ok:true,characterId:result.characterId,name:result.name});
      })().catch(()=>{if(!response.headersSent&&!response.destroyed)json(503,{error:"unavailable"});});
      return true;
    }
    if(path==="/city-commerce"||path==="/city-commerce-action"){
      if(typeof commercePhone!=="function"){json(404,{error:"unavailable"});return true;}
      void (async()=>{
        let action=null;
        if(path==="/city-commerce-action"){
          if(!/^application\/json(?:\s*;|$)/i.test(String(request.headers["content-type"]||""))){json(415,{error:"invalid_content_type"});return;}
          let size=0;const chunks=[];
          for await(const chunk of request){
            size+=chunk.length;
            if(size>8192){json(413,{error:"too_large"});return;}
            chunks.push(chunk);
          }
          let body;
          try{body=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{json(400,{error:"invalid_json"});return;}
          action=parseCommercePhoneAction(body);
          if(!action){json(400,{error:"invalid_action"});return;}
        }
        const result=await commercePhone(userId,action);
        if(!result){json(404,{error:"unavailable"});return;}
        json(result.ok?200:409,result);
      })().catch(()=>{if(!response.headersSent)json(503,{error:"unavailable"});});
      return true;
    }
    if(path==="/city-character-cutout"){
      const characterId=request.headers["x-city-character"];
      if(typeof characterId!=="string"||!meetingId.test(characterId)){json(400,{error:"invalid_character"});return true;}
      if(typeof loadCharacterCutout!=="function"){json(404,{error:"unavailable"});return true;}
      const look=request.headers["x-city-outfit-look"];
      if(look!==undefined&&!cityCutoutLooks.includes(look)&&!isCityFriendLook(characterId,look)&&!isCityPortraitLook(characterId,look)&&!(characterId===citySofiaId&&isCitySofiaWardrobeLook(look))){json(400,{error:"invalid_look"});return true;}
      void Promise.resolve().then(()=>loadCharacterCutout(userId,characterId,look)).then(result=>{
        if(!result||!validCharacterCutout(result)){json(404,{error:"unavailable"});return;}
        response.writeHead(200,{...headers,"content-type":result.contentType,"content-length":result.bytes.length});
        response.end(result.bytes);
      }).catch(()=>{if(!response.headersSent&&!response.destroyed)json(503,{error:"unavailable"});});
      return true;
    }
    if(path==="/city-character-outfit"){
      const characterId=request.headers["x-city-character"];
      if(typeof characterId!=="string"||!meetingId.test(characterId)){json(400,{error:"invalid_character"});return true;}
      if(!cityOutfits){json(404,{error:"unavailable"});return true;}
      void Promise.resolve().then(()=>cityOutfits.get(userId,characterId)).then(result=>{
        if(result?.pending){json(202,{status:"pending"});return;}
        if(!result){json(404,{error:"unavailable"});return;}
        response.writeHead(200,{...headers,"content-type":result.contentType,"content-length":result.bytes.length,
          "x-city-outfit-location":result.locationId});response.end(result.bytes);
      }).catch(()=>json(503,{error:"unavailable"}));return true;
    }
    if(path==="/city-visual"){
      if(typeof visualService?.project!=="function"){json(200,{status:"unknown",assetId:null,illustration:null});return true;}
      void Promise.resolve().then(()=>visualService.project(userId)).then(result=>{
        const status=["observed","unknown","unavailable"].includes(result?.status)?result.status:"unknown";
        const assetId=meetingId.test(String(result?.assetId||""))&&status!=="unavailable"?result.assetId:null;
        const illustration=assetId&&["exact","environment","group"].includes(result?.illustration)&&!(result.illustration==="exact"&&status!=="observed")?result.illustration:null;
        const locationId=CITY_LOCATIONS.some(loc=>loc.id===result?.locationId&&permitsNeutralArt(loc)&&(!loc.private||illustration==="environment"))?result.locationId:null;
        const clockRevision=Number.isSafeInteger(result?.clockRevision)&&result.clockRevision>=0?result.clockRevision:null;
        const ttlMs=Number.isFinite(result?.ttlMs)?Math.max(0,Math.min(illustration==="environment"?120000:15000,Math.floor(result.ttlMs))):0;
        const usable=Boolean(locationId&&ttlMs&&illustration);
        json(200,{status,assetId:usable?assetId:null,illustration:usable?illustration:null,locationId,clockRevision,ttlMs:usable?ttlMs:0,...(usable&&illustration==="environment"&&result.lightingFallback===true?{lightingFallback:true}:{})});
      }).catch(()=>json(503,{error:"unavailable"}));return true;
    }
    if(path==="/city-location-backdrop"){
      const id=request.headers["x-city-location"];
      if(typeof id!=="string"||!CITY_LOCATIONS.some(loc=>loc.id===id&&permitsNeutralArt(loc))){json(404,{error:"unavailable"});return true;}
      if(typeof visualService?.backdrop!=="function"){json(404,{error:"unavailable"});return true;}
      void Promise.resolve().then(()=>visualService.backdrop(userId,id)).then(result=>{
        if(!result||!Buffer.isBuffer(result.bytes)||result.bytes.length>8*1024*1024||
          !["image/png","image/jpeg","image/webp"].includes(result.contentType)){json(404,{error:"unavailable"});return;}
        response.writeHead(200,{...headers,"content-type":result.contentType,"content-length":result.bytes.length});
        response.end(result.bytes);
      }).catch(()=>json(503,{error:"unavailable"}));return true;
    }
    if(path==="/city-scene-image"){
      const assetId=request.headers["x-city-asset-id"];
      if(typeof assetId!=="string"||!meetingId.test(assetId)){json(400,{error:"invalid_asset"});return true;}
      if(typeof visualService?.image!=="function"){json(404,{error:"unavailable"});return true;}
      void Promise.resolve().then(()=>visualService.image(userId,assetId)).then(result=>{
        if(!result||!Buffer.isBuffer(result.bytes)||result.bytes.length>8*1024*1024||!["image/png","image/jpeg","image/webp"].includes(result.contentType)){json(404,{error:"unavailable"});return;}
        response.writeHead(200,{...headers,"content-type":result.contentType,"content-length":result.bytes.length});response.end(result.bytes);
      }).catch(()=>json(503,{error:"unavailable"}));return true;
    }
    if (path === "/city-car" || path === "/city-car-action") {
      if (typeof carAction !== "function") { json(503, { error: "unavailable" }); return true; }
      const action = path === "/city-car-action" ? request.headers["x-city-car-action"] : null;
      const revision = request.headers["x-city-car-revision"];
      const destinationId = request.headers["x-city-car-destination"];
      if (path === "/city-car-action" && (
        !["seat", "drive", "exit"].includes(action) || typeof revision !== "string" || !/^\d{1,10}$/.test(revision)
        || (action === "drive" && !CITY_LOCATIONS.some(location => location.id === destinationId))
      )) {
        json(400, { error: "invalid_car_action" });
        return true;
      }
      void Promise.resolve().then(() => carAction(userId, action, Number(revision), destinationId)).then(result => {
        json(result.ok ? 200 : 409, result);
      }).catch(() => json(503, { error: "unavailable" }));
      return true;
    }
    if(path==="/city-clock-skip"){
      if(typeof clockAction!=="function"){json(503,{error:"unavailable"});return true;}
      const hours=request.headers["x-city-skip-hours"],revision=request.headers["x-city-clock-revision"];
      if(typeof hours!=="string"||!CITY_SKIP_HOURS.includes(Number(hours))||
        typeof revision!=="string"||!/^\d{1,15}$/.test(revision)||!Number.isSafeInteger(Number(revision))){
        json(400,{error:"invalid_clock_skip"});return true;
      }
      void Promise.resolve().then(()=>clockAction(userId,Number(hours),Number(revision))).then(result=>{
        json(result?200:409,{ok:Boolean(result)});
      }).catch(()=>json(503,{error:"unavailable"}));
      return true;
    }
    if(path==="/city-desire"){
      if(typeof desireAction!=="function"){json(503,{error:"unavailable"});return true;}
      if(!/^application\/json(?:\s*;|$)/i.test(String(request.headers["content-type"]||""))){json(415,{error:"invalid_content_type"});return true;}
      void (async()=>{
        let bytes=0;const chunks=[];let tooLarge=false;
        for await(const chunk of request){bytes+=chunk.length;if(bytes>4096){tooLarge=true;continue;}chunks.push(chunk);}
        if(tooLarge){json(413,{error:"too_large"});return;}
        let body;try{body=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{json(400,{error:"invalid_json"});return;}
        const edit=desireEdit(body);
        if(!edit){json(400,{error:"invalid_desire"});return;}
        const result=await desireAction(userId,edit);
        json(result?200:409,result?{ok:true,desire:readDesire(result)}:{ok:false});
      })().catch(()=>{if(!response.headersSent)json(503,{error:"unavailable"});});return true;
    }
    if(path==="/city-phone"){
      if(typeof loadPhone!=="function"){json(503,{error:"unavailable"});return true;}
      void Promise.resolve().then(()=>loadPhone(userId)).then(state=>{
        const projectCall=row=>({id:row.id,characterId:row.characterId,name:String(row.name||"Персонаж").slice(0,80),
          status:row.status,direction:row.direction,startedAt:row.startedAt,endedAt:row.endedAt||null,...(row.returned===true&&{returned:true}),...cutoutFlag(row.characterId)});
        json(200,{blocked:Boolean(state.blocked),
          contacts:state.contacts.slice(0,100).filter(c=>meetingId.test(String(c.id||""))).map(c=>({id:c.id,name:String(c.name||"").slice(0,80),portraitUrl:safePortrait(c.portraitUrl,c.id),...cutoutFlag(c.id,c.portraitUrl)})),
          live:state.live.slice(0,50).filter(c=>meetingId.test(String(c.id||""))&&["active","ringing","held"].includes(c.status)).map(projectCall),
          recent:state.recent.slice(0,30).filter(c=>meetingId.test(String(c.id||""))).map(projectCall),
          dialogue:state.dialogue&&meetingId.test(String(state.dialogue.callId||""))?{
            callId:state.dialogue.callId,name:String(state.dialogue.name||"Персонаж").slice(0,80),
            handoff:Boolean(state.dialogue.handoff),callback:Boolean(state.dialogue.callback),lastId:state.dialogue.lastId?String(state.dialogue.lastId):null,
            messages:(state.dialogue.messages||[]).slice(-60).filter(m=>["user","character"].includes(m.speaker)).map(m=>({speaker:m.speaker,text:String(m.text||"").slice(0,16000),createdAt:m.createdAt}))
          }:null});
      }).catch(()=>json(503,{error:"unavailable"}));return true;
    }
    if(path==="/city-phone-message"){
      if(typeof phoneMessage!=="function"){json(503,{error:"unavailable"});return true;}
      if(!/^application\/json(?:\s*;|$)/i.test(String(request.headers["content-type"]||""))){json(415,{error:"invalid_content_type"});return true;}
      void (async()=>{
        let bytes=0;const chunks=[];
        for await(const chunk of request){
          bytes+=chunk.length;
          if(bytes>12000){json(413,{error:"message_too_large"});return;}
          chunks.push(chunk);
        }
        let body;
        try{body=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{json(400,{error:"invalid_json"});return;}
        const {callId,message,lastId}=body||{};
        if(typeof callId!=="string"||!meetingId.test(callId)||typeof message!=="string"||!message.trim()||message.length>2000||
          !(lastId===null||(typeof lastId==="string"&&/^[a-zA-Z0-9-]{1,80}$/.test(lastId)))){json(400,{error:"invalid_message"});return;}
        const ok=await phoneMessage(userId,callId,message.trim(),lastId);
        json(ok?200:409,{ok:Boolean(ok)});
      })().catch(()=>{if(!response.headersSent)json(503,{error:"unavailable"});});return true;
    }
    if(path==="/city-text"||path==="/city-text-send"){
      if(typeof cityText!=="function"){json(503,{error:"unavailable"});return true;}
      void (async()=>{
        let payload;
        if(path==="/city-text-send"){
          if(!/^application\/json(?:\s*;|$)/i.test(String(request.headers["content-type"]||"")))
            {json(415,{error:"invalid_content_type"});return;}
          let bytes=0;const chunks=[];
          for await(const chunk of request){bytes+=chunk.length;if(bytes>6500){json(413,{error:"message_too_large"});return;}chunks.push(chunk);}
          try{payload=parseCityTextSend(JSON.parse(Buffer.concat(chunks).toString("utf8")));}catch{payload=null;}
          if(!payload){json(400,{error:"invalid_city_text"});return;}
        }
        const state=await cityText(userId,payload);
        json(state?200:409,state||{error:"unavailable"});
      })().catch(()=>{if(!response.headersSent)json(503,{error:"unavailable"});});
      return true;
    }
    if(path==="/city-phone-action"){
      const action=request.headers["x-phone-action"],id=request.headers["x-phone-id"];
      if(!["start","hold","hangup","accept","decline","resume","discuss","callback"].includes(action)||typeof id!=="string"||!(action==="discuss"?/^[0-9a-f]{32}$/u:meetingId).test(id)){
        json(400,{error:"invalid_phone_action"});return true;
      }
      if(typeof phoneAction!=="function"){json(503,{error:"unavailable"});return true;}
      void Promise.resolve().then(()=>phoneAction(userId,action,id)).then(result=>{
        const ok=result===true||result?.ok===true;
        json(ok?200:409,{ok,...(!ok&&typeof result?.reason==="string"&&{reason:result.reason})});
      }).catch(()=>json(503,{error:"unavailable"}));
      return true;
    }
    if(path==="/city-story-message"){
      if(typeof storyMessage!=="function"){json(503,{error:"unavailable"});return true;}
      if(!/^application\/json(?:\s*;|$)/i.test(String(request.headers["content-type"]||""))){json(415,{error:"invalid_content_type"});return true;}
      void (async()=>{
        let bytes=0;const chunks=[];let tooLarge=false;
        for await(const chunk of request){bytes+=chunk.length;if(bytes>12000){tooLarge=true;continue;}chunks.push(chunk);}
        if(tooLarge){json(413,{error:"too_large"});return;}
        let body;try{body=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{json(400,{error:"invalid_json"});return;}
        const {id,lastId,message,resumeId=null,sofiaOutfitView,sceneOutfitView}=body||{};
        const resume=typeof resumeId==="string"&&/^\d{1,20}$/.test(resumeId);
        if(typeof id!=="string"||!meetingId.test(id)||!validStoryCursor(lastId)||(resumeId!==null&&!resume)||(!resume&&(typeof message!=="string"||!message.trim()||message.length>2000))){json(400,{error:"invalid_message"});return;}
        const wardrobeView=parseCitySofiaOutfitView(sofiaOutfitView);
        const sceneView=parseCitySceneOutfitView(sceneOutfitView);
        const result=sceneView?await storyMessage(userId,id,lastId,resume?"":message.trim(),resume?resumeId:null,wardrobeView,sceneView):
          wardrobeView?await storyMessage(userId,id,lastId,resume?"":message.trim(),resume?resumeId:null,wardrobeView):
          resume?await storyMessage(userId,id,lastId,"",resumeId):await storyMessage(userId,id,lastId,message.trim());
        json(result.ok ? (result.processing ? 202 : 200) : 409,{ok:Boolean(result.ok),...(result.processing === true ? { processing: true } : {}),message:String(result.message||"").slice(0,400),...(typeof result.warning==="string"?{warning:result.warning.slice(0,160)}:{})});
      })().catch(()=>{if(!response.headersSent)json(503,{error:"unavailable"});});return true;
    }
    if(path==="/city-story-backdrop"){
      const id=request.headers["x-story-id"];
      if(typeof id!=="string"||!meetingId.test(id)){json(400,{error:"invalid_story_id"});return true;}
      if(typeof loadStoryBackdrop!=="function"){json(404,{error:"unavailable"});return true;}
      const expectedLocation=request.headers["x-story-location"];
      if(expectedLocation!==undefined&&(typeof expectedLocation!=="string"||!permitsNeutralArt(getCityLocation(expectedLocation)))){
        json(400,{error:"invalid_story_location"});return true;
      }
      const candidate=request.headers["x-story-composition"];
      const composition=expectedLocation&&cityCompositionRoom(candidate)===expectedLocation?candidate:undefined;
      void Promise.resolve().then(()=>loadStoryBackdrop(userId,id,expectedLocation,composition)).then(result=>{
        if(!result||!Buffer.isBuffer(result.bytes)||!result.bytes.length||result.bytes.length>8*1024*1024||!["image/png","image/jpeg","image/webp"].includes(result.contentType)){json(404,{error:"unavailable"});return;}
        if(result.composition!==undefined&&(!composition||result.composition!==composition)){json(404,{error:"unavailable"});return;}
        response.writeHead(200,{...headers,
          ...(result.composition?{"X-City-Story-Composition":composition}:{}),
          "content-type":result.contentType,"content-length":result.bytes.length});
        response.end(result.bytes);
      }).catch(()=>{if(!response.headersSent&&!response.destroyed)json(503,{error:"unavailable"});});
      return true;
    }
    if(path==="/city-story-transcript"){
      const id=request.headers["x-story-id"];
      if(typeof id!=="string"||!meetingId.test(id)){json(400,{error:"invalid_story_id"});return true;}
      if (request.headers["x-story-presence"] === "1" && typeof markStoryViewed === "function") {
        markStoryViewed(userId, id);
        json(200, { ok: true });
        return true;
      }
      if(typeof loadStoryTranscript!=="function"){json(503,{error:"unavailable"});return true;}
      void Promise.resolve().then(()=>loadStoryTranscript(userId,id)).then(story=>{
        if(!story||story.id!==id){json(404,{error:"not_found"});return;}
        if (story.active) markStoryViewed?.(userId, id);
        const resolvedStage=Object.hasOwn(story,"stageLocationId")?getCityLocation(story.stageLocationId):resolveCityStoryStage(story);
        const stage=typeof loadStoryBackdrop==="function"&&permitsNeutralArt(resolvedStage)&&story.participants?.some(p=>meetingId.test(String(p.characterId||"")))?resolvedStage:null;
        json(200,{id,...(stage?{stage:{id:stage.id,name:stage.name,parent:stage.parent||null,...(stage.id==="homebathroom"&&story.active&&story.postShower===true?{postShower:true}:{}),...(stage.id==="homebedroom"&&story.active&&Object.hasOwn(bedroomActionCompositions,story.bedroomMoment)?{bedroomMoment:story.bedroomMoment}:{})}}:{}),title:String(story.title||"История").slice(0,200),scene:String(cityMeetingSceneForDisplay(story.title, story.scene)||"").slice(0,4000),active:Boolean(story.active),adultMode:story.adultMode===true,...(story.processing === true ? { processing: true } : {}),...(story.finalizing === true ? { finalizing: true } : {}),hasOlder:Boolean(story.hasOlder),
          lastId:validStoryCursor(story.lastId)?story.lastId:null,pendingTurnId:story.active&&typeof story.pendingTurnId==="string"&&/^\d{1,20}$/.test(story.pendingTurnId)?story.pendingTurnId:null,blocked:Boolean(story.blocked)||!validStoryCursor(story.lastId),blockReason:String(story.blockReason||"").slice(0,400),
          participants:(story.participants||[]).slice(0,100).map(p=>({...(meetingId.test(String(p.characterId||""))?{characterId:p.characterId}:{}),name:String(p.name||"Персонаж").slice(0,80),portraitUrl:safePortrait(p.portraitUrl,p.characterId),...cutoutFlag(p.characterId,p.portraitUrl)})),
          ...(participationEnabled()&&story.active&&!story.blocked&&!story.pendingTurnId&&participationCursor(story.lastId)?{participation:projectParticipationControls(story.participation)}:{}),
          ...(story.active&&cityBusinessListing(story.careerOffer?.listingId)?{careerOffer:{
            listingId:story.careerOffer.listingId,paid:story.careerOffer.paid===true,ownedGift:story.careerOffer.ownedGift===true,
            ...(typeof story.careerOffer.turnId==="string"&&/^\d{1,20}$/.test(story.careerOffer.turnId)&&Object.fromEntries(["turnId","name","price","details"].map(k=>[k,story.careerOffer[k]]))),
          }}:{}),
          invitations:story.active?(story.invitations||[]).slice(0,10).filter(p=>/^[a-f0-9]{16}$/.test(String(p.token||""))&&meetingId.test(String(p.characterId||""))).map(p=>({token:p.token,characterId:p.characterId,inviterName:String(p.inviterName||"Персонаж").slice(0,80)})):[],
          messages:(story.messages||[]).slice(-60).filter(m=>["user","assistant","event"].includes(m.role)).map(m=>({role:m.role,name:String(m.name||"Персонаж").slice(0,80),text:String(m.text||"").slice(0,20000),createdAt:m.createdAt}))});
      }).catch(()=>json(503,{error:"unavailable"}));return true;
    }
    if(path==="/city-story-action"){
      if(typeof storyAction!=="function"){json(503,{error:"unavailable"});return true;}
      if(!/^application\/json(?:\s*;|$)/i.test(String(request.headers["content-type"]||""))){json(415,{error:"invalid_content_type"});return true;}
      void (async()=>{
        let bytes=0;const chunks=[];
        for await(const chunk of request){bytes+=chunk.length;if(bytes>16000){json(413,{error:"too_large"});return;}chunks.push(chunk);}
        let body;try{body=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{json(400,{error:"invalid_json"});return;}
        const {action,id,title,scene,characterIds,characterId,token,from,to,lastId,confirmedIds,locationId,expectedIds,encounterId,observedAt,acceptInvitation,adultMode}=body||{};
        let payload;
        if(action==="resume"&&typeof id==="string"&&meetingId.test(id)){
          json(409,{ok:false,message:"Завершённая история доступна только для просмотра."});return;
        }
        if(action==="finish"&&typeof id==="string"&&meetingId.test(id))payload={id};
        if(action==="purchase_career"&&typeof id==="string"&&meetingId.test(id)&&
          typeof body?.turnId==="string"&&/^[1-9]\d{0,19}$/.test(body.turnId)&&typeof body.listingId==="string"&&cityBusinessListing(body.listingId))
          payload={id,turnId:body.turnId,listingId:body.listingId};

        if(action==="resume_npc"&&typeof id==="string"&&meetingId.test(id)&&typeof locationId==="string"&&getCityLocation(locationId))payload={id,locationId};
        if(action==="home_family"&&typeof locationId==="string"&&isSharedHomeLocation(locationId))payload={locationId};
        if(action==="set_adult_mode"&&typeof id==="string"&&meetingId.test(id)&&typeof adultMode==="boolean")payload={id,adultMode};
        if(action==="join_encounter"&&typeof encounterId==="string"&&/^[a-f0-9]{32}$/u.test(encounterId))payload={encounterId,...(acceptInvitation===true?{acceptInvitation:true}:{})};
        if(action==="advance_observation"&&typeof encounterId==="string"&&/^[a-f0-9]{32}$/u.test(encounterId)&&
          typeof observedAt==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(observedAt))payload={encounterId,observedAt};
        if(action==="join_nearby"&&typeof id==="string"&&meetingId.test(id)&&typeof characterId==="string"&&meetingId.test(characterId)&&
          typeof locationId==="string"&&isPublicMovementLocation(locationId)&&validStoryCursor(lastId))payload={id,characterId,locationId,lastId};
        if(["leave_scene","return_scene"].includes(action)&&participationEnabled()&&typeof id==="string"&&meetingId.test(id)&&typeof characterId==="string"&&meetingId.test(characterId)&&
          typeof locationId==="string"&&isPublicMovementLocation(locationId)&&participationCursor(lastId)&&Array.isArray(expectedIds)&&expectedIds.length>=1&&expectedIds.length<=10&&new Set(expectedIds).size===expectedIds.length&&expectedIds.every(v=>typeof v==="string"&&meetingId.test(v))&&
          (action==="leave_scene"?expectedIds.length>1&&expectedIds.includes(characterId):expectedIds.length<10&&!expectedIds.includes(characterId)))payload={id,characterId,locationId,lastId,expectedIds};
        if(action==="confirm_travel"&&typeof id==="string"&&meetingId.test(id)&&typeof lastId==="string"&&/^\d{1,19}$/.test(lastId)&&
          typeof from==="string"&&typeof to==="string"&&from!==to&&isPublicMovementLocation(from)&&isPublicMovementLocation(to)&&
          Array.isArray(confirmedIds)&&confirmedIds.length>=1&&confirmedIds.length<=10&&new Set(confirmedIds).size===confirmedIds.length&&confirmedIds.every(v=>typeof v==="string"&&meetingId.test(v)))payload={id,from,to,lastId,confirmedIds};
        if(action==="invite"&&typeof id==="string"&&meetingId.test(id)&&typeof characterId==="string"&&meetingId.test(characterId))payload={id,characterId};
        if(["accept_invite","decline_invite"].includes(action)&&typeof id==="string"&&meetingId.test(id)&&typeof token==="string"&&/^[a-f0-9]{16}$/.test(token))payload={id,token};
        if(action==="create"&&(adultMode===undefined||typeof adultMode==="boolean")&&typeof title==="string"&&title.trim()&&title.length<=120&&typeof scene==="string"&&scene.trim()&&scene.length<=2000&&Array.isArray(characterIds)&&characterIds.length>=1&&characterIds.length<=10&&new Set(characterIds).size===characterIds.length&&characterIds.every(v=>typeof v==="string"&&meetingId.test(v)))payload={title:title.trim(),scene:scene.trim(),characterIds,...(typeof adultMode==="boolean"?{adultMode}:{})};
        if(!payload){json(400,{error:"invalid_story_action"});return;}
        const result=await storyAction(userId,action,payload);
        json(result.ok?200:409,{ok:Boolean(result.ok),...(result.ok&&meetingId.test(String(result.storyId||""))?{storyId:result.storyId}:{}),message:String(result.message||"").slice(0,400)});
      })().catch(()=>{if(!response.headersSent)json(503,{error:"unavailable"});});return true;
    }
    if(path==="/city-stories"){
      if(typeof loadStories!=="function"){json(503,{error:"unavailable"});return true;}
      void Promise.resolve().then(()=>loadStories(userId)).then(rows=>{
        if(!Array.isArray(rows))throw new Error("Invalid stories");
        json(200,{adultDefault:storyAdultDefault(userId)===true,stories:rows.slice(0,30).map(row=>({...(meetingId.test(String(row.id||""))?{id:row.id}:{}),title:String(row.title||"История").slice(0,200),createdAt:row.createdAt,active:Boolean(row.active)}))});
      }).catch(()=>json(503,{error:"unavailable"}));
      return true;
    }
    if (path === "/city-calendar" || path === "/city-journal") {
      const calendar = path === "/city-calendar";
      const loader = calendar ? loadCalendar : loadJournal;
      if (typeof loader !== "function") {json(503,{error:"unavailable"});return true;}
      void Promise.resolve().then(()=>calendar?loader(userId):loader(userId,{limit:50})).then(rows=>{
        if (!Array.isArray(rows)) throw new Error("Invalid city list");
        if (calendar) {
          const privateEncounters=rows.filter(row=>row.kind==="sofia_private_encounter").slice(0,20).map(row=>({
            locationName:String(row.locationName||"").slice(0,120),partnerCount:row.partnerCount,
            startsAt:row.startsAt,endsAt:row.endsAt,lastSeenAt:row.lastSeenAt,closed:row.closed===true,
            partners:(Array.isArray(row.partners)?row.partners:[]).filter(n=>typeof n==="string"&&n.trim()).slice(0,6).map(n=>n.slice(0,80)),
            ...(/^[0-9a-f]{32}$/u.test(row.encounterId || "") ? {encounterId:row.encounterId,intimacyConfirmed:row.intimacyConfirmed === true,inMaxPresence:row.inMaxPresence === true} : {}),
          }));
          json(200,{...(privateEncounters.length?{privateEncounters}:{}),plans:[...rows.filter(row=>["birthday","holiday"].includes(row.kind)).slice(0,24),...rows.filter(row=>["group_plan","group_result"].includes(row.kind)),...rows.filter(row=>!["sofia_private_encounter","birthday","holiday","group_plan","group_result"].includes(row.kind))].slice(0,100).map(({name,locationName,activity,startsAt,endsAt,kind,companions,status})=>({name,locationName,activity,startsAt,endsAt,...(["birthday","holiday"].includes(kind)?{kind}:{}),...(["group_plan","group_result"].includes(kind)?{kind,...(kind==="group_result"?{status:["completed","cancelled","unconfirmed","presence_confirmed"].includes(status)?status:"unconfirmed"}:{}),companions:(Array.isArray(companions)?companions:[]).filter(n=>typeof n==="string").slice(0,3).map(n=>n.slice(0,80))}:{})}))});
        } else {
          json(200,{entries:rows.slice(0,50).filter(row=>typeof row==="string")});
        }
      }).catch(()=>json(503,{error:"unavailable"}));
      return true;
    }
    if(path==="/city-npc-opening"){
      const location=request.headers["x-city-location"],since=request.headers["x-city-visible-since"];
      if(typeof location!=="string"||!getCityLocation(location)||typeof since!=="string"||
        !/^\d{10,15}$/.test(since)||!Number.isSafeInteger(Number(since))){json(400,{error:"invalid_city_position"});return true;}
      if(typeof npcOpening!=="function"){json(200,{opening:null});return true;}
      void Promise.resolve().then(()=>npcOpening(userId,location,Number(since))).then(result=>{
        const name=String(result?.characterName||"").trim(),line=String(result?.text||"").trim();
        const opening=result&&meetingId.test(String(result.storyId))&&meetingId.test(String(result.characterId))&&/^[1-9]\d{0,18}$/.test(String(result.lastId))&&
          name.length&&name.length<=80&&line.length&&line.length<=200
          ?{storyId:result.storyId,lastId:result.lastId,characterId:result.characterId,characterName:name,text:line}:null;
        json(200,{opening});
      }).catch(()=>json(503,{error:"unavailable"}));
      return true;
    }
    if (path === "/city-meet") {
      const location = request.headers["x-city-location"];
      const character = request.headers["x-city-character"];
      const offerId = request.headers["x-city-offer"] ?? null;
      if (offerId !== null && (typeof offerId !== "string" || !/^\d{1,12}$/.test(offerId))) {
        json(400,{error:"invalid_offer"});return true;
      }
      if (!CITY_LOCATIONS.some(x=>x.id===location) || typeof character!=="string" || !meetingId.test(character)) {
        json(400,{error:"invalid_meeting"});return true;
      }
      if (typeof meetState !== "function") {json(503,{error:"unavailable"});return true;}
      void Promise.resolve().then(()=>meetState(userId,location,character,offerId)).then(result=>{
        if(result.opened&&!meetingId.test(String(result.storyId||""))){json(503,{error:"unconfirmed_story"});return;}
        json(result.opened ? 200 : 409,{opened:Boolean(result.opened),...(result.opened?{storyId:result.storyId}:{}),message:String(result.message||"").slice(0,400)});
      }).catch(()=>json(503,{error:"unavailable"}));
      return true;
    }
    const moving = path === "/city-move";
    const from = request.headers["x-city-from"];
    const to = request.headers["x-city-to"];
    const step = request.headers["x-city-step"];
    if (moving && (!CITY_LOCATIONS.some(x=>x.id===from) || !CITY_LOCATIONS.some(x=>x.id===to) || from===to || (step!==undefined&&step!=="1"))) {
      json(400,{error:"invalid_route"});return true;
    }
    if (moving && typeof moveState !== "function") {json(503,{error:"unavailable"});return true;}
    void Promise.resolve().then(()=>moving?moveState(userId,from,to,{stepOnly:step==="1"}):loadState(userId)).then(state=>{
      const privateCutouts=new Set(Array.isArray(state.residentCutoutIds)?state.residentCutoutIds.slice(0,100).filter(id=>meetingId.test(String(id||""))):[]);
      const cityNow=state.cityNow instanceof Date?state.cityNow:new Date();
      const party=cityNewYearParty(cityNow),holiday=cityHolidayBanner(cityNow),holidayEvents=activeHolidayEvents(cityNow);
      const partyNote=party==="upcoming"?"Сегодня в 22:00 · новогодняя вечеринка":
        party==="gathering"?"Новогодняя вечеринка · встречаем Новый год в полночь":
        party==="celebrating"?"С Новым годом! Праздник в клубе до 06:00":"";
      json(moving && !state.view.moved ? 409 : 200,{
        moved: moving && Boolean(state.view.moved),
        ...(state.witnessedEncounter?.locationId === state.view.location.id && typeof state.witnessedEncounter.text === "string"
          ? { witnessedEncounter: { locationId: state.view.location.id, text: state.witnessedEncounter.text.slice(0,720),
            ...(/^[a-f0-9]{32}$/u.test(state.witnessedEncounter.encounterId || "") ? {encounterId:state.witnessedEncounter.encounterId,observedAt:state.witnessedEncounter.observedAt,
              ...(typeof state.witnessedEncounter.invitation==="string"?{invitation:state.witnessedEncounter.invitation.slice(0,180)}:{})} : {}) } } : {}),
        currentId:state.view.location.id,clock:state.view.clock,paused:Boolean(state.paused),
        ...(holiday?{holiday}:{}),
        ...(isPublicMovementLocation(state.view.location.id)&&typeof state.venueCondition?.title==="string"&&
          typeof state.venueCondition?.text==="string"?{venueCondition:{title:state.venueCondition.title.slice(0,100),
            text:state.venueCondition.text.slice(0,300)}}:{}),
        ownedCarTraffic:state.paused?[]:(Array.isArray(state.ownedCarTraffic)?state.ownedCarTraffic.slice(0,6):[]).filter(segment=>
          isPublicMovementLocation(segment?.fromId)&&isPublicMovementLocation(segment?.toId)&&getCityLocation(segment.fromId)?.links.includes(segment.toId))
          .map(({fromId,toId})=>({fromId,toId})),
        cityTime:typeof clockAction==="function"&&validCityClockRate(state.cityTime?.rate)&&Number.isSafeInteger(state.cityTime.revision)&&state.cityTime.revision>=0?{rate:state.cityTime.rate,revision:state.cityTime.revision,pending:state.cityTime.pending===true,...(state.cityTime.frozen===true?{frozen:true}:{})}:null,
        lastSimulatedAt: typeof state.lastSimulatedAt === "string" && Number.isFinite(Date.parse(state.lastSimulatedAt))
          ? new Date(state.lastSimulatedAt).toISOString()
          : null,
        carOccupied: state.carOccupied === true,
        sharedHomePresent: isSharedHomeLocation(state.view.location.id) && state.sharedHomePresent === true,
        backgroundPopulation:readCityBackgroundPopulation(state.cityNow),
        ...(state.sofiaCareerReputation&&["recognition","respect"].every(k=>Number.isInteger(state.sofiaCareerReputation[k])&&
          state.sofiaCareerReputation[k]>=0&&state.sofiaCareerReputation[k]<=100)?{
          sofiaCareerReputation:{recognition:state.sofiaCareerReputation.recognition,respect:state.sofiaCareerReputation.respect}
        }:{}),
        ...(state.sofiaStatus && ["confirmed", "scheduled", "transit", "away", "unknown"].includes(state.sofiaStatus.status) ? {
          sofiaStatus: {
            status: state.sofiaStatus.status,
            location: state.sofiaStatus.status==="away"?"":String(state.sofiaStatus.location || "").slice(0, 80),
            ...(state.sofiaStatus.status==="away"&&Number.isSafeInteger(state.sofiaStatus.dueCityAt)?
              {dueCityAt:state.sofiaStatus.dueCityAt}:{}),
            activity: String(state.sofiaStatus.activity || "").slice(0, 180),
            observedAt: typeof state.sofiaStatus.observedAt === "string" ? state.sofiaStatus.observedAt : null,
            nearby: Array.isArray(state.sofiaStatus.nearby) ? state.sofiaStatus.nearby.slice(0, 8).map(name => String(name).slice(0, 80)) : [],
          },
        } : {}),
        cityOutfitsEnabled: Boolean(cityOutfits),
        gym3DAvailable:cityGym3DAvailable,
        ...(telegramIdentity&&operatorAccess(userId)===true?{operatorAccess:true}:{}),
        storyActive:Boolean(state.storyActive),callActive:Boolean(state.callActive),wizardActive:Boolean(state.wizardActive),
        commerceAvailable:state.commerceAvailable===true,
        phoneCallsOnly:state.phoneCallsOnly===true,
        residentCreationAvailable:typeof createResident==="function",
        ...(path==="/city-api"&&telegramIdentity&&webAuth?{webAvailable:true}:{}),
        ...(state.storyActive&&!state.callActive&&!state.wizardActive&&!state.carOccupied&&!state.cityTime?.pending&&meetingId.test(String(state.sceneTravelStoryId||""))&&isPublicMovementLocation(state.view.location.id)&&Array.isArray(state.sceneTravelDestinations)&&state.cityNow instanceof Date
          ?{sceneTravelStoryId:state.sceneTravelStoryId,sceneTravelCommitEnabled:state.sceneTravelCommitEnabled===true,sceneTravelDestinations:[...new Set(state.sceneTravelDestinations)].filter(id=>isPublicMovementLocation(id)&&validateCityMove(state.view.location.id,id,state.cityNow)).slice(0,20)}:{}),
        characters:(Array.isArray(state.characters)?state.characters:[]).slice(0,100).filter(c=>meetingId.test(String(c.characterId||""))).map(c=>({
          characterId:c.characterId,name:String(c.name||"").slice(0,80),portraitUrl:safePortrait(c.portraitUrl,c.characterId),...(privateCutouts.has(c.characterId)&&typeof loadCharacterCutout==="function"?{hasCutout:true}:cutoutFlag(c.characterId,c.portraitUrl)),
          sharedHomePresence: c.away!==true&&isSharedHomeLocation(state.view.location.id) && ["confirmed", "scheduled"].includes(c.sharedHomePresence)
            ? c.sharedHomePresence : null,
          ...(c.away===true?{away:true,...(Number.isSafeInteger(c.vacationDueCityAt)?{vacationDueCityAt:c.vacationDueCityAt}:{})}:{}),
          locationId:c.away!==true&&CITY_LOCATIONS.some(loc=>loc.id===c.locationId&&loc.id!=="home"&&!loc.private)?c.locationId:null,
          parentLocationId:c.away!==true&&CITY_LOCATIONS.some(loc=>loc.id===c.parentLocationId&&!loc.private)?c.parentLocationId:null,
          activity:String(c.activity||"").slice(0,120),
          profile:sanitizeCityProfile(c.profile),
          ...(c.cityAddresses?.characterId===c.characterId?{cityAddresses:{
            home:c.cityAddresses.home,work:c.cityAddresses.work
          }}:{}),
          ...(Array.isArray(c.invitationVenues)?{invitationVenues:PLAYER_INVITATION_VENUES.filter(id=>c.invitationVenues.includes(id))}:{}),
          observedLocation:c.away===true?null:sanitizeWorldLocation(c.observedLocation),
          observedMovement:c.away!==true&&sanitizeWorldLocation(c.observedLocation)?.locationId===c.observedMovement?.toId
            ?sanitizePublicMovement(c.observedMovement):null,
        })),
        livingWorld:sanitizeLivingWorldPreview(state.livingWorld),
        livingWorldCheckpoints:state.livingWorldCheckpoints?{count:state.livingWorldCheckpoints.count,lastSavedAt:state.livingWorldCheckpoints.lastSavedAt,observed:state.livingWorldCheckpoints.observed,unknown:state.livingWorldCheckpoints.unknown}:null,
        livingWorldExecution:state.livingWorldExecution?{departures:state.livingWorldExecution.departures,arrivals:state.livingWorldExecution.arrivals,cancellations:state.livingWorldExecution.cancellations,inTransit:state.livingWorldExecution.inTransit,lastCommittedAt:state.livingWorldExecution.lastCommittedAt}:null,
        livingWorldPlan:state.livingWorldPlan?{sourceCheckpointAt:state.livingWorldPlan.sourceCheckpointAt,residents:state.livingWorldPlan.residents,observed:state.livingWorldPlan.observed,planned:state.livingWorldPlan.planned,atDestination:state.livingWorldPlan.atDestination}:null,
        relationshipMapReady:state.relationshipMapReady===true,
        relationshipEdges:state.relationshipMapReady===true?projectCityRelationshipEdges(state.relationshipEdges,(Array.isArray(state.characters)?state.characters:[]).slice(0,100).filter(c=>meetingId.test(String(c.characterId||"")))):[],
        locations:CITY_LOCATIONS.map(({id,name,links,description,parent,private:isPrivate})=>({id,name,parent,...cityPlaceIdentity(id),links:links.filter(next=>validateCityMove(id,next,cityNow)),description:partyNote&&(id==="nightclub"||id==="clubdance")?partyNote:
          holidayEvents.some(e=>id===e.locationId||id===e.zoneId)?holidayEvents.find(e=>id===e.locationId||id===e.zoneId).title+(description?" · "+description:""):description,private:isPrivate===true,...(id==="stripclub"?{entryOpen:isStripClubOpen(cityNow)}:isNegotiatedCityRoom(id)?{entryOpen:false}:{})})),
        playerInvitations:typeof playerInvitationAction==="function"&&Array.isArray(state.playerInvitations)?state.playerInvitations:null,
        ...(typeof npcOpening==="function"?{npcOpeningAvailable:true,observationServerMs:Date.now()}:{}),
        initiative:!state.paused && !state.cityTime?.pending && typeof meetState==="function" &&
          state.visitors.some(v=>v.characterId===state.initiative?.characterId&&hasCityInitiativePresence(v,state.view.location.id)) &&
          meetingId.test(String(state.initiative?.characterId||"")) && /^\d{1,12}$/.test(String(state.initiative?.offerId||""))
          ? {characterId:state.initiative.characterId,offerId:state.initiative.offerId} : null,
        ...(state.storyActive&&!state.callActive&&!state.wizardActive&&!state.carOccupied&&!state.cityTime?.pending&&meetingId.test(String(state.sceneJoinStoryId||""))&&isPublicMovementLocation(state.view.location.id)&&Array.isArray(state.sceneJoinCandidates)
          ?{sceneJoinStoryId:state.sceneJoinStoryId,sceneJoinCandidates:[...new Set(state.sceneJoinCandidates.filter(v=>v?.locationId===state.view.location.id&&meetingId.test(String(v.characterId||""))).map(v=>v.characterId))].filter(id=>(state.characters||[]).some(c=>c.characterId===id)).slice(0,100)}:{}),
        ...(state.storyActive&&!state.callActive&&!state.wizardActive&&!state.carOccupied&&!state.cityTime?.pending&&
          isPublicMovementLocation(state.view.location.id)&&meetingId.test(String(state.sceneJoinStoryId||""))&&state.sceneJoinOffer?.storyId===state.sceneJoinStoryId&&
          state.sceneJoinOffer.locationId===state.view.location.id&&/^\d{1,12}$/.test(String(state.sceneJoinOffer.offerId||""))&&
          meetingId.test(String(state.sceneJoinOffer.characterId||""))&&Array.isArray(state.sceneJoinCandidates)&&
          state.sceneJoinCandidates.some(v=>v.characterId===state.sceneJoinOffer.characterId&&v.locationId===state.view.location.id)&&
          (state.characters||[]).some(c=>c.characterId===state.sceneJoinOffer.characterId)
          ?{sceneJoinOffer:{characterId:state.sceneJoinOffer.characterId,offerId:String(state.sceneJoinOffer.offerId)}}:{}),
        ...(state.storyActive&&!state.callActive&&!state.wizardActive&&!state.carOccupied&&!state.cityTime?.pending&&
          isPublicMovementLocation(state.view.location.id)&&meetingId.test(String(state.sceneDepartureOffer?.storyId||""))&&
          state.sceneDepartureOffer.locationId===state.view.location.id&&/^\d{1,12}$/.test(String(state.sceneDepartureOffer.offerId||""))&&
          ["schedule","rest","personal"].includes(state.sceneDepartureOffer.reason)&&meetingId.test(String(state.sceneDepartureOffer.characterId||""))&&
          (state.characters||[]).some(c=>c.characterId===state.sceneDepartureOffer.characterId)
          ?{sceneDepartureOffer:{characterId:state.sceneDepartureOffer.characterId,storyId:state.sceneDepartureOffer.storyId,reason:state.sceneDepartureOffer.reason,offerId:String(state.sceneDepartureOffer.offerId)}}:{}),
        visitors:(state.view.location.private?state.visitors.filter(v=>v.presenceSource==="local_confirmed"&&v.locationId===state.view.location.id&&!state.paused):state.visitors).map(({name,activity,quietActivity,characterId,locationId,presenceSource})=>({
          name,activity,...(!state.paused && state.view.location.id!=="home" && typeof meetState==="function" && meetingId.test(String(characterId||"")) ? {
            characterId,
            ...(["observed","local_confirmed"].includes(presenceSource)&&locationId===state.view.location.id?{
              present:true,...(typeof quietActivity==="string"&&readQuietPresenceActivity(locationId,quietActivity)===quietActivity?{quietActivity}:{}),
            }:{}),
          } : {}),
        })),
      });
    }).catch(()=>json(503,{error:"unavailable"}));
    return true;
  };
}
