// DEV only. Exact sub-won arithmetic; not a financial ledger or actual point policy. Direct referrer only; never traverse ancestry.
export const LIVE_REFERRAL_PAYOUT_ENABLED=false;
export const DEFAULT_POLICY=Object.freeze({guardianBps:5000,hospitalBps:1000,referralBps:1000});
export function splitReferralPreview({netWon,hospitalId=null,referringHospitalId=null,policy=DEFAULT_POLICY,mode="TEST"}) {
  if(mode!=="TEST") throw new Error("Live payout disabled");
  if(!Number.isSafeInteger(netWon)||netWon<0) throw new RangeError("Invalid net settlement");
  for(const id of [hospitalId,referringHospitalId]) if(id!==null&&(typeof id!=="string"||!/^test:[A-Za-z0-9_-]{1,80}$/.test(id))) throw new Error("Synthetic hospital IDs only");
  if(referringHospitalId!==null&&(!hospitalId||hospitalId===referringHospitalId)) throw new Error("Invalid direct referral");
  if(policy.guardianBps!==5000||![policy.hospitalBps,policy.referralBps].every(x=>Number.isInteger(x)&&x>=500&&x<=1000)) throw new RangeError("Demo policy outside allowed range");
  const gross=BigInt(netWon)*10000n;
  const guardian=BigInt(netWon)*BigInt(policy.guardianBps);
  const hospital=hospitalId?BigInt(netWon)*BigInt(policy.hospitalBps):0n;
  const referral=referringHospitalId?BigInt(netWon)*BigInt(policy.referralBps):0n;
  return Object.freeze({unit:"0.0001 KRW",total:gross,guardian,hospital,referral,doctorpet:gross-guardian-hospital-referral});
}
export function estimateHospitalReferral({guardians=100,participation=20,views=2,settlement=35,days=30,directHospitals=10,hospitalBps=1000,referralBps=1000}={}) {
  const ranges={guardians:[guardians,0,10000],participation:[participation,0,100],views:[views,0,100],settlement:[settlement,0,10000],days:[days,1,31],directHospitals:[directHospitals,0,5497]};
  for(const [k,[v,min,max]] of Object.entries(ranges)) if(!Number.isSafeInteger(v)||v<min||v>max) throw new RangeError(k);
  const policy={guardianBps:5000,hospitalBps,referralBps};
  splitReferralPreview({netWon:0,policy});
  // Expected monthly KRW x 10000; fractional expected completions are not real transactions.
  const perHospital=BigInt(guardians)*BigInt(participation)*BigInt(views)*BigInt(settlement)*BigInt(days)*100n;
  const own=perHospital*BigInt(hospitalBps)/10000n;
  const direct=perHospital*BigInt(directHospitals)*BigInt(referralBps)/10000n;
  return Object.freeze({unit:"0.0001 KRW",perHospital,own,direct,total:own+direct,annual:(own+direct)*12n});
}
