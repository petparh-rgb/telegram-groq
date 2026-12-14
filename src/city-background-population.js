// Aggregate residents, not entries in the resident registry. Pure function of
// the game calendar; never materializes characters, coordinates or journeys.
const populationByDistrict=Object.freeze({residential:5_025_000,prestige:975_000});
export const cityPopulation=Object.values(populationByDistrict).reduce((count,n)=>count+n,0);
export const cityBankClients=4_000_000;
// Keep the existing 79% voting-age/registration share for pending elections.
export const cityEligibleVoters=Math.round(cityPopulation*79/100);
const weights=(h,weekend)=>{
 if(h<6)return weekend?[3,92,4,1]:[3,94,2,1];
 if(h<9)return weekend?[8,77,6,9]:[31,53,4,12];
 if(h<17)return weekend?[12,35,33,20]:[59,19,8,14];
 if(h<20)return weekend?[9,39,40,12]:[28,38,21,13];
 if(h<23)return weekend?[5,58,33,4]:[7,69,20,4];
 return weekend?[4,83,12,1]:[4,90,5,1];
};
export function readCityBackgroundPopulation(cityNow){
 if(!(cityNow instanceof Date)||!Number.isFinite(cityNow.getTime()))return null;
 const total=cityPopulation,h=cityNow.getUTCHours();
 const day=cityNow.getUTCDay(),weekend=day===0||day===6;
 const current=weights(h,weekend),next=weights((h+1)%24,h===23?(day===5||day===6):weekend);
 const minute=cityNow.getUTCMinutes()/60;
 const [working,home,leisure]=current.slice(0,3).map((w,i)=>Math.round(total*(w+(next[i]-w)*minute)/100));
 return {total,working,home,leisure,errands:total-working-home-leisure};
}
