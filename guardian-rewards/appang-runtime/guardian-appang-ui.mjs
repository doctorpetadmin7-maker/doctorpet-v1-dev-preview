const appangGuardianInstallations = new WeakMap();
const appangGuardianTestOrigin = 'https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site';

export function safeAppangTestUrl(value) {
  if (typeof value !== 'string' || value.length > 800) return null;
  try {
    const url = new URL(value), q = url.searchParams;
    const key = q.get('ak'), id = q.get('uid') || '';
    if (url.origin !== 'https://ow.appang.kr' || url.pathname !== '/oww' || url.username || url.password || url.hash ||
        [...q.keys()].sort().join(',') !== 'ak,tm,ud,uid' || !/^ap_[0-9a-f]{32}$/.test(id) ||
        q.get('ud') !== id || q.get('tm') !== '1' || !key || [...key].length !== 32 || /[\p{C}\s]/u.test(key)) return null;
    return url.href;
  } catch { return null; }
}

export function installGuardianAppangPilot({doc,requestFor,readInvite}) {
  const win=doc.defaultView;
  const present=()=>win?.location.origin === appangGuardianTestOrigin && typeof readInvite === 'function' && readInvite(win);
  const previous=appangGuardianInstallations.get(doc);
  if (previous) { previous.update(requestFor); return previous; }
  if (!present()) return null;
  const nav=doc.querySelector('#hello .guardian-services');
  if (!nav) return null;
  function make(tag,parent,text) {
    const node=doc.createElement(tag); if(text)node.textContent=text; parent.append(node); return node;
  }
  const entry=make('button',nav,'앱팡 테스트'); entry.type='button'; entry.setAttribute('aria-haspopup','dialog'); entry.dataset.careAction='appang-rewards';
  const dialog=make('dialog',doc.body); dialog.id='dp-appang-test'; dialog.setAttribute('aria-labelledby','dp-appang-test-title');
  const style=make('style',doc.head || doc.body);
  style.textContent=`
#hello .guardian-services [data-care-action="appang-rewards"]{grid-column:1/-1;min-height:44px;background:#f3f0f8;color:#4d386d;border:1px solid #cabdd9;border-radius:9px;font:700 16px/1.4 system-ui}
#dp-appang-test{box-sizing:border-box;width:min(440px,calc(100vw - 24px));max-height:calc(100dvh - 30px);padding:22px;border:1px solid #c8bbd7;border-radius:18px;color:#382d45;background:#fff;font:16px/1.6 system-ui}
#dp-appang-test::backdrop{background:#18252466} #dp-appang-test h2{font-size:23px;margin:0 0 14px}
#dp-appang-test [hidden],#hello .guardian-services [data-care-action="appang-rewards"][hidden]{display:none!important}
#dp-appang-test label{display:flex;align-items:flex-start;gap:8px;margin:12px 0} #dp-appang-test input{width:22px;height:22px;flex:none}
#dp-appang-test button,#dp-appang-test a{box-sizing:border-box;display:block;width:100%;min-height:44px;margin-top:8px;padding:8px 12px;text-align:center;border:1px solid #b7a8c7;border-radius:9px;font:600 16px/1.6 system-ui;background:#fff;color:#503964;text-decoration:none;cursor:pointer}
#dp-appang-test a{background:#503964;color:white}#dp-appang-test button:disabled{opacity:.55;cursor:default}
`;
  make('h2',dialog,'앱팡 테스트 광고').id='dp-appang-test-title';
  const note=make('p',dialog); note.setAttribute('role','status');
  const receipt=make('p',dialog);
  const label=make('label',dialog), consent=make('input',label);consent.type='checkbox';
  make('span',label,'앱팡 테스트에 참여하고, 적립 확인용 앱팡 전용 임의 식별자를 전달하는 데 동의합니다. 이름·연락처·건강정보는 전달하지 않습니다.');
  const launch=make('button',dialog,'테스트 광고 연결하기');launch.type='button';
  const destination=make('a',dialog,'앱팡 테스트 광고 열기');destination.target='_blank';destination.rel='noopener noreferrer';destination.referrerPolicy='no-referrer';
  const refresh=make('button',dialog,'테스트 적립 확인');refresh.type='button';
  const closeButton=make('button',dialog,'닫기');closeButton.type='button';
  let call=requestFor, generation=0, pending=null, eligible=false;
  function clearLink(){destination.hidden=true;destination.removeAttribute('href');}
  function clearState(){
    generation++;pending?.abort();pending=null;eligible=false;clearLink();consent.checked=false;consent.disabled=true;
    label.hidden=true;launch.hidden=true;launch.disabled=true;receipt.hidden=true;receipt.textContent='';refresh.disabled=false;
  }
  const unavailable='이 방에서 앱팡 테스트를 열 수 없어요. 초대 기간과 참여할 방을 확인해 주세요.';
  async function run(operation){
    if (pending || (operation==='launch' && (!eligible || !consent.checked))) return;
    const invite=present(); if(!invite){clearState();note.textContent=unavailable;return;}
    const rev=++generation,abort=new AbortController();pending=abort;
    clearLink();refresh.disabled=launch.disabled=consent.disabled=true;
    note.textContent=operation==='launch'?'앱팡 테스트 목록을 연결하고 있어요.':'이 방의 앱팡 테스트 상태를 확인하고 있어요.';
    try {
      const options={method:operation==='status'?'GET':'POST',signal:abort.signal,headers:{'X-DrPet-Appang-Pilot':invite}};
      if(operation==='launch'){options.headers['content-type']='application/json';options.body=JSON.stringify({provider:'appang',consent:true});}
      const response=await call('/api/rewards/appang/'+operation,options);
      const data=await response.json();if(rev!==generation)return;
      if(data.provider!=='appang'||data.mode!=='TEST_ONLY')throw Error('UNAVAILABLE');
      if(operation==='status'&&response.ok&&data.available===true&&data.status==='TEST_READY'){
        eligible=true;note.textContent='테스트 광고에 참여한 뒤 이 방으로 돌아와 적립을 확인해 주세요. 참여는 선택입니다.';
        const points=data.lastTestReceipt?.points;
        if(typeof points==='string'&&/^(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(points)){receipt.textContent='최근 앱팡 테스트 적립 '+points+' P';receipt.hidden=false;}
      }else if(operation==='launch'&&response.ok&&data.status==='TEST_LAUNCH'){
        const href=safeAppangTestUrl(data.url);if(!href)throw Error('UNAVAILABLE');
        destination.href=href;destination.hidden=false;note.textContent='아래에서 앱팡 테스트 광고를 열 수 있어요.';
      }else{
        eligible=false;receipt.hidden=true;consent.checked=false;
        note.textContent=data.status==='WAITING_FOR_CONFIGURATION'?'앱팡 매체 설정을 준비하고 있어요.':data.status==='PILOT_ROOM_REQUIRED'?'기존에 테스트 참여가 확인된 보호자 방에서 열어 주세요.':unavailable;
      }
    }catch{if(rev===generation){clearState();note.textContent='테스트 정보를 불러오지 못했어요. 다시 확인해 주세요.';}}
    finally{if(rev===generation){pending=null;refresh.disabled=false;label.hidden=launch.hidden=!eligible;consent.disabled=!eligible;launch.disabled=!eligible||!consent.checked||!destination.hidden;}}
  }
  function open(){clearState();if(!dialog.open)dialog.showModal();void run('status');}
  function close(){clearState();if(dialog.open)dialog.close();}
  entry.onclick=open;closeButton.onclick=close;dialog.addEventListener('close',clearState);
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  refresh.onclick=()=>{clearState();void run('status');};
  consent.onchange=()=>{clearLink();launch.disabled=!eligible||!consent.checked;};
  launch.onclick=()=>void run('launch');
  const api={update(next){call=next;entry.hidden=!present();if(entry.hidden)close();},reset(){entry.hidden=true;close();}};
  appangGuardianInstallations.set(doc,api);clearState();
  if(new URLSearchParams(win.location.search).get('action')==='appang-pilot')open();
  return api;
}
