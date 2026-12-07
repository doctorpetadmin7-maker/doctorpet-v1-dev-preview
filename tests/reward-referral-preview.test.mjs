import {LIVE_REFERRAL_PAYOUT_ENABLED,splitReferralPreview,estimateHospitalReferral} from '../shared/reward-referral-preview.mjs';
function runTests(){
 let n=0;const eq=(a,b)=>{if(a!==b)throw Error(String(a)+" != "+String(b));n++};const rejects=f=>{let rejected=false;try{f()}catch{rejected=true}eq(rejected,true)};
 eq(LIVE_REFERRAL_PAYOUT_ENABLED,false);
 const p={netWon:100,hospitalId:"test:a",referringHospitalId:"test:b"};
 const s=splitReferralPreview(p);
 eq(s.guardian,500000n);eq(s.hospital,100000n);eq(s.referral,100000n);eq(s.doctorpet,300000n);eq(s.total,s.guardian+s.hospital+s.referral+s.doctorpet);
 const odd=splitReferralPreview({...p,netWon:35});eq(odd.referral,35000n);eq(odd.total,odd.guardian+odd.hospital+odd.referral+odd.doctorpet);
 eq(splitReferralPreview({...p,referringHospitalId:null}).doctorpet,400000n);
 eq(splitReferralPreview({netWon:100}).doctorpet,500000n);
 eq(splitReferralPreview({...p,policy:{guardianBps:5000,hospitalBps:500,referralBps:500}}).doctorpet,400000n);
 rejects(()=>splitReferralPreview({...p,mode:"LIVE"}));rejects(()=>splitReferralPreview({...p,referringHospitalId:"test:a"}));rejects(()=>splitReferralPreview({...p,hospitalId:null}));rejects(()=>splitReferralPreview({...p,hospitalId:"actual-member"}));rejects(()=>splitReferralPreview({...p,netWon:1.5}));rejects(()=>splitReferralPreview({...p,policy:{guardianBps:5000,hospitalBps:1000,referralBps:2000}}));
 const e=estimateHospitalReferral();eq(e.perHospital,420000000n);eq(e.own,42000000n);eq(e.direct,420000000n);eq(e.total,462000000n);eq(e.annual,5544000000n);
 eq(estimateHospitalReferral({directHospitals:50}).direct,2100000000n);eq(estimateHospitalReferral({directHospitals:10,referralBps:500}).direct,210000000n);eq(estimateHospitalReferral({guardians:500}).direct,2100000000n);eq(estimateHospitalReferral({participation:0}).total,0n);eq(estimateHospitalReferral({directHospitals:0}).direct,0n);
 rejects(()=>estimateHospitalReferral({participation:101}));rejects(()=>estimateHospitalReferral({referralBps:0}));
 return n;
}
console.log('Referral preview checks passed:',runTests());
