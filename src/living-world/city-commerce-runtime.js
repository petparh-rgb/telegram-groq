import {seasonField} from "./novolend-season.js";
import {businessStoriesField} from "./novolend-business-stories.js";
import {bankBetrayalField} from "./bank-betrayal-case.js";
import {isDeepStrictEqual} from "node:util";
import {applyCommercePhoneAction,readCommercePhone} from "./commerce-phone.js";

const plain = v => v && typeof v === "object" && !Array.isArray(v);

/** Same authenticated actor on both paths; only a write takes the world/chat leases. */
export function createCityCommerceRuntime({
  db, enabled, authorized, ready, resolveWorld, loadRoster, readLocation, readClock,
  isBusy, resolveLiveGift = async () => null, withMutationLease, onCommitted = () => {}, conditionsEnabled = () => false, now = Date.now,
}) {
  const available = chatId => enabled() && authorized(chatId) && ready();
  async function scope(chatId, worldId) {
    const rows = await db("bot_world_states", {
      world_id:"eq." + worldId,select:"world_id,world_state,updated_at",limit:"1",
    });
    const row = rows?.[0];
    if (!Array.isArray(rows) || rows.length !== 1 || String(row?.world_id) !== worldId ||
      !plain(row.world_state) || !Number.isFinite(Date.parse(row.updated_at))) return null;
    const realMs = now();
    const [characters, confirmedLocationId] = await Promise.all([
      loadRoster(worldId),readLocation(chatId,worldId),
    ]);
    const cityMs = readClock(row.world_state,realMs);
    if (!Number.isSafeInteger(cityMs) || !Array.isArray(characters)) return null;
    return {row,world:row.world_state,worldId,characters,realMs,cityMs,confirmedLocationId,conditionsEnabled:conditionsEnabled()};
  }
  return async function run(chatId, action = null) {
    if (!available(chatId)) return null;
    const worldId = String(await resolveWorld(chatId) || "");
    if (!worldId) return null;
    if (action === null) {
      const current = await scope(chatId,worldId);
      const state = current && readCommercePhone(current);
      return state ? {ok:true,state} : null;
    }
    return withMutationLease(chatId,worldId,async () => {
      if (!available(chatId) || String(await resolveWorld(chatId) || "") !== worldId) return null;
      const current = await scope(chatId,worldId);
      if (!current) return null;
      if (await isBusy(chatId,worldId,current.world,action)) return {ok:false,reason:"world_busy"};
      const liveGift=["item","car_gift"].includes(action.action)&&action.payload?.conversationId?await resolveLiveGift(chatId,worldId,action.payload,{homeKeys:action.action==="car_gift",locationId:current.confirmedLocationId}):null;
      const result = applyCommercePhoneAction({...current,request:action,liveGift});
      if (!result.ok) return {ok:false,reason:result.reason};
      const updatedAt=new Date(Math.max(current.realMs,Date.parse(current.row.updated_at)+1)).toISOString();
      const saved=await db("bot_world_states",{
        world_id:"eq."+worldId,updated_at:"eq."+current.row.updated_at,
      },"PATCH",{world_state:result.world,updated_at:updatedAt});
      const committed=saved?.[0];
      if (!Array.isArray(saved)||saved.length!==1||String(committed?.world_id)!==worldId||
          committed.world_state?.living_world_phone_revision!==result.revision||
          committed.world_state?.living_world_finance_player_id!==result.world.living_world_finance_player_id||
          action.action.startsWith("chat_")&&["living_world_city_economy","living_world_city_inventory","living_world_chat_money_requests","city_text_inbox"].some(key=>
            !isDeepStrictEqual(committed.world_state?.[key],result.world[key]))||
          ["buy_business","business_role","business_staff","bank_investment","bank_public_statement"].includes(action.action)&&["city_municipal_bank","city_business_staff","city_owned_businesses","city_sofia_career","city_sofia_career_memory","city_text_inbox","living_world_city_economy"].some(key=>
            !isDeepStrictEqual(committed.world_state?.[key],result.world[key]))||
          action.action==="city_episode"&&!isDeepStrictEqual(committed.world_state?.[seasonField],result.world[seasonField])||
          action.action==="business_story"&&[businessStoriesField,"living_world_city_economy"].some(key=>!isDeepStrictEqual(committed.world_state?.[key],result.world[key]))||
          action.action==="bank_betrayal_case"&&!isDeepStrictEqual(committed.world_state?.[bankBetrayalField],result.world[bankBetrayalField])||
          action.action==="granov_bank_offer"&&!isDeepStrictEqual(committed.world_state?.city_granov_business_offer,result.world.city_granov_business_offer)||
          action.action==="fund_project"&&(!isDeepStrictEqual(committed.world_state?.living_world_project_funding,result.world.living_world_project_funding)||
            !isDeepStrictEqual(committed.world_state?.living_world_city_economy,result.world.living_world_city_economy))) {
        return {ok:false,reason:"write_not_confirmed"};
      }
      onCommitted(worldId);
      return {ok:true,revision:result.revision,...(result.giftReaction?{giftReaction:result.giftReaction}:{})};
    });
  };
}
