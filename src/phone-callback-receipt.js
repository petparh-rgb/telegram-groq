import {createHash} from "node:crypto";

export const phoneCallbackMarker = "[phone_callback]";
export const phoneCallbackReason = context => String(context ?? "").slice(0, 500);
export const phoneCallbackReceiptStatuses = "in.(active,held,completed)";
const connected = row => row.call_type === "outgoing" && ["active","held","completed"].includes(row.status);

// An exact receipt is committed by the same insert that opens the return call.
// No separate update of the missed row is needed, even after a worker restart.
export function phoneCallbackId(chatId, missedId) {
  const h = createHash("sha256").update(JSON.stringify(["city-phone-callback-v1",String(chatId),String(missedId).toLowerCase()])).digest("hex");
  return `${h.slice(0,8)}-${h.slice(8,12)}-8${h.slice(13,16)}-8${h.slice(17,20)}-${h.slice(20,32)}`;
}

export function returnedMissedCallIds(chatId, rows) {
  const outgoing = rows.filter(connected);
  const receipts = new Set(outgoing.map(row=>String(row.id)));
  const missed = rows.filter(row=>row.call_type === "incoming" && row.status === "missed");
  const returned = new Set(missed.filter(row=>receipts.has(phoneCallbackId(chatId,row.id))).map(row=>String(row.id)));
  // Older returns had no source ID. Migrate on read only if a saved,
  // non-empty reason identifies exactly one earlier missed call from that caller.
  for(const row of outgoing){
    const original=String(row.context??"").split("\n[phone_opening]")[0];
    if(!original.startsWith(phoneCallbackMarker))continue;
    const reason=original.slice(phoneCallbackMarker.length);
    if(!reason.trim())continue;
    const matches=missed.filter(source=>String(source.caller_id)===String(row.receiver_id)&&
      Date.parse(source.started_at)<Date.parse(row.started_at)&&phoneCallbackReason(source.context)===reason);
    if(matches.length===1 && !missed.some(source=>phoneCallbackId(chatId,source.id)===String(row.id)))
      returned.add(String(matches[0].id));
  }
  return returned;
}
