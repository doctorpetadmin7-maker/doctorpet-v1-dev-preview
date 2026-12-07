const tnkPilotOrigin = 'https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site';
const tnkPilotKey = 'dp-care:tnk-pilot:v1';

const appangPilotKey = 'dp-care:appang-pilot:v1';

function readProviderPilotInvite(win,key) {
  try {
    if (win.location.origin !== tnkPilotOrigin) return '';
    const value = win.sessionStorage.getItem(key);
    return /^[a-f0-9]{64}$/.test(value || '') ? value : '';
  } catch { return ''; }
}

function captureProviderPilotInvite(win,path,key) {
  const {origin, pathname, hash} = win.location;
  if (origin !== tnkPilotOrigin || pathname !== path) return '';
  if (!hash) return readProviderPilotInvite(win,key);
  const token = /^#invite=([a-f0-9]{64})$/.exec(hash)?.[1];
  try {
    win.history.replaceState(win.history.state ?? null, '', pathname+(win.location.search || ''));
    if (!token) { win.sessionStorage.removeItem(key); return ''; }
    win.sessionStorage.setItem(key, token);
    return readProviderPilotInvite(win,key);
  } catch { return ''; }
}

export function readTnkPilotInvite(win) { return readProviderPilotInvite(win,tnkPilotKey); }
export function readAppangPilotInvite(win) { return readProviderPilotInvite(win,appangPilotKey); }
export function captureTnkPilotInvite(win) { const path=win.location.pathname==='/care/reward-test/'?'/care/reward-test/':'/care/tnk-test/';return captureProviderPilotInvite(win,path,tnkPilotKey); }
export function captureWelcomeTnkInvite(win) {
  if (win.location.pathname !== '/care/welcome/' || !['310000001019980001','386000001020110005'].includes(new URLSearchParams(win.location.search).get('clinic'))) return '';
  return win.location.hash?.startsWith('#invite=') ? captureProviderPilotInvite(win,'/care/welcome/',tnkPilotKey) : readTnkPilotInvite(win);
}
export function captureAppangPilotInvite(win) { return captureProviderPilotInvite(win,'/care/appang-test/',appangPilotKey); }

export function tnkPilotRequestOptions(win, path, options = {}, pilotLaunch = false) {
  const eligible = (path === '/api/rewards/status' && options.method === 'GET') ||
    (pilotLaunch && path === '/api/rewards/launch' && options.method === 'POST');
  const invite = eligible && readTnkPilotInvite(win);
  return invite ? {...options, headers:{...options.headers, 'X-DrPet-TNK-Pilot':invite}} : options;
}
