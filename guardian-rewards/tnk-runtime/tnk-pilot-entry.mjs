const tnkPilotClinics = new Map([
  ['310000001019980001','25시동물병원'],
  ['386000001020110005','이지동물의료센터'],
]);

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
    const query = new URLSearchParams({clinic, room, action:'tnk-pilot'});
    rooms.set(room,{label:String(data.room.pet || '기존 보호자')+'의 건강관리실',path:'/care/welcome/chat/?'+query+'#'+token});
  }
  return [...rooms.values()];
}

export function mountTnkPilotEntry(win, capture, savedSessions, QRCode) {
  const doc = win.document, get = id => doc.getElementById(id);
  const invite = capture(win), status = get('pilot-status');
  if (!invite) { status.textContent = '초대 링크가 필요해요. 받은 링크를 건강관리실을 사용하는 브라우저에서 열어 주세요.'; return; }
  const panel = get('pilot-panel'), clinics = get('pilot-clinics'), list = get('pilot-rooms'), recover = get('pilot-recover');
  status.textContent = '참여할 병원을 선택해 주세요.';
  panel.hidden = false;
  for (const [clinic,name] of tnkPilotClinics) {
    const button = doc.createElement('button'); button.type = 'button'; button.textContent = name;
    button.onclick = async () => {
      for (const child of clinics.children) child.disabled = true;
      status.textContent = '이 기기의 기존 보호자 방을 확인하고 있어요.'; recover.hidden = true; list.replaceChildren();
      try {
        const rooms = await tnkPilotRooms(win, clinic, savedSessions);
        if (rooms.length === 1) { win.location.assign(rooms[0].path); return; }
        if (rooms.length > 1) {
          status.textContent = '테스트에 참여할 아이의 건강관리실을 선택해 주세요.';
          for (const room of rooms) {
            const choice = doc.createElement('button'); choice.type = 'button'; choice.textContent = room.label;
            choice.onclick = () => win.location.assign(room.path); list.append(choice);
          }
        } else {
          status.textContent = '이 브라우저에서 연결된 방을 찾을 수 없어요. 기존 방을 사용하던 브라우저에서 초대를 열거나 기기 연결을 이용해 주세요.';
          recover.href = '/care/welcome/?'+new URLSearchParams({clinic,action:'tnk-pilot'}); recover.hidden = false;
        }
      } catch { status.textContent = '건강관리실을 확인하지 못했어요. 병원을 다시 눌러 주세요.'; }
      finally { for (const child of clinics.children) child.disabled = false; }
    };
    clinics.append(button);
  }
  if (!win.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return;
  const qrPanel = get('pilot-qr'), canvas = get('pilot-canvas');
  try {
    const qr = new QRCode(10,0);
    qr.addData(win.location.origin+'/care/tnk-test/#invite='+invite); qr.make();
    const count = qr.getModuleCount(), scale = 4;
    canvas.width = canvas.height = (count+8)*scale;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.fillStyle = '#111';
    for (let y=0;y<count;y++) for (let x=0;x<count;x++) if (qr.isDark(y,x)) ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
    qrPanel.hidden = false;
  } catch { /* The original invitation still works directly on the phone. */ }
}
