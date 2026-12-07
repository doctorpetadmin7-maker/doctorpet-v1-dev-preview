import {LIVE_SETTLEMENT_ENABLED,splitNetWon,createSettlementPreview} from '../shared/reward-settlement-preview.mjs';
function runTests(){
  let checks=0;
  function equal(a,b){if(a!==b)throw Error(`Expected ${b}, got ${a}`);checks++;}
  function rejects(fn){let threw=false;try{fn();}catch{threw=true;}equal(threw,true);}
  equal(LIVE_SETTLEMENT_ENABLED,false);
  equal(splitNetWon(80).platformWon,40);
  equal(splitNetWon(70).guardianWon,35);
  equal(splitNetWon(35).platformWon,17);
  equal(splitNetWon(35).guardianWon,18);
  equal(splitNetWon(80,6000).platformWon,48);
  equal(splitNetWon(Number.MAX_SAFE_INTEGER).platformWon+splitNetWon(Number.MAX_SAFE_INTEGER).guardianWon,Number.MAX_SAFE_INTEGER);
  rejects(()=>splitNetWon(-1));rejects(()=>splitNetWon(1.5));rejects(()=>splitNetWon(80,10001));
  const p=createSettlementPreview(),e={mode:"TEST",provider:"tnk",transactionId:"abc",testParticipantId:"test:1",netWon:70,status:"CONFIRMED"};
  rejects(()=>p.apply({...e,mode:"LIVE"}));
  rejects(()=>p.apply({...e,provider:"unknown"}));
  rejects(()=>p.apply({...e,testParticipantId:"not-a-test-id"}));
  rejects(()=>p.apply({...e,status:"REVERSED"}));
  equal(p.apply(e).outcome,"RECORDED");equal(p.apply(e).outcome,"DUPLICATE");
  rejects(()=>p.apply({...e,netWon:71}));rejects(()=>p.apply({...e,testParticipantId:"test:2"}));
  equal(p.apply({...e,provider:"pincrux"}).outcome,"RECORDED");
  equal(p.snapshot().platformWon,"70");
  equal(p.apply({...e,status:"REVERSED"}).outcome,"REVERSED");
  equal(p.apply({...e,status:"REVERSED"}).outcome,"DUPLICATE");
  equal(p.apply(e).row.status,"REVERSED");equal(p.snapshot().confirmedCount,1);equal(p.snapshot().guardianWon,"35");
  equal(p.snapshot().reversedCount,1);
  rejects(()=>p.apply({...e,status:"REVERSED",netWon:71}));
  return checks;
}
console.log('Settlement preview checks passed:',runTests());
