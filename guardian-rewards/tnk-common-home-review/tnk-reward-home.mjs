const allowedRoles = new Set(['hospital','vet','enterprise','guardian']);
const safePoints = n => Number.isSafeInteger(n) && n >= 0;
const officialLocalEntry = /^\/rewards\/tnk\/dev-start\/?$/;

export function getTnkRewardHomeView({mode,role,page,signedIn,serverStatus,devEntry}={}) {
  if(mode!=='dev-review'||signedIn!==true||page!=='home'||!allowedRoles.has(role)) return null;
  const trusted = serverStatus?.role===role && serverStatus.ownScopeVerified===true;
  const awarded = trusted && serverStatus.balanceSource==='awarded-ledger' &&
    serverStatus.balanceState==='available' && safePoints(serverStatus.awardedPoints)
      ? serverStatus.awardedPoints : null;
  const ready = trusted && serverStatus.mode==='TEST' && serverStatus.testEntryEnabled===true &&
    serverStatus.payoutEnabled===false && typeof devEntry==='string' && officialLocalEntry.test(devEntry);
  return Object.freeze({
    title:'광고 참여',
    balanceTitle:'내 포인트',
    balanceText:awarded===null?'잔액을 확인할 수 없습니다.':awarded.toLocaleString('ko-KR')+'P',
    entryLabel:ready?'TNK 시험 참여':'광고 참여 준비 중',
    entryHref:ready?devEntry:null,
    note:ready?'시험 참여이며 실제 포인트는 지급되지 않습니다.':'현재 이 방에서 광고 참여를 할 수 없습니다.',
  });
}

export function mountTnkRewardHome(container, options) {
  if (!container?.ownerDocument) return false;
  const view=getTnkRewardHomeView(options);
  const current=container.querySelector('[data-tnk-reward-home]');
  if (!view) { current?.remove(); return false; }
  const document=container.ownerDocument;
  const section=document.createElement('section');
  section.setAttribute('data-tnk-reward-home','');
  section.setAttribute('aria-label','광고 참여 및 내 포인트');
  section.className='panel section';
  function add(tag,text,parent=section){
    const el=document.createElement(tag);
    el.textContent=text;
    parent.appendChild(el);
    return el;
  }
  add('h2',view.title);
  const balance=add('p','');
  add('strong',view.balanceTitle+' · ',balance);
  add('span',view.balanceText,balance);
  const entry=add(view.entryHref?'a':'button',view.entryLabel);
  entry.className='secondary';
  if(view.entryHref)entry.setAttribute('href',view.entryHref);
  else { entry.type='button'; entry.disabled=true; }
  add('p',view.note);
  if(current)current.replaceWith(section);
  else if(options?.after && container.contains(options.after)) options.after.after(section);
  else if(typeof container.prepend==='function') container.prepend(section);
  else container.appendChild(section);
  return true;
}
