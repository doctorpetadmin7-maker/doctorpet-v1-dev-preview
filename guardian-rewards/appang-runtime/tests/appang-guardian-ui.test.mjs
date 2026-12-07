import {test} from 'node:test';
import assert from 'node:assert/strict';
import {safeAppangTestUrl,installGuardianAppangPilot} from '../guardian-appang-ui.mjs';
import {captureAppangPilotInvite,captureTnkPilotInvite,readAppangPilotInvite,readTnkPilotInvite,tnkPilotRequestOptions} from '../tnk-pilot-session.mjs';
import {tnkPilotRooms} from '../tnk-pilot-entry.mjs';
import {buildAppangTestUrl} from '../appang-web.mjs';

const origin='https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site';
const offer=buildAppangTestUrl({appKey:'k'.repeat(32),participantId:'ap_'+'f'.repeat(32)});
const appang='a'.repeat(64),tnk='b'.repeat(64),tick=()=>new Promise(resolve=>setImmediate(resolve));
function browser() {
  const storage=new Map(), win={location:{origin,pathname:'/care/appang-test/',hash:'#invite='+appang,search:''},
    history:{replaceState(a,b,p){win.location.pathname=p;win.location.hash='';}},
    sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}};
  return win;
}

test('provider fragments remain in provider-specific tab storage and are absent from the other provider’s requests',()=>{
  const win=browser();
  assert.equal(captureTnkPilotInvite(win),'');assert.equal(captureAppangPilotInvite(win),appang);assert.equal(win.location.hash,'');
  assert.equal(readTnkPilotInvite(win),'');assert.equal(readAppangPilotInvite(win),appang);
  const get={method:'GET'};assert.equal(tnkPilotRequestOptions(win,'/api/rewards/status',get),get);
  win.location.pathname='/care/tnk-test/';win.location.hash='#invite='+tnk;
  assert.equal(captureAppangPilotInvite(win),'');assert.equal(captureTnkPilotInvite(win),tnk);
  assert.equal(tnkPilotRequestOptions(win,'/api/rewards/status',get).headers['X-DrPet-TNK-Pilot'],tnk);
  assert.equal(readAppangPilotInvite(win),appang);
  win.location.pathname='/care/appang-test/';win.location.hash='#bad';captureAppangPilotInvite(win);
  assert.equal(readAppangPilotInvite(win),'');assert.equal(readTnkPilotInvite(win),tnk);
});

test('Appang health-room recovery preserves the Appang action and sends no invite to intake',async()=>{
  const win=browser(),room='pair-'+'3'.repeat(32),token='4'.repeat(64);
  win.localStorage={getItem:()=>token};
  win.fetch=async(p,opts)=>{assert.deepEqual(opts.headers,{authorization:'Bearer '+token});return Response.json({stage:'ready',room:{id:room}});};
  const [result]=await tnkPilotRooms(win,'386000001020110005',()=>[]);
  assert.equal(new URL(result.path,origin).searchParams.get('action'),'appang-pilot');
});

test('appang UI accepts only NAS WEB test URLs and rejects extra parameters and live launch',()=>{
  assert.equal(safeAppangTestUrl(offer),offer);
  for(const bad of [offer.replace('https:','http:'),offer.replace('ow.appang.kr','ow.appang.kr.evil.invalid'),
    offer.replace('/oww','/other'),offer.replace('&tm=1',''),offer+'&tm=0',offer+'#fragment',offer.replace('ud=ap_','ud=other_')])
    assert.equal(safeAppangTestUrl(bad),null);
});

function documentFor(win) {
  const nodes=[];
  function element(tag) {
    const listeners=new Map(),node={tag,dataset:{},children:[],append(n){this.children.push(n);},setAttribute(){},
      removeAttribute(name){delete this[name];},addEventListener(k,fn){listeners.set(k,fn);},
      showModal(){this.open=true;},close(){this.open=false;listeners.get('close')?.();}};
    nodes.push(node);return node;
  }
  const nav=element('nav');
  return {nodes,doc:{defaultView:win,head:element('head'),body:element('body'),querySelector:()=>nav,createElement:element}};
}
test('explicit Appang opt-in sends independent header only, prevents double launch and clears stale URL on auth loss',async()=>{
  const win=browser();captureAppangPilotInvite(win);win.location.search='?action=appang-pilot';
  const {doc,nodes}=documentFor(win);const calls=[];let deny=false,finish;
  const requestFor=async(path,opts)=>{
    calls.push({path,opts});
    if(deny)return Response.json({error:'CARE_DENIED'},{status:403});
    if(path.endsWith('/launch'))await new Promise(done=>{finish=done;});
    return Response.json(path.endsWith('/launch')?{provider:'appang',mode:'TEST_ONLY',status:'TEST_LAUNCH',url:offer}:
      {provider:'appang',mode:'TEST_ONLY',status:'TEST_READY',available:true,lastTestReceipt:{points:'39'}});
  };
  const api=installGuardianAppangPilot({doc,requestFor,readInvite:readAppangPilotInvite});await tick();
  const button=nodes.find(n=>n.textContent==='테스트 광고 연결하기'), check=nodes.find(n=>n.tag==='input'),anchor=nodes.find(n=>n.tag==='a');
  assert.ok(nodes.some(n=>n.textContent==='최근 앱팡 테스트 적립 39 P'));assert.equal(button.disabled,true);
  assert.equal(calls.length,1);assert.equal(calls[0].path,'/api/rewards/appang/status');
  assert.deepEqual(calls[0].opts.headers,{'X-DrPet-Appang-Pilot':appang});
  button.onclick();assert.equal(calls.length,1);check.checked=true;check.onchange();button.onclick();button.onclick();
  assert.equal(calls.length,2);assert.deepEqual(JSON.parse(calls[1].opts.body),{provider:'appang',consent:true});
  assert.equal(calls[1].opts.headers['X-DrPet-Appang-Pilot'],appang);
  finish();await tick();assert.equal(anchor.href,offer);assert.equal(anchor.rel,'noopener noreferrer');
  deny=true;nodes.find(n=>n.textContent==='테스트 적립 확인').onclick();await tick();
  assert.equal(anchor.href,undefined);assert.equal(check.checked,false);assert.equal(button.disabled,true);
  api.reset();assert.equal(nodes.find(n=>n.tag==='dialog').open,false);
});
