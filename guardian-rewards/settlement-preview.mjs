import {createSettlementPreview,PROVIDERS} from '../shared/reward-settlement-preview.mjs';
import {PROVIDERS as CATALOG} from '../shared/guardian-rewards.mjs';
const $=id=>document.getElementById(id);
let preview=createSettlementPreview(),counter=1;
for(const id of PROVIDERS){const option=document.createElement('option');option.value=id;option.textContent=CATALOG.find(p=>p.id===id)?.name??id;$('provider').append(option);}
function render(){
 const s=preview.snapshot();
 const format=x=>BigInt(x).toLocaleString('ko-KR');
 const items=[['테스트 확정 건수',s.confirmedCount+'건'],['테스트 취소 건수',s.reversedCount+'건'],['정산금 합계',format(s.netWon)+'원'],['닥터펫 배분액',format(s.platformWon)+'원'],['보호자 배분액',format(s.guardianWon)+'원'],['실제 지급','OFF']];
 $('metrics').replaceChildren(...items.map(([label,value])=>{const d=document.createElement('div');d.className='metric';d.textContent=label;const strong=document.createElement('strong');strong.textContent=value;d.append(strong);return d;}));
}
function apply(status){
 if(!$('form').reportValidity())return;
 try{const r=preview.apply({mode:'TEST',provider:$('provider').value,transactionId:$('tx').value,testParticipantId:'test:demo',netWon:$('won').valueAsNumber,status});
 $('status').textContent={RECORDED:'테스트 거래 기록 완료',DUPLICATE:'이미 처리한 거래입니다. 중복 적립 없음.',REVERSED:'테스트 거래 취소 완료'}[r.outcome];}
 catch(e){$('status').textContent='처리 거부: 원거래와 광고사·거래번호·금액을 확인하세요.';}
 render();
}
$('form').addEventListener('submit',e=>{e.preventDefault();apply('CONFIRMED');});
$('reverse').addEventListener('click',()=>apply('REVERSED'));
$('next').addEventListener('click',()=>{$('tx').value='demo-'+String(++counter).padStart(3,'0');$('status').textContent='새 가상 거래번호가 생성되었습니다.';});
$('reset').addEventListener('click',()=>{preview=createSettlementPreview();counter=1;$('tx').value='demo-001';$('status').textContent='테스트 거래를 초기화했습니다.';render();});
render();
