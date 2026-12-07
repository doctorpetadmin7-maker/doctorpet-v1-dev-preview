// Development-only settlement simulator. No provider calls, credits, payouts, secrets, or persistent ledger.
// Pass NET publisher settlement, not gross advertiser spend. Default 50/50; odd won goes to guardian.
// Real integration must authenticate callbacks on server, resolve a verified participant, and use durable unique keys and atomic DB transactions. Full reversals only in this prototype.
import {PROVIDERS as CATALOG} from "./guardian-rewards.mjs";
export const PROVIDERS=Object.freeze(CATALOG.map(p=>p.id));
export const LIVE_SETTLEMENT_ENABLED=false;
export function splitNetWon(netWon,platformBps=5000) {
  if(!Number.isSafeInteger(netWon)||netWon<=0) throw new RangeError("netWon must be a positive integer");
  if(!Number.isInteger(platformBps)||platformBps<0||platformBps>10000) throw new RangeError("platformBps out of range");
  const platformWon=Number(BigInt(netWon)*BigInt(platformBps)/10000n);
  return Object.freeze({netWon,platformBps,platformWon,guardianWon:netWon-platformWon});
}
export function createSettlementPreview() {
  const rows=new Map();
  function apply(event) {
    if(event?.mode!=="TEST") throw new Error("Live settlement disabled");
    if(!PROVIDERS.includes(event.provider)) throw new Error("Unknown provider");
    if(typeof event.transactionId!=="string"||!event.transactionId.trim()||event.transactionId.length>256) throw new Error("Invalid transaction ID");
    if(typeof event.testParticipantId!=="string"||!/^test:[A-Za-z0-9_-]{1,80}$/.test(event.testParticipantId)) throw new Error("Use synthetic participant ID");
    if(!["CONFIRMED","REVERSED"].includes(event.status)) throw new Error("Unsupported status");
    const key=JSON.stringify([event.provider,event.transactionId]);
    const prior=rows.get(key);
    if(event.status==="REVERSED"){
      if(!prior||prior.testParticipantId!==event.testParticipantId||prior.netWon!==event.netWon) throw new Error("Reversal does not match original");
      if(event.platformBps!==undefined&&event.platformBps!==prior.platformBps) throw new Error("Reversal policy mismatch");
      if(prior.status==="REVERSED") return Object.freeze({outcome:"DUPLICATE",row:prior});
      const reversed=Object.freeze({...prior,status:"REVERSED"});
      rows.set(key,reversed);
      return Object.freeze({outcome:"REVERSED",row:reversed});
    }
    const split=splitNetWon(event.netWon,event.platformBps);
    if(prior){
      if(prior.testParticipantId!==event.testParticipantId||prior.netWon!==split.netWon||prior.platformBps!==split.platformBps) throw new Error("Conflicting transaction");
      return Object.freeze({outcome:"DUPLICATE",row:prior});
    }
    const row=Object.freeze({provider:event.provider,transactionId:event.transactionId,testParticipantId:event.testParticipantId,status:"CONFIRMED",...split});
    rows.set(key,row);
    return Object.freeze({outcome:"RECORDED",row});
  }
  function snapshot() {
    const active=[...rows.values()].filter(r=>r.status==="CONFIRMED");
    const total=key=>active.reduce((sum,r)=>sum+BigInt(r[key]),0n).toString();
    return Object.freeze({mode:"TEST",liveEnabled:false,confirmedCount:active.length,reversedCount:rows.size-active.length,netWon:total("netWon"),platformWon:total("platformWon"),guardianWon:total("guardianWon")});
  }
  return Object.freeze({apply,snapshot});
}
