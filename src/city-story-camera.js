import {citySofiaId} from "./city-sofia-wardrobe.js";
import {sofiaLivingRoom} from "./city-sofia-living-looks.js";

// This metadata stays in the server-side transcript. A saved reply can still
// be waiting for delivery or recovery of an interrupted turn.
export function storyFrameSource(row,now=Date.now()) {
  if (row.role!=="assistant" || !row.character_id || !row.id ||
      typeof row.delivered_at!=="string" || typeof row.created_at!=="string") return {};
  const delivered=Date.parse(row.delivered_at),created=Date.parse(row.created_at);
  if (!Number.isFinite(delivered) || !Number.isFinite(created) || delivered>now || delivered<created) return {};
  return {speakerId:String(row.character_id),frameKey:String(row.id)};
}

// Match only a direct, present-tense action at the start of Sofia's turn.
// Questions, quotations, suggestions, negations and past memories don't count.
function sofaAction(text) {
  const line=String(text||"").slice(0,2000).normalize("NFC").toLowerCase().replace(/ё/g,"е").trim();
  const action=/^\*?([^.*!?\n…]+)(?:[.!…]|\*(?!\s*\?)|$)/u.exec(line)?.[1]?.trim();
  if(!action)return null;
  if(/^(?:(?:я )?(?:сажусь|присаживаюсь)|софия (?:садится|присаживается)) на (?:светлый )?диван(?: боком)?$/u.test(action))return "sit";
  if(/^(?:(?:я )?(?:встаю|поднимаюсь)|софия (?:встает|поднимается)) с (?:дивана|светлого дивана)$/u.test(action))return "stand";
  return null;
}

// Only the live cast and committed dialogue in this room drive the camera.
export function cityStoryCamera(story,now=Date.now()) {
  if (!story?.active || !Array.isArray(story.messages) || !Array.isArray(story.participants)) return null;
  const cast=new Set(story.participants.slice(0,100).map(p=>p.characterId).filter(Boolean));
  const recent=story.messages.slice(-60);
  const since=Date.parse(story.stageSince);
  const living=story.stageLocationId===sofiaLivingRoom&&Number.isFinite(since)&&cast.size===1&&cast.has(citySofiaId);
  let count=0, speaker=null, truncated=story.hasOlder, pose=null, changedPose=false;
  for (const line of recent) {
    if (Number.isFinite(since)) {
      const stamp=Date.parse(line.createdAt);
      if (!Number.isFinite(stamp)||stamp>now||stamp<since) { truncated=false; continue; }
    }
    if (line.role==="event") { speaker=null; pose=null; count=0; truncated=false; continue; }
    if (line.role!=="assistant" || !line.speakerId || !line.frameKey) continue;
    if (!cast.has(line.speakerId)) { speaker=null; pose=null; continue; }
    if (living) {
      const action=sofaAction(line.text);
      changedPose=Boolean(action&&action!==pose);
      pose=action||pose;
    }
    speaker=line;
    count++;
  }
  if (!speaker) return null;
  // With a sliding transcript the number of visible lines can stay constant.
  // Compute a stable phase without converting the whole bigint to a JS number.
  const cursor=String(speaker.frameKey);
  const phase=truncated && /^\d{1,20}$/.test(cursor)
    ? Number(BigInt(cursor)%3n) : (count-1)%3;
  const shot=cast.size>1 ? "speaker" : changedPose ? "wide" : ["medium","close","wide"][phase];
  return {speakerId:speaker.speakerId,shot,...(pose?{pose}:{})};
}

// Serialized into the Mini App. Coordinates refer to the untransformed
// scene. Clamp every edge so a pan can never reveal the canvas behind it.
export function storyCameraTransform(shot,x,y,artTop=0,toolbar=0) {
  const zoom=shot==="close"?1.74:shot==="speaker"?1.46:shot==="medium"?1.26:1;
  if (zoom===1 || !Number.isFinite(x) || !Number.isFinite(y)) return {zoom:1,panX:0,panY:0};
  const shift=value=>Math.max(1-zoom,Math.min(0,value));
  const panY=toolbar>0?Math.max(.28-zoom*y,toolbar-zoom*artTop):.28-zoom*y;
  return {zoom,panX:shift(.5-zoom*x),panY:shift(panY)};
}

// The camera owns only the wrapper transform. Outfit checks, room parallax,
// image lifetimes and conversation scroll all stay with the original stage.
export function createStoryCamera(stage,view,cast,select,transform) {
  let storyId=null, cue=null, ready=false, lastTarget=null;
  function paint() {
    if (!ready || stage.hidden) return;
    const actors=Array.from(cast.children);
    const speaker=actors.find(a=>a.dataset.characterId===cue?.speakerId);
    const shot=select.value==="auto" ? cue?.shot||"wide" : select.value;
    const target=speaker||actors[0];
    const rect=view.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // On a phone the full-screen toolbar sits on top of the image. Keep the
    // top of the rendered figure below it, including after a rotation.
    const box=stage.getBoundingClientRect();
    const toolbar=Math.max(0,select.closest(".story-top").getBoundingClientRect().bottom-box.top);
    stage.dataset.camera=shot;
    stage.style.setProperty("--story-toolbar",toolbar+"px");
    if (shot!=="wide" && target && target!==lastTarget && cast.scrollWidth>cast.clientWidth) {
      // Only scroll the cast, never the reader's transcript or the page.
      cast.scrollLeft=target.offsetLeft+(target.offsetWidth-cast.clientWidth)/2;
    }
    lastTarget=shot==="wide"?null:target;
    for(const slot of actors)slot.toggleAttribute("data-speaking",slot===speaker);
    let x=.5,y=.3,artTop=0;
    if(target) {
      const art=target.querySelector("img,svg");
      const bounds=(art||target).getBoundingClientRect();
      // object-fit:contain with the feet aligned at the bottom. On a tall
      // phone most of the upper part of the image element may be empty.
      const ratio=art?.naturalWidth ? art.naturalHeight/art.naturalWidth : 185/94;
      const drawn=Math.min(bounds.height,bounds.width*ratio);
      x=(bounds.left+bounds.width/2-rect.left)/rect.width;
      y=(bounds.bottom-drawn*.84-rect.top)/rect.height;
      artTop=(bounds.bottom-drawn-rect.top)/rect.height;
    }
    const {zoom,panX,panY}=transform(shot,x,y,artTop,target?toolbar/box.height:0);
    view.style.transform="translate("+(panX*100)+"%, "+(panY*100)+"%) scale("+zoom+")";
  }
  function clear() {
    ready=false;cue=null;lastTarget=null;
    select.hidden=true;
    stage.removeAttribute("data-camera");
    stage.style?.removeProperty("--story-toolbar");
    if(view.style)view.style.transform="";
  }
  function update(story) {
    if(!story.active){ clear();storyId=null;return; }
    if(storyId!==story.id){storyId=story.id;select.value="auto";}
    const next=story.stage.camera||null;
    if(next?.speakerId===cue?.speakerId && next?.shot===cue?.shot)return;
    cue=next;
    paint();
  }
  function reveal() {
    // Compositions with multiple people have no per-person coordinates.
    // Keep their authored framing and the existing explicit angle picker.
    if(!storyId || stage.hasAttribute("data-after-shower") ||
       (stage.hasAttribute("data-framing") && Number(cast.dataset.count)>1))return;
    select.hidden=false;
    ready=true;
    paint();
  }
  select.addEventListener("change",paint);
  if(typeof ResizeObserver==="function")new ResizeObserver(paint).observe(view);
  else window.addEventListener?.("resize",paint);
  return {update,clear,reveal,paint};
}
