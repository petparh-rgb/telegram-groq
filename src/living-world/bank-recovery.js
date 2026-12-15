// Fictional City credits. The acquisition price goes to the city; the
// recapitalization stays in the business, never in anyone's personal wallet.
export const cityBankBailout=30_000_000;
export const cityBankRecoveryCapital=25_000_000;
export const cityBankRecoveryDay=86_400_000;
export const cityBankAbsenceFee=650_000;
const receipt=id=>typeof id==="string"&&/^[a-f0-9]{32}$/u.test(id);
export function readBankRecovery({world,worldId,cityMs}){
 const city=world?.city_municipal_bank,portfolio=world?.city_owned_businesses;
 const sale=city?.worldId===worldId&&city.version===1?city.sale:null;
 const bank=portfolio?.worldId===worldId?portfolio.entries?.bank:null;
 if(!bank||!sale||!receipt(sale.receiptId)||sale.receiptId!==bank.receiptId||
  sale.buyerId!==portfolio.ownerId||!Number.isSafeInteger(sale.at)||sale.at>cityMs)return null;
 const r=city.recovery;
 const funded=Boolean(r&&r.saleReceiptId===sale.receiptId&&r.amount===cityBankRecoveryCapital&&receipt(r.receiptId)&&
   r.receiptId!==sale.receiptId&&Number.isSafeInteger(r.at)&&r.at>=sale.at&&r.at<=cityMs);
 const normalReadyAt=funded?r.at+7*cityBankRecoveryDay:null;
 // A booked expense against the bank's own recovery reserve, never against
 // a depositor or the shareholder personally. The record survives later trips.
 const l=city.absenceLoss;
 const loss=funded&&l?.kind==="migration_reschedule_fee"&&receipt(l.tripId)&&l.saleReceiptId===sale.receiptId&&
  l.amount===cityBankAbsenceFee&&Number.isSafeInteger(l.at)&&l.at>=r.at&&l.at<=cityMs&&l.at<normalReadyAt
  ?l:null;
 const readyAt=normalReadyAt===null?null:normalReadyAt+(loss?cityBankRecoveryDay:0);
 // Fail closed on a malformed existing recovery receipt.
 const status=funded?(cityMs>=readyAt?"operational":"recovering"):"needs_capital";
 return {status,required:cityBankRecoveryCapital,invested:funded?r.amount:0,
  investedAt:funded?r.at:null,readyAt,saleReceiptId:sale.receiptId,
  canInvest:!Object.hasOwn(city,"recovery"),
  ...(loss?{absenceLoss:loss.amount,recoveryReserve:r.amount-loss.amount}:{})};
}
export function attachBankRecovery({world,worldId,playerId,cityMs,receipt:r}){
 const q=readBankRecovery({world,worldId,cityMs}),s=world?.city_municipal_bank;
 if(!q?.canInvest||s.sale.buyerId!==playerId||r?.kind!=="bank_investment"||r.amount!==cityBankRecoveryCapital||
  r.saleReceiptId!==q.saleReceiptId||r.cityAt!==cityMs||!receipt(r.id)||
  !world.living_world_city_economy?.accounts?.some(a=>a.actorId===playerId&&a.journal?.at(-1)?.id===r.id))return null;
 return {...world,city_municipal_bank:{...s,recovery:{amount:r.amount,at:cityMs,receiptId:r.id,saleReceiptId:r.saleReceiptId}}};
}
