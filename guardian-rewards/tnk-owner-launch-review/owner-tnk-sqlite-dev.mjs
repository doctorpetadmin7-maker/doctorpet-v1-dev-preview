import {createHash,timingSafeEqual} from 'node:crypto';
import {createTnkOwnerTestReceipt} from './owner-tnk-test-receipt.mjs';

const id=/^[A-Za-z0-9_-]{1,50}$/, p=/^ow_[a-f0-9]{32}$/, digits=/^(?:0|[1-9][0-9]{0,18})$/;
const fields=['seq_id','pay_pnt','md_user_nm','md_chk','app_id','pay_dt','app_nm','pay_amt','actn_id'];
export function createIsolatedOwnerTrial({db,origin,callbackPath,placement,guardianPlacement,officialCampaign,appKey,approved=false,isolated=false}) {
  if (!approved||!isolated||typeof appKey!=='string'||!appKey.length||typeof placement!=='string'||typeof guardianPlacement!=='string'||
      placement.toLowerCase()===guardianPlacement.toLowerCase()||!digits.test(officialCampaign)||
      typeof callbackPath!=='string'||!callbackPath.startsWith('/internal/tnk-owner-test/')) throw Error('OWNER_TRIAL_NOT_CONFIGURED');
  const get=(sql,...v)=>db.prepare(sql).get(...v);
  const run=(sql,...v)=>db.prepare(sql).run(...v);
  return {
    receive:createTnkOwnerTestReceipt({
      mode:'dev-owner-tnk-test',testReceipt:{isolated:true,approved:true,placement,guardianPlacement,officialCampaign,expectedPoints:100},
      async verifyTnkEnvelope(request) {
        const u=new URL(request.url);
        if(request.method!=='GET'||u.origin!==origin||u.pathname!==callbackPath||u.search.length>4096)return null;
        const q=u.searchParams;
        if([...q.keys()].length!==fields.length||fields.some(k=>q.getAll(k).length!==1))return null;
        const sub=q.get('md_user_nm'),seq=q.get('seq_id'),signature=q.get('md_chk');
        if(!p.test(sub)||!id.test(seq)||!/^[a-f0-9]{32}$/i.test(signature)||
           q.get('app_id')!==officialCampaign||q.get('pay_pnt')!=='100'||
           !digits.test(q.get('pay_dt'))||!digits.test(q.get('pay_amt'))||
           !/^[01245]$/.test(q.get('actn_id'))||!q.get('app_nm')||q.get('app_nm').length>120)return null;
        // TNK's signature does not attest points or campaign. We use an isolated
        // test route and configured exact campaign + fixed test award instead.
        const actual=createHash('md5').update(appKey+sub+seq).digest();
        if(!timingSafeEqual(actual,Buffer.from(signature,'hex')))return null;
        return {verified:true,placement,campaign:officialCampaign,production:false,diagnostic:false,points:100,subject:sub,transactionId:seq};
      },
      async findEnrolledOwnerSubject({placement:place,subject}){
        const row=get('SELECT room_id FROM owner_trial_subject WHERE placement=? AND subject=? AND active=1',place,subject);
        return row?{active:true,verified:true,isOwner:true,kind:'hospital',placement:place,roomId:row.room_id,subject}:null;
      },
      async recordTestReceiptOnce({placement:place,transactionId,campaign,ownerRoomId,subject,points}){
        // Insert only while the enrolled subject still owns this active test binding.
        const result=run('INSERT INTO owner_trial_receipt (placement,seq,campaign,subject,room_id,points) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM owner_trial_subject WHERE placement=? AND subject=? AND room_id=? AND active=1) ON CONFLICT(placement,seq) DO NOTHING',place,transactionId,campaign,subject,ownerRoomId,points,place,subject,ownerRoomId);
        if(result.changes===1)return 'inserted';
        const old=get('SELECT campaign,subject,room_id,points FROM owner_trial_receipt WHERE placement=? AND seq=?',place,transactionId);
        return !old?'not_ready':old.campaign===campaign&&old.subject===subject&&old.room_id===ownerRoomId&&old.points===points?'duplicate':'conflict';
      }
    }),
    // Call only after independently validating the signed-in owner and room.
    readTrialBalance({actorId,roomId}) {
      if(typeof actorId!=='string'||!actorId||typeof roomId!=='string'||!roomId)return null;
      const a=get('SELECT subject FROM owner_trial_subject WHERE placement=? AND room_id=? AND actor_id=? AND active=1',placement,roomId,actorId);
      if(!a)return null;
      return get('SELECT COUNT(*) AS records,COALESCE(SUM(points),0) AS points FROM owner_trial_receipt WHERE placement=? AND room_id=? AND subject=?',placement,roomId,a.subject);
    }
  };
}