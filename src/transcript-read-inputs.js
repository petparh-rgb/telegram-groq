// Read-only inputs for an already authorized transcript. The historical
// roster depends on the ledger; history and invitation rows do not.
export async function loadTranscriptInputs({readLedger,readHistorical,readMessages,readAccepted}) {
  const [roster,messages,accepted] = await Promise.all([
    (async()=>{const ledger=await readLedger();return {ledger,historical:await readHistorical(ledger)};})(),
    (async()=>{const rows=await readMessages();if(!Array.isArray(rows))throw new Error("Invalid transcript");return rows;})(),
    (async()=>{const rows=await readAccepted();if(!Array.isArray(rows))throw new Error("Invitation event lookup not confirmed");return rows;})(),
  ]);
  return {...roster,messages,accepted};
}
