// Simulation only. Not a ledger, contract, payout or production setting.
export const DEFAULTS=Object.freeze({"hospitals":1,"guardians":100,"participation":20,"views":2,"settlement":35,"platformShare":50,"days":30});
export const LIMITS=Object.freeze({"hospitals":[1,10000],"guardians":[0,10000],"participation":[0,100],"views":[0,100],"settlement":[0,10000],"platformShare":[0,100],"days":[1,31]});
export const LIVE_SETTLEMENT_ENABLED=false;
export function estimate(input) {
  for (const [key,[min,max]] of Object.entries(LIMITS)) {
    const value=input[key];
    if(!Number.isSafeInteger(value)||value<min||value>max) throw new RangeError(key);
  }
  const registered=input.hospitals*input.guardians;
  const dailyParticipants=registered*input.participation/100;
  const monthlyCompletions=dailyParticipants*input.views*input.days;
  const gross=monthlyCompletions*input.settlement;
  const platform=gross*input.platformShare/100;
  return {registered,dailyParticipants,monthlyCompletions,gross,platform,guardian:gross-platform,perHospital:platform/input.hospitals,annual:platform*12};
}
