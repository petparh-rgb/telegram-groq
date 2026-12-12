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
  // Client counter and front sofa: the green counter rises to the waist.
  bank:Object.freeze({digest:"fbc80aafe8e14f2a941f53b0d726d9087b7be09f26a516eb4e4061585dd5c709",left:0.360,right:0.800,floor:0.795,height:0.397,portraitFocus:0.57,landscapeFocus:0.50,minFloor:0.75,horizon:0.41}),
  // Adjacent benches and the nearer weight-rack uprights mark the clear aisle.
  gym:Object.freeze({digest:"651fd7a368ce5eea05fd01167539a5feea97f1645ef195feccc02e5fb82baf50",left:0.210,right:0.820,floor:0.777,height:0.416,portraitFocus:0.52,landscapeFocus:0.50,minFloor:0.70,horizon:0.41}),
  // Frosted stall and bench anchors, on the dry tiles left of the drain.
  gymshower:Object.freeze({digest:"91f1199a616178d5ca253b58265e6bb65178a087cf6c7d84c5b1bb0085a53d00",left:0.250,right:0.780,floor:0.768,height:0.438,portraitFocus:0.52,landscapeFocus:0.50,minFloor:0.72,horizon:0.40}),
  // Stone bench and shower partition, on the tiles in front of both.
  homebathroom:Object.freeze({digest:"d84707bfe52b7d4f226741d7b23eff657341aea943e021c4f2031130a2c395c0",left:0.290,right:0.740,floor:0.773,height:0.450,portraitFocus:0.52,landscapeFocus:0.50,minFloor:0.73,horizon:0.40}),
  // Bar seat and stage steps; figures stand on the lower aisle, not the riser.
  stripclub:Object.freeze({digest:"86f60315780c390ef37cffc265d12836d4c8d12d9c2c4d3c88022f9de68f1175",left:0.440,right:0.810,floor:0.838,height:0.433,portraitFocus:0.62,landscapeFocus:0.50,minFloor:0.77,horizon:0.43}),
  // Left door and booth cushions calibrate the floor in front of the alcove.
  stripclubprivate:Object.freeze({digest:"581789f76027111189108429d4eedeca3bfca727c1902f5306ba43b5e8f96f3d",left:0.250,right:0.830,floor:0.816,height:0.454,portraitFocus:0.54,landscapeFocus:0.50,minFloor:0.75,horizon:0.41}),
  // Paired doors and vanity counters flank the clear runner.
  stripclubrestroom:Object.freeze({digest:"2c4eb452e8fccdb27446a6669d2e33ef777527bd24f0da68733c82ecb7a977ec",left:0.320,right:0.710,floor:0.805,height:0.427,portraitFocus:0.52,landscapeFocus:0.50,minFloor:0.74,horizon:0.44}),
  // Tabletop and the near ends of both banquettes delimit the aisle.
  stripclubvip:Object.freeze({digest:"c93af71e8129b1de60552d568db87f0805ad77b272514ec730faa3abfcc40c68",left:0.290,right:0.730,floor:0.798,height:0.389,portraitFocus:0.52,landscapeFocus:0.50,minFloor:0.73,horizon:0.42}),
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
  // In a short landscape crop, an annotated foreground contact band can
  // sit below the frame. Only extend onto the independently measured clear
  // part of the aisle; recede in depth and reduce the projected height too.
  let floor=reference.floor,depthScale=1;
  const lastVisibleFloor=(height-41-dy)/artHeight;
  if(floor>lastVisibleFloor && Number.isFinite(reference.minFloor)){
    if(lastVisibleFloor<reference.minFloor)return null;
    floor=lastVisibleFloor;
    depthScale=(floor-reference.horizon)/(reference.floor-reference.horizon);
  }
  const y=dy+artHeight*floor;
  const standingHeight=Math.min(artHeight*reference.height*depthScale,y-(wide?56:height*.24));
  if(right-left<62||y>=height-40||standingHeight<60)return null;
  return {x:(left+right)/2,width:right-left,y,standingHeight};
}
