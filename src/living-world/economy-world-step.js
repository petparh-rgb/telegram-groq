import {financeRoster} from "./finance-player.js";
import {advanceEconomy,readEconomyHints} from "./city-economy.js";
import {advanceResidentCommerce,recordPurchaseDelta} from "./city-inventory.js";
import {advanceFamilyRequests} from "./family-requests.js";
import {advanceFamilyBank} from "./family-bank.js";
import {advanceFinancialMemory} from "./financial-psychology.js";
import {buildFinancialRelationshipContexts} from "./financial-relationship-context.js";
import {formatPublicMaxWealth} from "./city-business-staff.js";

const keys = [
  "living_world_finance_player_id","living_world_phone_revision","living_world_city_economy",
  "living_world_city_inventory","living_world_family_requests","living_world_family_bank",
  "living_world_financial_promises","living_world_financial_memory","living_world_shared_transport",
  "living_world_private_residences",
];
export const readEconomyState = world => Object.fromEntries(keys.filter(key=>Object.hasOwn(world,key)).map(key=>[key,world[key]]));

export function economyPlanningContext({world,worldId,characters,cityMs,realMs,occupiedIds}) {
  const finance=financeRoster(characters,worldId,world.living_world_finance_player_id);
  if(!finance) return [];
  const own=readEconomyHints({previous:world.living_world_city_economy,characters:finance.characters.filter(c=>String(c.id)!==finance.playerId),worldId,realMs,occupiedIds});
  const personal=buildFinancialRelationshipContexts({world,worldId,characters:finance.characters,cityMs,realMs,occupiedIds});
  return [
    "ЭКОНОМИКА ГОРОДА: только вымышленные деньги. Если житель действительно выполнил работу в своё рабочее время, можешь предложить доход. Если он хочет что-то купить, опиши лишь намерение, а не свершившуюся покупку. Для фактического списания нужны подтверждённое место, остаток и каталог. Макс не исполнитель, не планируй его траты и не раскрывай частные кошельки других жителей; подтверждённое публичное состояние Макса — исключение.",
    formatPublicMaxWealth({world,worldId,realMs}),
    "Необязательно: city_economy_transactions (до 4) = [{actor_id,kind (income или purchase),category (work для income либо точный SKU),location_id для purchase,event_description (дословное отдельное событие из events, participant_ids и known_by содержат только исполнителя)}]. При естественном желании София может отправить family_purchase_requests (до 1) = [{actor_id,store_id (точный ID магазина),lines:[{sku,quantity (1–5)}],event_description (дословное индивидуальное событие из events, известно только Софии)}]. Это просьба, не оплата или согласие Макса. По желанию добавь эти массивы в тот же JSON, иначе опусти.",
    "Цены и места (по игровому каталогу): "+JSON.stringify(Object.entries(own.prices).filter(([id])=>!["delivery","car_service","property_service"].includes(id)&&!id.startsWith("asset_")).slice(0,36).map(([id,price])=>[id,price,own.venues?.[id]?.slice(0,4)])),
    "Доступные покупки: объект «ID → доступные SKU». Данные только для владельца; не упоминай чужие покупки или суммы: "+JSON.stringify(Object.fromEntries(own.wallets.slice(0,12).map(row=>[row.actor_id,row.affordable.slice(0,35)]))),
    Object.keys(personal).length ? "Отдельные знания каждого жителя о своих подтверждённых финансовых поступках, только для его реакции: "+JSON.stringify(Object.fromEntries(Object.entries(personal).slice(0,6).map(([id,text])=>[id,text.slice(0,350)]))) : "",
  ].filter(Boolean);
}

/** Called only inside the authoritative city checkpoint, after event evidence is saved. */
export function advanceCityEconomyWorld({enabled,world,worldId,characters,cityMs,realMs,realStart,
  occupiedIds,proposals,savedRows,runKey,eventCityAt,conditionsEnabled}) {
  const prior=readEconomyState(world);
  if(!enabled)return prior;
  const finance=financeRoster(characters,worldId,world.living_world_finance_player_id);
  if(!finance)return prior;
  const active=finance.characters.filter(c=>String(c.id)!==finance.playerId);
  const scope={worldId,cityMs,realMs,realStart,occupiedIds,savedRows,runKey,eventCityAt,conditionsEnabled,world};
  const next={...prior,living_world_finance_player_id:finance.playerId};
  const accounts=advanceEconomy({...scope,previous:prior.living_world_city_economy,characters:active,proposals:proposals?.city_economy_transactions,requirePresence:true});
  const inventory=advanceResidentCommerce({...scope,previous:prior.living_world_city_inventory,characters:active,proposals:proposals?.resident_commerce_actions});
  const delta=recordPurchaseDelta({previous:inventory,economyBefore:prior.living_world_city_economy,economyAfter:accounts,worldId,cityMs,realMs});
  if(delta.ok){
    next.living_world_city_economy=accounts;next.living_world_city_inventory=delta.state;
  }
  next.living_world_family_requests=advanceFamilyRequests({...scope,previous:prior.living_world_family_requests,characters:finance.characters,proposals:proposals?.family_purchase_requests});
  const bank=advanceFamilyBank({...scope,characters:finance.characters,mandate:prior.living_world_family_bank,
    previous:next.living_world_city_economy,commerce:next.living_world_city_inventory,requests:next.living_world_family_requests});
  if(bank.changed){
    next.living_world_family_bank=bank.mandate;next.living_world_city_economy=bank.state;
    next.living_world_city_inventory=bank.commerce;next.living_world_family_requests=bank.requests;
  }
  next.living_world_financial_memory=advanceFinancialMemory({...scope,characters:finance.characters,previous:prior.living_world_financial_memory,
    economy:next.living_world_city_economy,commerce:next.living_world_city_inventory,
    requests:next.living_world_family_requests,promises:prior.living_world_financial_promises});
  // Setting undefined would erase a good concurrent checkpoint on serialization.
  return Object.fromEntries(Object.entries(next).filter(([,v])=>v!==undefined));
}
