import {readTnkPilotInvite, tnkPilotRequestOptions} from './tnk-pilot-session.mjs';
const tnkGuardianInstallations = new WeakMap();
const tnkPilotInstructions = 'TNK에서 ‘Tnk Reward Test (Web)’를 선택해 참여한 뒤 이 방으로 돌아와 ‘적립 내용 새로 확인’을 눌러 주세요.';
const tnkWaitingMessage = 'TNK 광고 연결을 준비하고 있어요. 준비되면 여기에서 참여할 수 있어요.';

export function formatTnkPoints(value) {
  if (typeof value !== 'string' || !/^(?:0|[1-9][0-9]{0,39})$/.test(value)) throw new Error('INVALID_POINTS');
  return value.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function safeTnkOfferwallUrl(value) {
  if (typeof value !== 'string' || value.length > 512) return null;
  try {
    const url = new URL(value);
    const names = [...url.searchParams.keys()].sort();
    const appId = url.searchParams.get('app_id') || '';
    const validId = /^[A-Za-z0-9_-]{1,32}$/.test(appId) ||
      /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(appId);
    if (url.origin !== 'https://api3.tnkfactory.com' || url.pathname !== '/tnk/offerwall.web.main' ||
        url.username || url.password || url.hash || names.join(',') !== 'app_id,md_user_nm' ||
        !validId ||
        !/^dp_[A-Za-z0-9_-]{32}$/.test(url.searchParams.get('md_user_nm') || '')) return null;
    return url.href;
  } catch { return null; }
}

// The caller supplies the existing guardian session request function. No session
// token, clinic lookup, or browser persistence is introduced by this UI.
export function createGuardianTnkController({requestFor, hasPilotInvite = () => false, onChange = () => {}}) {
  let generation = 0, pending = null;
  let state = Object.freeze({phase:'idle', pilot:false, testBalancePoints:null, balancePoints:null, consent:false, url:null, message:''});
  const publish = change => { state = Object.freeze({...state, ...change}); onChange(state); };
  const cancel = () => { generation++; pending?.abort(); pending = null; };
  const expired = () => publish({phase:'expired', pilot:false, testBalancePoints:null, consent:false, url:null, balancePoints:null,
    message:'보호자 연결을 다시 확인해 주세요. 건강관리실을 다시 열면 이어서 이용할 수 있어요.'});
  async function responseBody(response) {
    if (response.status === 401 || response.status === 403) return {expired:true};
    if (!response.ok) throw new Error('REQUEST_FAILED');
    return {data:await response.json()};
  }
  return {
    get state() { return state; },
    async load() {
      cancel();
      const revision = generation, abort = new AbortController(); pending = abort;
      publish({phase:'loading', pilot:false, testBalancePoints:null, balancePoints:null, consent:false, url:null, message:'포인트 정보를 확인하고 있어요.'});
      try {
        const result = await responseBody(await requestFor('/api/rewards/status', {method:'GET', signal:abort.signal}));
        if (revision !== generation) return false;
        if (result.expired) { expired(); return false; }
        const data = result.data;
        if (data?.provider !== 'tnk' || typeof data.available !== 'boolean' ||
            data.status !== (data.available ? 'READY' : 'WAITING_FOR_CONFIGURATION')) throw new Error('INVALID_STATUS');
        const balancePoints = data.balanceStatus === 'UNAVAILABLE' ? null : data.balancePoints;
        if (balancePoints !== null) formatTnkPoints(balancePoints);
        const pilot = !data.available && data.pilotAvailable === true && hasPilotInvite();
        const testBalancePoints = data.testBalancePoints ?? null;
        if (testBalancePoints !== null) formatTnkPoints(testBalancePoints);
        const message = pilot ? tnkPilotInstructions : data.available ? '광고별 참여 조건과 적립 포인트를 확인한 뒤 선택해 주세요.' :
          hasPilotInvite() ? '이 방에서 사용할 수 있는 테스트 초대가 없어요. 초대 기간과 참여한 건강관리실을 확인해 주세요.' : tnkWaitingMessage;
        publish({phase:(pilot || data.available) ? 'ready' : 'waiting', pilot, balancePoints, testBalancePoints, message});
        return true;
      } catch {
        if (revision === generation) publish({phase:'error', consent:false, url:null,
          message:'포인트 정보를 불러오지 못했어요. 잠시 후 다시 확인해 주세요.'});
        return false;
      } finally { if (revision === generation) pending = null; }
    },
    setConsent(value) {
      if (!['ready','link'].includes(state.phase)) return;
      publish({phase:'ready', consent:value === true, url:null,
        message:state.pilot ? tnkPilotInstructions : '광고별 참여 조건과 적립 포인트를 확인한 뒤 선택해 주세요.'});
    },
    async launch() {
      if (state.phase !== 'ready' || state.consent !== true || pending) return false;
      const revision = generation, abort = new AbortController(); pending = abort;
      publish({phase:'opening', url:null, message:'TNK 광고 목록을 연결하고 있어요.'});
      try {
        const response = await requestFor('/api/rewards/launch', {
          method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({consent:true}), signal:abort.signal,
        });
        if (revision !== generation) return false;
        if (state.pilot && response.status === 403) {
          const error = await response.clone().json().catch(()=>null);
          if (revision !== generation) return false;
          if (error?.status === 'PILOT_INVITATION_UNAVAILABLE') {
            publish({phase:'waiting', pilot:false, consent:false, url:null, message:'테스트 초대가 만료되었거나 다른 방에서 사용 중이에요. 받은 초대 링크와 참여한 방을 확인해 주세요.'});
            return false;
          }
        }
        const result = await responseBody(response);
        if (revision !== generation) return false;
        if (result.expired) { expired(); return false; }
        const url = safeTnkOfferwallUrl(result.data?.url);
        if (!url || state.pilot !== (result.data?.mode === 'TEST_PILOT')) throw new Error('INVALID_DESTINATION');
        publish({phase:'link', url, message:state.pilot ? tnkPilotInstructions : '아래에서 TNK 광고 목록을 열 수 있어요. 참여 후 돌아와 적립 내용을 확인해 주세요.'});
        return true;
      } catch {
        if (revision === generation) publish({phase:'error', consent:false, url:null,
          message:'광고 목록을 연결하지 못했어요. 잠시 후 다시 확인해 주세요.'});
        return false;
      } finally { if (revision === generation) pending = null; }
    },
    reset() {
      cancel();
      publish({phase:'idle', pilot:false, testBalancePoints:null, balancePoints:null, consent:false, url:null, message:''});
    },
  };
}

export function installGuardianTnkRewards({doc = document, requestFor}) {
  if (typeof requestFor !== 'function') throw new Error('GUARDIAN_REQUEST_REQUIRED');
  const previous = tnkGuardianInstallations.get(doc);
  if (previous) { previous.update(requestFor); return previous.api; }
  const nav = doc.querySelector('#hello .guardian-services');
  if (!nav) return {reset(){}, dispose(){}, open(){}};
  let currentRequest = requestFor;
  const element = (tag, text, parent, cls) => {
    const node = doc.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    if (parent) parent.append(node);
    return node;
  };
  const style = element('style');
  style.textContent = `
#hello .guardian-services #dp-tnk-entry{grid-column:1/-1;min-height:44px;padding:8px 12px;font:700 16px/1.3 system-ui;background:#f0f6f3;color:#245846;border:1px solid #a0c1b9;border-radius:9px;white-space:normal}
#hello .guardian-services #dp-tnk-entry[hidden]{display:none!important}
#dp-tnk-dialog{box-sizing:border-box;width:min(440px,calc(100vw - 24px));max-height:calc(100dvh - 32px);overflow:auto;padding:22px;border:1px solid #b8cfc5;border-radius:18px;background:#fff;color:#213e33;box-shadow:0 20px 65px #173a3340;font:400 16px/1.6 system-ui}
#dp-tnk-dialog::backdrop{background:#172c3966}
#dp-tnk-dialog [hidden]{display:none!important}
#dp-tnk-dialog .tnk-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
#dp-tnk-dialog h2{margin:0;font-size:23px;line-height:1.3}
#dp-tnk-dialog p{margin:12px 0;overflow-wrap:anywhere}
#dp-tnk-dialog button,#dp-tnk-dialog .tnk-open{box-sizing:border-box;min-height:44px;padding:9px 13px;border:1px solid #b8cfc5;border-radius:10px;background:#fff;color:#245846;font:700 16px/1.4 system-ui;cursor:pointer;text-decoration:none;text-align:center}
#dp-tnk-dialog button:disabled{cursor:default;color:#6b7c76;background:#eff3f1}
#dp-tnk-dialog .tnk-primary,#dp-tnk-dialog .tnk-open{background:#245846;border-color:#245846;color:#fff}
#dp-tnk-dialog .tnk-balance{padding:14px;border-radius:12px;background:#edf6f1}
#dp-tnk-dialog .tnk-balance strong{display:block;font-size:26px;line-height:1.4;overflow-wrap:anywhere}
#dp-tnk-dialog .tnk-consent{display:flex;align-items:flex-start;gap:10px;margin:16px 0}
#dp-tnk-dialog input{width:22px;height:22px;flex:none;margin-top:3px;accent-color:#245846}
#dp-tnk-dialog .tnk-actions{display:grid;gap:9px;margin-top:16px}
#dp-tnk-dialog .tnk-note{font-size:14px;color:#4c655b}
#dp-tnk-dialog :is(button,a,input):focus-visible,#dp-tnk-entry:focus-visible{outline:3px solid #7b52aa;outline-offset:3px}
`;
  (doc.head || doc.body).append(style);
  const entry = element('button','포인트 적립',nav);
  entry.id = 'dp-tnk-entry'; entry.type = 'button'; entry.dataset.careAction = 'rewards';
  entry.setAttribute('aria-haspopup','dialog');
  const dialog = element('dialog',null,doc.body); dialog.id = 'dp-tnk-dialog';
  dialog.setAttribute('aria-labelledby','dp-tnk-title');
  const head = element('div',null,dialog,'tnk-head');
  element('h2','포인트 적립',head).id = 'dp-tnk-title';
  const closeButton = element('button','닫기',head); closeButton.type = 'button';
  const balance = element('p','적립 포인트',dialog,'tnk-balance');
  const balanceValue = element('strong','확인 중',balance);
  const testBalance = element('p','테스트 포인트',dialog,'tnk-balance');
  const testBalanceValue = element('strong',null,testBalance);
  const status = element('p',null,dialog); status.setAttribute('role','status'); status.setAttribute('aria-live','polite');
  element('p','광고 참여는 선택이에요. 광고에 참여하지 않아도 무료 건강관리실을 이용할 수 있어요.',dialog,'tnk-note');
  const consentLabel = element('label',null,dialog,'tnk-consent');
  const checkbox = element('input',null,consentLabel); checkbox.type = 'checkbox';
  element('span','적립 확인을 위한 임의 식별값이 TNK에 전달되는 것에 동의하고 광고 목록을 엽니다. 이름·전화번호·건강정보는 전달하지 않습니다.',consentLabel);
  const actions = element('div',null,dialog,'tnk-actions');
  const launchButton = element('button','광고 연결하기',actions,'tnk-primary'); launchButton.type = 'button';
  const destination = element('a','광고 목록 열기',actions,'tnk-open');
  destination.target = '_blank'; destination.rel = 'noopener noreferrer'; destination.referrerPolicy = 'no-referrer';
  const refreshButton = element('button','적립 내용 새로 확인',actions); refreshButton.type = 'button';
  element('p','이 화면에서는 적립 포인트를 확인할 수 있어요. 사용·교환 기능은 아직 제공되지 않습니다.',dialog,'tnk-note');
  const win = doc.defaultView;
  const controller = createGuardianTnkController({hasPilotInvite:()=>Boolean(readTnkPilotInvite(win)),
    requestFor:(path,options)=>currentRequest(path,tnkPilotRequestOptions(win,path,options,controller.state.pilot)), onChange:state=>{
    const busy = ['loading','opening'].includes(state.phase);
    dialog.setAttribute('aria-busy',String(busy));
    status.textContent = state.message;
    balanceValue.textContent = state.balancePoints === null ? '확인 중' : formatTnkPoints(state.balancePoints)+' P';
    balance.hidden = state.balancePoints === null;
    testBalance.hidden = state.testBalancePoints === null || (!state.pilot && !readTnkPilotInvite(win) && state.testBalancePoints === '0');
    testBalanceValue.textContent = state.testBalancePoints === null ? '' : formatTnkPoints(state.testBalancePoints)+' P';
    destination.textContent = state.pilot ? 'TNK 테스트 광고 목록 열기' : '광고 목록 열기';
    launchButton.textContent = state.pilot ? '테스트 광고 연결하기' : '광고 연결하기';
    consentLabel.hidden = !['ready','opening','link'].includes(state.phase);
    checkbox.checked = state.consent; checkbox.disabled = busy;
    launchButton.hidden = !['ready','opening'].includes(state.phase);
    launchButton.disabled = busy || !state.consent;
    destination.hidden = state.phase !== 'link' || !state.url;
    if (state.url) destination.href = state.url; else destination.removeAttribute('href');
    refreshButton.disabled = busy;
    refreshButton.hidden = state.phase === 'expired';
    refreshButton.textContent = state.phase === 'error' ? '다시 확인' : '적립 내용 새로 확인';
  }});
  function close() {
    controller.reset();
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
    if (!entry.hidden) entry.focus();
  }
  function open() {
    if (entry.hidden) return;
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else { dialog.setAttribute('open',''); dialog.setAttribute('role','dialog'); dialog.setAttribute('aria-modal','true'); }
    }
    void controller.load();
  }
  entry.addEventListener('click',open);
  closeButton.addEventListener('click',close);
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  dialog.addEventListener('close',()=>controller.reset());
  checkbox.addEventListener('change',()=>controller.setConsent(checkbox.checked));
  launchButton.addEventListener('click',()=>void controller.launch());
  refreshButton.addEventListener('click',()=>void controller.load());
  const api = {
    open,
    reset() { entry.hidden=true; close(); },
    dispose() { api.reset(); entry.remove(); dialog.remove(); style.remove(); tnkGuardianInstallations.delete(doc); },
  };
  tnkGuardianInstallations.set(doc,{api,update(nextRequest){currentRequest=nextRequest;entry.hidden=false;}});
  controller.reset();
  if (readTnkPilotInvite(win) && new URLSearchParams(win.location.search).get('action') === 'tnk-pilot') open();
  return api;
}
