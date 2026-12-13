const NIGHT_ROOMS=new Set(["nightclub","clubvip","clublounge","stripclub","stripclubvip"]);
const HOUR=3600000;
export function isCityPublicAppointmentOpen(id,start,end){
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end)return false;
  if(!NIGHT_ROOMS.has(id))return true;
  const time=new Date(start),clock=time.getUTCHours();
  if(!Number.isFinite(clock)||clock>=6&&clock<22)return false;
  const midnight=Date.UTC(time.getUTCFullYear(),time.getUTCMonth(),time.getUTCDate());
  return end<=midnight+(clock>=22?30:6)*HOUR;
}
