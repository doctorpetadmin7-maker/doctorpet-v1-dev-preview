import {DEFAULTS,LIMITS,estimate} from '../shared/reward-policy.mjs';
import {PROVIDERS,providerStatus} from '../shared/guardian-rewards.mjs';
const fields={hospitals:'가입 병원 수 (곳)',guardians:'병원당 가입 보호자 (명)',participation:'일일 참여율 (%)',views:'참여자당 일일 광고 완료 (건)',settlement:'건당 닥터펫 정산금 (원)',platformShare:'닥터펫 배분율 (%)',days:'월간 운영일'};
const $=id=>document.getElementById(id);
const n=x=>new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2}).format(x);
for(const [key,label] of Object.entries(fields)){
 const el=document.createElement('label');el.textContent=label;
 const input=document.createElement('input');input.id=key;input.type='number';input.required=true;input.min=LIMITS[key][0];input.max=LIMITS[key][1];input.step=1;input.value=DEFAULTS[key];el.append(input);$('fields').append(el);
}
for(const p of PROVIDERS){
 const el=document.createElement('div');el.className='provider';el.textContent=p.name;
 const small=document.createElement('small');small.textContent=providerStatus(p.id)==='UNCONNECTED'?'미연동':'상태 확인 필요';el.append(small);$('providers').append(el);
}
function update(){
 const input=Object.fromEntries(Object.keys(fields).map(k=>[k,$(k).valueAsNumber]));
 try{
 const r=estimate(input);$('error').textContent='';$('results').hidden=false;
 const metrics=[['가입 보호자',n(r.registered)+'명'],['일일 예상 참여',n(r.dailyParticipants)+'명'],['월간 예상 광고 완료',n(r.monthlyCompletions)+'건'],['월 총 정산금',n(r.gross)+'원'],['닥터펫 월 몫',n(r.platform)+'원'],['보호자 배분액',n(r.guardian)+'원'],['병원당 월 몫',n(r.perHospital)+'원'],['닥터펫 연간 몫',n(r.annual)+'원']];
 $('metrics').replaceChildren(...metrics.map(([k,v])=>{const d=document.createElement('div');d.className='metric';d.textContent=k;const strong=document.createElement('strong');strong.textContent=v;d.append(strong);return d;}));
 $('scenarios').replaceChildren(...[1,100,500,1000,2000,5000].map(hospitals=>{const s=estimate({...input,hospitals});const tr=document.createElement('tr');for(const value of [n(hospitals)+'곳',n(s.registered)+'명',n(s.platform)+'원']){const td=document.createElement('td');td.textContent=value;tr.append(td);}return tr;}));
 }catch(e){$('error').textContent='입력값을 허용 범위의 정수로 입력하세요.';$('results').hidden=true;$('scenarios').replaceChildren();}
}
$('inputs').addEventListener('submit',e=>e.preventDefault());
$('inputs').addEventListener('input',update);
$('reset').addEventListener('click',()=>{for(const [k,v] of Object.entries(DEFAULTS))$(k).value=v;update();});
update();
