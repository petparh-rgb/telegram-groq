// Explicit owner-approved residence assignment for this fictional world.
export const cityVictoriaHouseholdId="5a373c5e-a9c2-4b4c-88ba-1276f7cc947e";
export const cityVictoriaHouseholdWorldId="d6fa98a8-6e95-4c4d-aee0-c7ef35d40401";
export const isVictoriaHouseholdResident=person=>String(person?.id??"")===cityVictoriaHouseholdId;
export const isVictoriaHouseholdMember=(worldId,person)=>worldId===cityVictoriaHouseholdWorldId&&isVictoriaHouseholdResident(person);
