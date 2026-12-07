import { buildTnkWebUrlPreview, createTnkSandbox } from "../shared/tnk-web-offerwall-preview.mjs";
const refs=Object.fromEntries(["open","complete","reverse","reset","status","balance"].map(k=>[k,document.getElementById(k)]));
const userId="dev_tnk_user_abcdefghijkl",seqId="dev_tnk_seq_1";
const callback={seq_id:seqId,md_user_nm:userId,pay_amt:"20"};
let sandbox;
function show(message) {
  refs.status.textContent=message;
  refs.balance.textContent=sandbox.snapshot().guardianWon+" P";
}
function reset(){
  sandbox=createTnkSandbox([{seqId,userId,netWon:20}]);
  refs.open.disabled=false; refs.complete.disabled=true; refs.reverse.disabled=true;
  show("시험 오픈월을 열어 주세요.");
}
refs.open.addEventListener("click",()=>{
  if(refs.open.disabled)return;
  // Validate only the synthetic URL; do not navigate or send network traffic.
  buildTnkWebUrlPreview({mode:"TEST",appId:"dev_tnk_app_example",userId});
  refs.open.disabled=true; refs.complete.disabled=false;
  show("모의 광고를 완료할 수 있습니다.");
});
refs.complete.addEventListener("click",()=>{
  if(refs.complete.disabled)return;
  const result=sandbox.complete("TEST",callback);
  refs.reverse.disabled=false;
  show(result.outcome==="DUPLICATE"?"이미 처리한 거래입니다. 중복 적립 없음.":"모의 포인트 10 P 적립 완료.");
});
refs.reverse.addEventListener("click",()=>{
  if(refs.reverse.disabled)return;
  sandbox.reverseFixture("TEST",callback);
  refs.complete.disabled=true; refs.reverse.disabled=true;
  show("모의 적립을 취소했습니다.");
});
refs.reset.addEventListener("click",reset);
reset();
