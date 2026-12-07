const tnkPilotOrigin = 'https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site';
const tnkPilotKey = 'dp-care:tnk-pilot:v1';

export function readTnkPilotInvite(win) {
  try {
    if (win.location.origin !== tnkPilotOrigin) return '';
    const value = win.sessionStorage.getItem(tnkPilotKey);
    return /^[a-f0-9]{64}$/.test(value || '') ? value : '';
  } catch { return ''; }
}

export function captureTnkPilotInvite(win) {
  const {origin, pathname, hash} = win.location;
  if (origin !== tnkPilotOrigin || pathname !== '/care/tnk-test/') return '';
  if (!hash) return readTnkPilotInvite(win);
  const token = /^#invite=([a-f0-9]{64})$/.exec(hash)?.[1];
  try {
    win.history.replaceState(null, '', pathname);
    if (!token) { win.sessionStorage.removeItem(tnkPilotKey); return ''; }
    win.sessionStorage.setItem(tnkPilotKey, token);
    return readTnkPilotInvite(win);
  } catch { return ''; }
}

export function tnkPilotRequestOptions(win, path, options = {}, pilotLaunch = false) {
  const eligible = (path === '/api/rewards/status' && options.method === 'GET') ||
    (pilotLaunch && path === '/api/rewards/launch' && options.method === 'POST');
  const invite = eligible && readTnkPilotInvite(win);
  return invite ? {...options, headers:{...options.headers, 'X-DrPet-TNK-Pilot':invite}} : options;
}
