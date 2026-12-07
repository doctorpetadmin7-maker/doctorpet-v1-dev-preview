// DEV-only synthetic ledger; no external requests, member data, durable storage or payouts.
import {PROVIDERS} from './guardian-rewards.mjs';
import {DEFAULT_POLICY,splitReferralPreview} from './reward-referral-preview.mjs';
export const HOSPITALS=Object.freeze([{"id":"test:a","name":"가상 A병원","referrer":null},{"id":"test:b","name":"가상 B병원","referrer":"test:a"},{"id":"test:c","name":"가상 C병원","referrer":"test:b"}].map(h=>Object.freeze(h)));
export function createReferralLedgerPreview(){
 const rows=new Map();
 function apply(e){
  if(e?.mode!=="TEST")throw Error("Live disabled");
  if(!PROVIDERS.some(p=>p.id===e.provider)||typeof e.transactionId!=="string"||!/^[A-Za-z0-9_-]{1,80}$/.test(e.transactionId))throw Error("Invalid provider or transaction");
  if(Object.hasOwn(e,"referringHospitalId"))throw Error("Referrer is fixed by test mapping");
  if(!["CONFIRMED","REVERSED"].includes(e.status)||!Number.isSafeInteger(e.netWon)||e.netWon<=0)throw Error("Invalid event");
  const h=HOSPITALS.find(x=>x.id===e.hospitalId);if(!h)throw Error("Unknown synthetic hospital");
  const key=JSON.stringify([e.provider,e.transactionId]),prior=rows.get(key);
  if(prior&&(prior.netWon!==e.netWon||prior.hospitalId!==h.id))throw Error("Conflict");
  if(e.status==="REVERSED"){
    if(!prior)throw Error("Original missing");if(prior.status==="REVERSED")return "DUPLICATE";
    rows.set(key,Object.freeze({...prior,status:"REVERSED"}));return "REVERSED";
  }
  const policy=e.policy??DEFAULT_POLICY;
  const split=splitReferralPreview({netWon:e.netWon,hospitalId:h.id,referringHospitalId:h.referrer,policy});
  if(prior){if(prior.hospitalBps!==policy.hospitalBps||prior.referralBps!==policy.referralBps)throw Error("Policy conflict");return "DUPLICATE";}
  rows.set(key,Object.freeze({...split,hospitalId:h.id,referrer:h.referrer,netWon:e.netWon,hospitalBps:policy.hospitalBps,referralBps:policy.referralBps,status:"CONFIRMED"}));return "RECORDED";
 }
 function snapshot(){
  const active=[...rows.values()].filter(r=>r.status==="CONFIRMED"),sum=k=>active.reduce((n,r)=>n+r[k],0n);
  return {mode:"TEST",liveEnabled:false,confirmed:active.length,reversed:rows.size-active.length,total:sum("total"),guardian:sum("guardian"),hospital:sum("hospital"),referral:sum("referral"),doctorpet:sum("doctorpet"),hospitals:HOSPITALS.map(h=>{const own=active.filter(r=>r.hospitalId===h.id).reduce((n,r)=>n+r.hospital,0n),direct=active.filter(r=>r.referrer===h.id).reduce((n,r)=>n+r.referral,0n);return {id:h.id,name:h.name,own,direct,total:own+direct};})};
 }
 return Object.freeze({apply,snapshot});
}
