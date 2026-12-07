// D1 candidate: durable review inbox only. No callback route or balance mutations.
export const LIVE_PAYOUT_ENABLED=false;
const INSERT=`INSERT INTO dp_tnk_review_receipts
(placement,seq_id,token,campaign_id,publisher_won,advertised_points,test_subject,hospital_id,referrer_id,policy_version,received_at_ms)
SELECT placement,?,token,?,?,?,test_subject,hospital_id,referrer_id,policy_version,?
FROM dp_tnk_review_participants WHERE placement=? AND token=? AND active=1
ON CONFLICT(placement,seq_id) DO NOTHING`;
const LOOKUP=`SELECT token,campaign_id,publisher_won,advertised_points FROM dp_tnk_review_receipts WHERE placement=? AND seq_id=?`;
const reply=(state,httpStatus)=>Object.freeze({state,httpStatus,liveEnabled:false});
const textId=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max&&/^[A-Za-z0-9_-]+$/.test(v);
const long=v=>typeof v==='bigint'&&v>=0n&&v<=9223372036854775807n;
// Call only from a private server after inspectTnkWebPostback and trusted ingress checks.
// A valid checksum is not proof of the amount. Never credit or acknowledge HTTP 200 here.
export async function stageTnkReceipt({db,placement,receipt,reviewEnabled=false,ingressVerified=false,nowMs=Date.now()}){
  if(reviewEnabled!==true)return reply('DISABLED',503);
  if(ingressVerified!==true)return reply('UNVERIFIED_INGRESS',403);
  if(!textId(placement,32)||receipt?.provider!=='tnk'||receipt?.decision!=='REVIEW_ONLY'||receipt.liveEnabled!==false||!/^dp_[A-Za-z0-9_-]{32}$/.test(receipt.participantToken||'')||!textId(receipt.sequenceId,50)||!long(receipt.campaignId)||receipt.campaignId===0n||!long(receipt.publisherAmountWon)||!long(receipt.advertisedPoints)||!Number.isSafeInteger(nowMs)||nowMs<0)return reply('INVALID_RECEIPT',400);
  const token=receipt.participantToken,seq=receipt.sequenceId,campaign=receipt.campaignId.toString(),amount=receipt.publisherAmountWon.toString(),points=receipt.advertisedPoints.toString();
  try{
    const inserted=await db.prepare(INSERT).bind(seq,campaign,amount,points,nowMs,placement,token).run();
    if(inserted?.meta?.changes===1)return reply('STAGED',503);
    const prior=await db.prepare(LOOKUP).bind(placement,seq).first();
    if(!prior)return reply('UNKNOWN_OR_INACTIVE_PARTICIPANT',403);
    if(prior.token!==token||prior.campaign_id!==campaign||prior.publisher_won!==amount||prior.advertised_points!==points)return reply('CONFLICT',409);
    return reply('DUPLICATE_STAGED',503);
  }catch{return reply('STORAGE_ERROR',503);}
}
