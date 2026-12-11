import {createHomeWorkVenue} from "./venues-home-work.js";
import {createLeisureVenue} from "./venues-leisure.js";
import {createOutdoorVenue} from "./venues-outdoor.js";

export function createCityVenue3D(THREE,location){
  const venue=createHomeWorkVenue(THREE,location)??createLeisureVenue(THREE,location)??createOutdoorVenue(THREE,location);
  if(!venue?.group?.isGroup)throw new Error("Missing 3D location: "+location?.id);
  return venue;
}

export function cityResidentStyle(location){
  const family=location?.parent||location?.id||"";
  if(family==="home")return "home";
  if(["gym","reception","gymlounge"].includes(family))return "sport";
  if(["restaurant","nightclub","stripclub"].includes(family)||family.startsWith("club"))return "evening";
  if(["office","cityhall","bank","hotel"].includes(family))return "formal";
  return "default";
}
