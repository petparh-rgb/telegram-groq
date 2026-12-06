import { validateResidentSchedule } from "./city-resident-roster.js";

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const profileColumns="id,name,age,portrait_url,profession,personality";
const membershipColumns="world_id,character_id,profile_key,schedule_days,schedule_start,schedule_end,schedule_location,schedule_activity";
const maxResidents=100;

// Explicit server-side world roster; never silently replace a failed/empty
// registry with a global characters query. The 101st row detects truncation.
export async function loadCityResidentRoster(db,worldId){
  if(typeof db!=="function"||typeof worldId!=="string"||!uuid.test(worldId))throw new TypeError("Invalid city world scope");
  const rows=await db("city_world_residents",{
    world_id:"eq."+worldId,select:membershipColumns,order:"character_id.asc",limit:String(maxResidents+1)
  });
  if(!Array.isArray(rows)||rows.length>maxResidents)throw new Error("Incomplete city roster");
  const memberships=new Map();
  for(const row of rows){
    if(row?.world_id!==worldId||!uuid.test(String(row.character_id||""))||memberships.has(row.character_id))throw new Error("Invalid resident membership");
    const fields=[row.schedule_days,row.schedule_start,row.schedule_end,row.schedule_location,row.schedule_activity];
    const hasSchedule=fields.some(v=>v!=null);
    if((row.profile_key!=null&&!hasSchedule)||(hasSchedule&&fields.some(v=>v==null)))throw new Error("Incomplete resident schedule");
    const schedule=hasSchedule?validateResidentSchedule({
      days:row.schedule_days,start:row.schedule_start,end:row.schedule_end,locationId:row.schedule_location,activity:row.schedule_activity
    }):null;
    memberships.set(row.character_id,{worldId,characterId:row.character_id,schedule});
  }
  if(!memberships.size)return [];
  const characters=await db("characters",{
    id:"in.("+[...memberships.keys()].join(",")+")",select:profileColumns,order:"name.asc,id.asc",limit:String(maxResidents)
  });
  if(!Array.isArray(characters)||characters.length!==memberships.size)throw new Error("Incomplete resident profiles");
  const seen=new Set();
  return characters.map(person=>{
    const membership=memberships.get(person?.id);
    if(!membership||seen.has(person.id))throw new Error("Invalid resident profile response");
    seen.add(person.id);
    // Keep the existing legacy schedule for already registered legacy profiles.
    // Saved schedules are authoritative and must not fall back by display name.
    return {...person,residentMembership:membership};
  });
}
