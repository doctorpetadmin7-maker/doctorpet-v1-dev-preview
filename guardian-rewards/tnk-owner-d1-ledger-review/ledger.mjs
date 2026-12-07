// Inject only an isolated DEV D1 binding. No Worker routes or provider I/O.
const scope=/^[A-Za-z0-9_-]{1,96}$/;
const subjectPattern=/^ow_[a-f0-9]{32}$/;
const seq=/^[A-Za-z0-9_-]{1,128}$/;
const camp=/^[1-9][0-9]{0,18}$/;
export function createOwnerTnkD1Ledger({db,mode,ownerPlacement,guardianPlacement,officialCampaign,verifiedIsolation,reauthorizeOwner}) {
  if(mode!=='dev-owner-tnk-test'||verifiedIsolation!==true||
     !scope.test(ownerPlacement??'')||!scope.test(guardianPlacement??'')||
     ownerPlacement.toLowerCase()===guardianPlacement.toLowerCase()||
     typeof officialCampaign!=='string'||!camp.test(officialCampaign)||
     typeof db?.prepare!=='function'||typeof db?.batch!=='function'||typeof reauthorizeOwner!=='function') {
    throw new Error('TEST_LEDGER_NOT_READY');
  }
  const isPlacement=p=>p===ownerPlacement;
  const randomSubject=()=> 'ow_'+Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
  return Object.freeze({
    async getOrCreateOpaqueSubject({placement,personId,hospitalId,roomId}) {
      if(!isPlacement(placement)||![personId,hospitalId,roomId].every(x=>scope.test(x??'')))return null;
      const query=db.prepare('SELECT subject FROM owner_tnk_test_subject WHERE placement=? AND person_id=? AND hospital_id=? AND room_id=?');
      const [, result]=await db.batch([
        db.prepare('INSERT INTO owner_tnk_test_subject (placement,subject,person_id,hospital_id,room_id) VALUES (?,?,?,?,?) ON CONFLICT(placement,person_id,hospital_id,room_id) DO NOTHING')
          .bind(placement,randomSubject(),personId,hospitalId,roomId),
        query.bind(placement,personId,hospitalId,roomId)
      ]);
      return result?.results?.[0]?.subject??null;
    },
    async findEnrolledOwnerSubject({placement,subject}) {
      if(!isPlacement(placement)||!subjectPattern.test(subject??''))return null;
      const row=await db.prepare('SELECT person_id,hospital_id,room_id FROM owner_tnk_test_subject WHERE placement=? AND subject=?')
        .bind(placement,subject).first();
      if(!row||await reauthorizeOwner({personId:row.person_id,hospitalId:row.hospital_id,roomId:row.room_id})!==true)return null;
      return {placement,subject,roomId:row.room_id,active:true,verified:true,kind:'hospital',isOwner:true};
    },
    async recordTestReceiptOnce({placement,transactionId,campaign,ownerRoomId,subject,points}) {
      if(!isPlacement(placement)||campaign!==officialCampaign||points!==100||!scope.test(ownerRoomId??'')||
         !subjectPattern.test(subject??'')||!seq.test(transactionId??''))return 'conflict';
      const [insert, read]=await db.batch([
        db.prepare('INSERT INTO owner_tnk_test_receipt (placement,transaction_id,campaign,subject,owner_room_id,points) SELECT placement,?,?,subject,room_id,? FROM owner_tnk_test_subject WHERE placement=? AND subject=? AND room_id=? ON CONFLICT DO NOTHING')
          .bind(transactionId,campaign,points,placement,subject,ownerRoomId),
        db.prepare('SELECT campaign,subject,owner_room_id,points FROM owner_tnk_test_receipt WHERE placement=? AND transaction_id=?')
          .bind(placement,transactionId)
      ]);
      const row=read?.results?.[0];
      if(!row||row.campaign!==campaign||row.subject!==subject||row.owner_room_id!==ownerRoomId||row.points!==points)return 'conflict';
      return insert?.meta?.changes===1?'inserted':'duplicate';
    }
  });
}
