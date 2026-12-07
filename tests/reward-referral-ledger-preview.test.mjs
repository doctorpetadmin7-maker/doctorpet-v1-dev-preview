import {PROVIDERS} from '../shared/guardian-rewards.mjs';
import {createReferralLedgerPreview} from '../shared/reward-referral-ledger-preview.mjs';
function runTests(){
 let n=0;const eq=(a,b)=>{if(a!==b)throw Error(String(a)+" != "+String(b));n++};const rejects=fn=>{let yes=false;try{fn()}catch{yes=true}eq(yes,true)};
 eq(PROVIDERS.length,8);const l=createReferralLedgerPreview(),e={mode:"TEST",provider:"greenp",transactionId:"demo-001",hospitalId:"test:c",netWon:100,status:"CONFIRMED"};
 eq(l.apply(e),"RECORDED");eq(l.apply(e),"DUPLICATE");let s=l.snapshot();eq(s.total,1000000n);eq(s.guardian,500000n);eq(s.hospital,50000n);eq(s.referral,50000n);eq(s.doctorpet,400000n);eq(s.hospitals[0].total,0n);eq(s.hospitals[1].direct,50000n);eq(s.hospitals[2].own,50000n);
 rejects(()=>l.apply({...e,mode:"LIVE"}));rejects(()=>l.apply({...e,hospitalId:"test:a"}));rejects(()=>l.apply({...e,referringHospitalId:"test:a"}));rejects(()=>l.apply({...e,netWon:101}));rejects(()=>l.apply({...e,provider:"unknown"}));rejects(()=>l.apply({...e,transactionId:"missing",status:"REVERSED"}));rejects(()=>l.apply({...e,policy:{guardianBps:5000,hospitalBps:1000,referralBps:500}}));
 eq(l.apply({...e,provider:"jeonggam",hospitalId:"test:b",netWon:35}),"RECORDED");s=l.snapshot();eq(s.hospitals[0].direct,17500n);eq(s.hospitals[1].own,17500n);eq(s.total,s.guardian+s.hospital+s.referral+s.doctorpet);
 eq(l.apply({...e,status:"REVERSED"}),"REVERSED");eq(l.apply({...e,status:"REVERSED"}),"DUPLICATE");eq(l.apply(e),"DUPLICATE");eq(l.snapshot().confirmed,1);eq(l.snapshot().reversed,1);
 eq(l.apply({...e,transactionId:"demo-002",hospitalId:"test:a",policy:{guardianBps:5000,hospitalBps:500,referralBps:500}}),"RECORDED");s=l.snapshot();eq(s.hospitals[0].own,50000n);eq(s.doctorpet,590000n);eq(s.total,s.guardian+s.hospital+s.referral+s.doctorpet);return n;
}
console.log('Referral ledger checks passed:',runTests());
