// Relative standing heights are independent of roster position or outfit.
// These are visual ratios, not generated character biographical facts.
export const cityCastHeightRatios = Object.freeze({
  "a68131a1-65b5-4fcc-a948-6ac7bc136c70":1,
  "0129819b-5b1b-4509-bca6-8b4fc08f99ca":1.08,
  "a06945e9-f483-4c2b-afdc-de9aff345243":1.1,
  "7e04ae83-60ac-4260-9d50-799602c05762":1.07,
  "b8b7189f-29d0-4f06-8a43-d91912128f5f":1.09,
  "5cd10d42-9b81-401b-91f1-ac6c96bdaf64":.98,
  "5a373c5e-a9c2-4b4c-88ba-1276f7cc947e":1.01,
  "83e376f0-848e-45e5-b668-a9474ed1f79b":1.09,
});

// x, usable width, floor contact and scale of the *whole group*.
// The values correspond to unobstructed floor in the current backdrop crop.
// Fixed positions are shared by all characters, not activations for Sofia only.
const measured = {
  homehall: [79,38,72,.80, 72,46,87,.82],
  homebathroom: [55,85,73,.89, 73,47,85,.85],
  gymshower: [57,80,74,.86, 73,47,86,.88],
  gym: [52,94,71,1, 73,47,86,1],
  cityhall: [59,76,73,.97, 74,45,87,.95],
  bank: [56,85,72,.94, 73,47,86,.94],
  stripclub: [53,90,81,.94, 73,47,89,.94],
  stripclubvip: [52,90,74,.90, 73,47,87,.90],
  stripclubprivate: [53,86,76,.88, 73,47,88,.87],
  stripclubrestroom: [55,81,75,.86, 73,47,86,.86],
};
export const cityCastFloorCalibrations = Object.freeze(Object.fromEntries(
  Object.entries(measured).map(([id,coords])=>[id,Object.freeze(coords)]),
));

// Exported without closure dependencies; used by the standalone client script.
export function cityStandingScale(characterId, ratios, sceneScale=1) {
  return sceneScale*(Object.hasOwn(ratios,characterId)?ratios[characterId]:1.03);
}

// Coordinates are normalized to the actual plates, not to the screen.
// height: a person measured against the nearby trim/door (home hall) or
// reception counter (City Hall), at the projected depth of the contact band.
export const cityArchitecturalFloorReferences=Object.freeze({
  homehall:Object.freeze({digest:"3376e628352fc0798c0974c7c5b63749f85b7ab72f22f8f9b2a89eb6ef50883d",left:.56,right:.79,floor:.795,height:.400,portraitFocus:.70,landscapeFocus:.5}),
  cityhall:Object.freeze({digest:"1f69935f065d7a449f338d7ade5eb807532e42219d08c1e44325514ffb6304ae",left:.54,right:.91,floor:.822,height:.367,portraitFocus:.69,landscapeFocus:.5}),
});

// object-fit:cover transform for a measured plate, including its crop offset.
export function projectCityArchitecturalFloor(reference,width,height,imageWidth,imageHeight){
  if(!reference||![width,height,imageWidth,imageHeight].every(v=>Number.isFinite(v)&&v>0))return null;
  const wide=width>height&&height<=520,portrait=width<=height;
  const focus=portrait?reference.portraitFocus:reference.landscapeFocus;
  const cover=Math.max(width/imageWidth,height/imageHeight),artWidth=imageWidth*cover,artHeight=imageHeight*cover;
  const dx=(width-artWidth)*focus,dy=(height-artHeight)/2;
  const left=Math.max(wide?width*.475:12,dx+artWidth*reference.left);
  const right=Math.min(width-12,dx+artWidth*reference.right);
  const y=dy+artHeight*reference.floor;
  const standingHeight=Math.min(artHeight*reference.height,y-(wide?56:height*.24));
  if(right-left<62||y>=height-40||standingHeight<60)return null;
  return {x:(left+right)/2,width:right-left,y,standingHeight};
}
