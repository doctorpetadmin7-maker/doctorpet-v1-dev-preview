// Server-only TNK adapter. Not mounted on any route. Never credits a wallet.
import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Callbacks are provisional. A trusted, independent reconciliation source must
 * confirm the placement, transaction, member, and both amounts before use.
 * A separate persistent wallet must enforce unique provider/transaction IDs.
 */
export function createTnkCallbackReader({enabled=false, appKey, lookupConfirmedEvent}={}) {
  const ready=enabled===true && typeof appKey==="string" && appKey.length>0 &&
    typeof lookupConfirmedEvent==="function";
  const positiveInt=value=>{
    if(typeof value!=="number" && typeof value!=="string")return undefined;
    if(!/^[1-9][0-9]{0,15}$/.test(String(value)))return undefined;
    const n=Number(value);
    return Number.isSafeInteger(n)?n:undefined;
  };
  return async function read(post){
    if(!ready)return {kind:"disabled"};
    if(!post || typeof post!=="object")return {kind:"invalid"};
    const {seq_id,md_user_nm,md_chk,pay_amt,pay_pnt}=post;
    if(typeof seq_id!=="string" || !/^[A-Za-z0-9_-]{1,50}$/.test(seq_id) ||
      typeof md_user_nm!=="string" || !/^dp_[A-Za-z0-9_-]{16,120}$/.test(md_user_nm) ||
      typeof md_chk!=="string" || !/^[a-fA-F0-9]{32}$/.test(md_chk))return {kind:"invalid"};
    const expected=createHash("md5").update(appKey+md_user_nm+seq_id,"utf8").digest();
    if(!timingSafeEqual(expected,Buffer.from(md_chk,"hex")))return {kind:"unverified"};
    const netWon=positiveInt(pay_amt),points=positiveInt(pay_pnt);
    if(netWon===undefined || points===undefined)return {kind:"invalid"};
    const receipt=await lookupConfirmedEvent({transactionId:seq_id,opaqueMemberId:md_user_nm});
    if(!receipt || receipt.confirmed!==true || receipt.transactionId!==seq_id || receipt.opaqueMemberId!==md_user_nm ||
      receipt.netWon!==netWon || receipt.points!==points)return {kind:"reconciliation_required"};
    return {kind:"verified",event:Object.freeze({provider:"tnk",transactionId:seq_id,opaqueMemberId:md_user_nm,netWon,points})};
  };
}
