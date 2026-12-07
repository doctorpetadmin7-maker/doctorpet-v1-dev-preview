// Server-side reference ONLY. No deployed route, external call, or payout.
import {createHash, randomBytes, timingSafeEqual} from 'node:crypto';
export const LIVE_TNK_ENABLED = false;
export function createParticipantToken(){return 'dp_'+randomBytes(24).toString('base64url');}
const validToken = s => typeof s==='string' && /^dp_[A-Za-z0-9_-]{32}$/.test(s);
export function buildTnkWebUrl({appId,participantToken}){
  if(typeof appId!=='string'||! /^[A-Za-z0-9_-]{1,32}$/.test(appId)||!validToken(participantToken))throw new Error('INVALID_LAUNCH');
  const url=new URL('https://api3.tnkfactory.com/tnk/offerwall.web.main');
  url.searchParams.set('app_id',appId);
  url.searchParams.set('md_user_nm',participantToken);
  return url.href;
}
// Assumes form-encoded POST, to be confirmed with TNK before deploying.
// The legacy TNK MD5 check binds the token and sequence, NOT monetary fields.
export function inspectTnkWebPostback({body,appKey}){
  if(typeof appKey!=='string'||!appKey.trim())throw new Error('NO_SERVER_KEY');
  if(typeof body!=='string'||body.length>16384)throw new Error('INVALID_BODY');
  const p=new URLSearchParams(body);
  const field=(name,max)=>{const v=p.getAll(name);if(v.length!==1||!v[0]||v[0].length>max)throw new Error('INVALID_FIELD');return v[0];};
  const token=field('md_user_nm',256),seq=field('seq_id',50),check=field('md_chk',32);
  if(!validToken(token)||!/^[\x21-\x7e]{1,50}$/.test(seq)||!/^[a-fA-F0-9]{32}$/.test(check))throw new Error('INVALID_ID');
  const expected=createHash('md5').update(appKey+token+seq,'utf8').digest();
  if(!timingSafeEqual(expected,Buffer.from(check,'hex')))throw new Error('BAD_CHECK');
  const long=name=>{const v=field(name,19);if(!/^\d{1,19}$/.test(v)||BigInt(v)>9223372036854775807n)throw new Error('INVALID_INTEGER');return BigInt(v);};
  const payAmt=long('pay_amt'),payPnt=long('pay_pnt'),campaignId=long('app_id');
  if(campaignId===0n)throw new Error('INVALID_CAMPAIGN');
  // Never return an approval or grant points solely based on this checksum.
  return Object.freeze({provider:'tnk',participantToken:token,sequenceId:seq,publisherAmountWon:payAmt,advertisedPoints:payPnt,campaignId,decision:'REVIEW_ONLY',liveEnabled:false});
}
