import { CITY_LOCATIONS } from "./city-navigation.js";

// Stage coordinates are expressed in viewport percentages, not CSS pixels.
// The floor is the contact point of a resident on the middle depth plane.
const planes = {
  street: [72, 0.94, 6, 0.24, 0.08],
  open: [74, 0.88, 8, 0.21, 0.10],
  room: [69, 1, 4, 0.32, 0.08],
  narrow: [73, 1.03, 3, 0.36, 0.14],
  hall: [69, 0.96, 7, 0.29, 0.10],
  night: [70, 0.94, 5, 0.43, 0.17],
};
const groups = {
  home: "room", residential: "street", park: "open", center: "street",
  cafe: "room", office: "hall", mall: "hall", gym: "hall", reception: "hall",
  gymlounge: "room", restaurant: "room", waterfront: "open", cityhall: "hall",
  businesscenter:"hall", businesscenteroffice:"room", modelagency:"hall", modelagencystudio:"room", bank: "hall", hotel: "hall", stripclub: "night", nightclub: "night",
};
const overrides = {
  homehall:"hall", hotelroom:"room", homebedroom:"room", homebathroom:"narrow", homebalcony:"street",
  resparking:"street", ressquare:"open", parksport:"open", parkrestroom:"narrow",
  centersquare:"open", centerparking:"street", cafepatio:"open", cafecounter:"hall",
  cafeprivateroom:"room", caferestroom:"narrow", officerestroom:"narrow",
  officebreak:"room", officemeeting:"room", mallparking:"street", mallcinema:"night",
  mallprivatelounge:"room", mallrestroom:"narrow", gymshower:"narrow",
  gymchanging:"narrow", gymrestroom:"narrow", gymweights:"hall", gymcardio:"hall",
  restterrace:"open", restlobby:"hall", restbar:"room", restroom:"narrow",
  waterrestroom:"narrow", waterpier:"open", waterbeach:"open",
  clubhall:"narrow", clubcloakroom:"hall", clubfoyer:"hall", clubrestroom:"narrow",
  clubstallone:"narrow", clubstalltwo:"narrow", clubstallthree:"narrow",
};
const profile = (kind) => {
  const [floor, scale, spread, shade, edge] = planes[kind];
  return Object.freeze({ kind, floor, scale, spread, shade, edge, storyFloor: Math.min(91, floor + 15) });
};
export const defaultCityDepth = profile("room");
export const cityDepthProfiles = Object.freeze(Object.fromEntries(CITY_LOCATIONS.map(({id,parent}) => [
  id, profile(overrides[id] || groups[id] || groups[parent] || (id.startsWith("club") ? "night" : "room")),
])));

// A single resident uses the middle floor anchor; groups alternate near/mid/far.
export const cityDepthSlots = Object.freeze([
  Object.freeze({ scale: 1.0, depth: 0 }),
  Object.freeze({ scale: 0.84, depth: -1 }),
  Object.freeze({ scale: 1.07, depth: 0.42 }),
  Object.freeze({ scale: 0.91, depth: -0.5 }),
]);
