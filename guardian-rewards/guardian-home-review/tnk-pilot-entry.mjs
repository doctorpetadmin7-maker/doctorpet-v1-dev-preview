const tnkPilotClinics = new Map([
  ['310000001019980001','25시동물병원'],
  ['386000001020110005','이지동물의료센터'],
]);

function guardianPilotAction(win){return win.location?.pathname==='/care/appang-test/'?'appang-pilot':'tnk-pilot';}

export async function tnkPilotRooms(win, clinic, qrCandidates) {
  if (!tnkPilotClinics.has(clinic)) return [];
  const candidates = new Map();
  try {
    const primary = win.localStorage.getItem('dp-care:guest:v1:'+clinic);
    if (/^[a-f0-9]{64}$/.test(primary || '')) candidates.set(primary, null);
  } catch {}
  for (const candidate of qrCandidates(clinic,{win})) {
    if (/^[a-f0-9]{64}$/.test(candidate.token) && /^pair-[a-f0-9]{32}$/.test(candidate.room)) candidates.set(candidate.token,candidate.room);
  }
  const rooms = new Map();
  for (const [token, savedRoom] of candidates) {
    const response = await win.fetch('/api/guardian/intake?'+new URLSearchParams({clinic}), {
      method:'GET',headers:{authorization:'Bearer '+token},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
    });
    if (response.status === 401 || response.status === 403) continue;
    if (!response.ok) throw new Error('INTAKE_UNAVAILABLE');
    const data = await response.json(), room = data.room?.id;
    if (data.stage !== 'ready' || !/^pair-[a-f0-9]{32}$/.test(room || '') || (savedRoom && savedRoom !== room)) continue;
    const query = new URLSearchParams({clinic, room, action:guardianPilotAction(win)});
    rooms.set(room,{label:String(data.room.pet || '기존 보호자')+'의 건강관리실',path:'/care/welcome/chat/?'+query+'#'+token});
  }
  return [...rooms.values()];
}

export function mountTnkPilotEntry(win, capture, savedSessions, QRCode) {
  const doc = win.document, get = id => doc.getElementById(id);
  const invite = capture(win), status = get('pilot-status');
  if (!invite) {
    status.textContent = '이미 참여한 보호자는 평소 사용하던 브라우저에서 병원을 선택해 주세요.';
  }
  const panel = get('pilot-panel'), clinics = get('pilot-clinics'), list = get('pilot-rooms'), recover = get('pilot-recover');
  if (invite) status.textContent = '참여할 병원을 선택해 주세요.';
  panel.hidden = false;
  for (const [clinic,name] of tnkPilotClinics) {
    const button = doc.createElement('button'); button.type = 'button'; button.textContent = name;
    button.onclick = async () => {
      for (const child of clinics.children) child.disabled = true;
      const home=doc.getElementById('reward-home');home.hidden=true;home.replaceChildren();
      status.textContent = '이 기기의 기존 보호자 방을 확인하고 있어요.'; recover.hidden = true; list.replaceChildren();
      try {
        const rooms = await tnkPilotRooms(win, clinic, savedSessions);
        if (rooms.length === 1) { renderRewardHome(win,rooms[0]); status.textContent='기존 보호자 연결 완료'; return; }
        if (rooms.length > 1) {
          status.textContent = '테스트에 참여할 아이의 건강관리실을 선택해 주세요.';
          for (const room of rooms) {
            const choice = doc.createElement('button'); choice.type = 'button'; choice.textContent = room.label;
            choice.onclick = () => {renderRewardHome(win,room);status.textContent='기존 보호자 연결 완료';}; list.append(choice);
          }
        } else {
          status.textContent = '이 브라우저에서 연결된 방을 찾을 수 없어요. 기존 방을 사용하던 브라우저에서 초대를 열거나 기기 연결을 이용해 주세요.';
          recover.href = '/care/welcome/?'+new URLSearchParams({clinic,...(guardianPilotAction(win)==='tnk-pilot'?{rewards:'tnk'}:{})}); recover.hidden = false;
        }
      } catch { status.textContent = '건강관리실을 확인하지 못했어요. 병원을 다시 눌러 주세요.'; }
      finally { for (const child of clinics.children) child.disabled = false; }
    };
    clinics.append(button);
  }
  if (!invite || !rewardHomeDesktop(win)) return;
  const qrPanel = get('pilot-qr'), canvas = get('pilot-canvas');
  try {
    const qr = new QRCode(10,0);
    qr.addData(win.location.origin+win.location.pathname+'#invite='+invite); qr.make();
    const count = qr.getModuleCount(), scale = 4;
    canvas.width = canvas.height = (count+8)*scale;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.fillStyle = '#111';
    for (let y=0;y<count;y++) for (let x=0;x<count;x++) if (qr.isDark(y,x)) ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
    qrPanel.hidden = false;
  } catch { /* The original invitation still works directly on the phone. */ }
}

export function rewardHomeScope(path, origin) {
  const expected='https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site';
  if(origin!==expected || typeof path!=='string')throw Error('ORIGIN');
  const u=new URL(path,expected),q=u.searchParams,clinic=q.get('clinic'),room=q.get('room'),token=u.hash.slice(1);
  if(u.origin!==expected||u.pathname!=='/care/welcome/chat/'||u.username||u.password||[...q.keys()].sort().join(',')!=='action,clinic,room'||!['310000001019980001','386000001020110005'].includes(clinic)||!/^pair-[a-f0-9]{32}$/.test(room||'')||!/^[a-f0-9]{64}$/.test(token)||!['tnk-pilot','appang-pilot'].includes(q.get('action')))throw Error('SCOPE');
  return {clinic,room,token,chatPath:path};
}
export function rewardHomeRequest(scope,provider,operation,invite,consent=false) {
  if(!['tnk','appang'].includes(provider)||!['status','launch'].includes(operation)||!scope||!['310000001019980001','386000001020110005'].includes(scope.clinic)||!/^pair-[a-f0-9]{32}$/.test(scope.room||'')||!/^[a-f0-9]{64}$/.test(scope.token||'')||!(/^[a-f0-9]{64}$/.test(invite||'')||provider==='tnk'&&invite==='enrolled'))throw Error('REQUEST');
  if(operation==='launch'&&consent!==true)throw Error('CONSENT');
  const path='/api/direct-care/chat/rewards/'+(provider==='appang'?'appang/':'')+operation+'?'+new URLSearchParams({clinic:scope.clinic,room:scope.room,side:'guardian'});
  const options={method:operation==='status'?'GET':'POST',headers:{authorization:'Bearer '+scope.token,[provider==='tnk'?'X-DrPet-TNK-Pilot':'X-DrPet-Appang-Pilot']:invite},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'};
  if(operation==='launch'){options.headers['content-type']='application/json';options.body=JSON.stringify(provider==='tnk'?{consent:true}:{provider:'appang',consent:true});}
  return {path,options};
}
export function rewardHomeDestination(provider,value) {
  if(typeof value!=='string'||value.length>800)return null;
  try {
    const u=new URL(value),q=u.searchParams;
    if(u.username||u.password||u.hash)return null;
    if(provider==='tnk'){
      const app=q.get('app_id')||'';
      if(u.origin!=='https://api3.tnkfactory.com'||u.pathname!=='/tnk/offerwall.web.main'||[...q.keys()].sort().join(',')!=='app_id,md_user_nm'||!(/^[A-Za-z0-9_-]{1,32}$/.test(app)||/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(app))||!/^dp_[A-Za-z0-9_-]{32}$/.test(q.get('md_user_nm')||''))return null;
    }else if(provider==='appang'){
      const key=q.get('ak'),id=q.get('uid')||'';
      if(u.origin!=='https://ow.appang.kr'||u.pathname!=='/oww'||[...q.keys()].sort().join(',')!=='ak,tm,ud,uid'||!/^ap_[0-9a-f]{32}$/.test(id)||q.get('ud')!==id||q.get('tm')!=='1'||!key||[...key].length!==32||/[\p{C}\s]/u.test(key))return null;
    }else return null;
    return u.href;
  }catch{return null;}
}
export function rewardHomeStatus(provider,data) {
  if(data?.provider!==provider)throw Error('STATUS');
  if(provider==='tnk'){
    if(typeof data.available!=='boolean'||data.status!==(data.available?'READY':'WAITING_FOR_CONFIGURATION')||typeof data.testBalancePoints!=='string'||!/^(0|[1-9]\d{0,39})$/.test(data.testBalancePoints))throw Error('STATUS');
    const ready=!data.available&&data.pilotAvailable===true;
    return {ready,points:data.testBalancePoints,note:ready?'공식 시험 광고에 참여할 수 있어요.':'기존 시험 방과 초대 기간을 확인해 주세요.'};
  }
  if(provider==='appang'&&data.mode==='TEST_ONLY'){
    if(data.status==='TEST_READY'&&data.available===true){
      const p=data.lastTestReceipt?.points??null;
      if(p!==null&&(typeof p!=='string'||!/^(0|[1-9]\d{0,39})(?:\.\d{1,12})?$/.test(p)))throw Error('POINTS');
      return {ready:true,points:p,note:'앱팡 시험 광고에 참여할 수 있어요.'};
    }
    if(data.available===false&&['WAITING_FOR_CONFIGURATION','PILOT_ROOM_REQUIRED'].includes(data.status))return {ready:false,points:null,note:data.status==='PILOT_ROOM_REQUIRED'?'기존 TNK 시험 방을 선택해 주세요.':'앱팡 매체 설정 준비 중'};
  }
  throw Error('STATUS');
}
// This page is a private test home, never a public offerwall launch.
export function rewardHomeDesktop(win) {
  if (win.navigator?.userAgentData?.mobile || /Android|iPhone|iPad|iPod/i.test(win.navigator?.userAgent || '') ||
      (win.navigator?.platform === 'MacIntel' && win.navigator?.maxTouchPoints > 1)) return false;
  return win.matchMedia?.('(hover: hover) and (pointer: fine)').matches === true;
}

export function renderRewardHome(win,room,{welcome=false,statusResult=null,tnkCredential=''}={}){
  const doc=win.document,scope=rewardHomeScope(room.path,win.location.origin),root=doc.getElementById('reward-home');
  root.replaceChildren();root.hidden=false;
  const add=(tag,parent,copy)=>{const n=doc.createElement(tag);if(copy)n.textContent=copy;parent.append(n);return n;};
  add('h2',root,'나의 포인트 적립');
  add('p',root,'비공개 광고 적립 시험');

  const desktop=()=>rewardHomeDesktop(win);
  for(const provider of (welcome?['tnk']:['tnk','appang'])){
    const name=provider==='tnk'?'TNK':'앱팡',card=add('article',root);
    add('h3',card,name);add('small',card,provider==='tnk'?'누적 시험 포인트':'최근 시험 적립');
    const points=add('strong',card,'미확인'),note=add('p',card);note.setAttribute('role','status');
    const label=add('label',card),check=add('input',label);check.type='checkbox';
    add('span',label,name+'에 적립 확인용 임의 식별자를 전달하는 데 동의합니다. 이름·연락처·건강정보는 전달하지 않습니다.');
    const launch=add('button',card,'TNK 시험 광고 열기');launch.type='button';launch.textContent=name+' 시험 광고 열기';launch.className='primary';
    const link=add('a',card,'공식 테스트 광고 목록 열기');link.className='action primary';link.target='_self';link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';
    const refresh=add('button',card,'적립 내용 새로 확인');refresh.type='button';
    let ready=false,busy=false;
    const clearLink=()=>{link.hidden=true;link.removeAttribute('href');};
    const draw=()=>{label.hidden=!ready||desktop();check.disabled=busy;launch.disabled=busy||!ready||!check.checked||desktop()||!link.hidden;refresh.disabled=busy;};
    async function run(op){
      if(busy||(op==='launch'&&(!ready||!check.checked||desktop())))return;
      clearLink();
      let invite='';try{invite=win.sessionStorage.getItem('dp-care:'+provider+'-pilot:v1')||'';}catch{}
      if(provider==='tnk')invite=tnkCredential || (/^[a-f0-9]{64}$/.test(invite)?invite:'enrolled');
      if(invite!=='enrolled'&&!/^[a-f0-9]{64}$/.test(invite)){ready=false;points.textContent='미확인';note.textContent=provider==='appang'?'앱팡 매체 설정 및 별도 시험 초대 필요':'TNK 시험 초대 필요';draw();return;}
      busy=true;draw();note.textContent='서버에서 확인 중입니다.';
      try{
        const req=rewardHomeRequest(scope,provider,op,invite,check.checked);
        const response=op==='status'&&provider==='tnk'&&statusResult?statusResult:await win.fetch(req.path,req.options);
        if(provider==='tnk') statusResult=null;
        let data=await response.json();
        if(op==='status'&&provider==='tnk'&&response.ok&&data.pilotAvailable===false&&invite!=='enrolled'){
          const fallback=rewardHomeRequest(scope,provider,'status','enrolled');
          const resumed=await win.fetch(fallback.path,fallback.options);
          if(resumed.ok){
            const next=await resumed.json();
            if(rewardHomeStatus(provider,next).ready){data=next;tnkCredential='enrolled';}
          }
        }
        if(!card.isConnected)return;
        if(!response.ok)throw Error('SERVER');
        if(op==='status'){
          const result=rewardHomeStatus(provider,data);ready=result.ready;
          points.textContent=result.points===null?'미확인':result.points+' P';check.checked=false;
          note.textContent=desktop()?'휴대전화에서 이 보호자 링크를 열어 참여해 주세요.':result.ready&&provider==='tnk'?'동의 후 시험 광고를 열고 ‘Tnk Reward Test (Web)’에 참여해 주세요.':result.note;
        }else{
          if(data.provider!==provider||(provider==='tnk'?data.mode!=='TEST_PILOT':data.mode!=='TEST_ONLY'||data.status!=='TEST_LAUNCH'))throw Error('MODE');
          const href=rewardHomeDestination(provider,data.url);if(!href)throw Error('DESTINATION');
          link.href=href;link.hidden=false;note.textContent='광고 완료 후 뒤로 가기를 눌러 적립 내용을 확인해 주세요.';
          win.location.assign(href);
        }
      }catch{ready=false;points.textContent='미확인';check.checked=false;clearLink();note.textContent='시험 권한 또는 연결을 확인하지 못했어요. 기존 방과 초대를 확인해 주세요.';}
      finally{busy=false;draw();}
    }
    check.onchange=()=>{clearLink();draw();};launch.onclick=()=>void run('launch');refresh.onclick=()=>void run('status');
    const onReturn=event=>{
      if(!card.isConnected){win.removeEventListener?.('pageshow',onReturn);return;}
      if(event.persisted)void run('status');
    };
    win.addEventListener?.('pageshow',onReturn);
    clearLink();draw();void run('status');
  }
  if(welcome)return;
  add('h2',root,'24시 보호자 건강관리실');
  const chat=add('a',root,'대화하기');chat.href=scope.chatPath;chat.className='action';chat.referrerPolicy='no-referrer';
  add('small',root,'대화방은 필요할 때만 들어가세요.');
}

export async function mountGuardianRewardWelcome(win,capture,savedSessions) {
  const clinic = new URLSearchParams(win.location.search).get('clinic');
  if (!tnkPilotClinics.has(clinic) || win.location.origin !== 'https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site') return;
  const root = win.document.getElementById('reward-home');
  if (!root) return;
  const invite = capture(win);
  const requested = Boolean(invite) || new URLSearchParams(win.location.search).get('rewards') === 'tnk';
  const message = text => { root.hidden = false; root.textContent = text; };
  if (requested) message('TNK 시험에 참여할 보호자 정보를 확인하고 있어요.');
  try {
    const rooms = await tnkPilotRooms(win,clinic,savedSessions);
    const available = [];
    for (const room of rooms) {
      const scope = rewardHomeScope(room.path,win.location.origin);
      for (const credential of (invite ? ['enrolled',invite] : ['enrolled'])) {
        const req = rewardHomeRequest(scope,'tnk','status',credential);
        const response = await win.fetch(req.path,req.options);
        if (!response.ok) continue;
        const state = rewardHomeStatus('tnk',await response.clone().json());
        if (state.ready) {available.push({room,response,credential});break;}
      }
    }
    if (available.length === 1) {
      const {room,response,credential} = available[0];
      renderRewardHome(win,room,{welcome:true,statusResult:response,tnkCredential:credential});
    } else if (available.length > 1) {
      message('시험에 참여할 보호자를 선택해 주세요.');
      for (const {room,response,credential} of available) {
        const button=win.document.createElement('button');
        button.type='button';button.textContent=room.label;
        button.onclick=()=>renderRewardHome(win,room,{welcome:true,statusResult:response,tnkCredential:credential});
        root.append(button);
      }
    } else if (requested) {
      message(rooms.length ? '이 방에서 TNK 시험을 열 수 없어요. 초대 기간과 처음 동의한 보호자 방을 확인해 주세요.' : '이 기기에 연결된 보호자가 없어요. 기존 보호자 링크를 쓰던 브라우저에서 열거나 아래에서 내 대화를 연결해 주세요.');
    }
  } catch {
    if (requested) message('TNK 시험 정보를 불러오지 못했어요. 잠시 후 새로고침해 주세요.');
  }
}
