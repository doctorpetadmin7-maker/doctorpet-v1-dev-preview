import {buildAdFormatCards} from '../ad-formats-review/ad-formats.mjs';
export const TNK_WEB_QA_SDK='https://cdn4.tnkfactory.com/adx/websdk/opv2/tnk_ad_sdk.min.js';
const surface='guardian-benefits-list';
const sdkBound=new WeakSet();
const plans=new WeakSet();
const displayLabel=buildAdFormatCards({mode:'dev-display-only'}).find(x=>x.id==='native')?.title??'스폰서 광고';
const hold=Object.freeze({state:'QA_NOT_READY',label:displayLabel,canAward:false,canRequest:false});
const usableId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(v);
function deviceId(value){
  if(typeof value!=='string'||!(/^(?:[0-9a-f]{32}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(value)))return null;
  const normalized=value.replaceAll('-','').toLowerCase();
  return /^0+$/.test(normalized)?null:normalized;
}
// Server-side adapter hooks only. Never let a browser claim approval or test-device registration.
export async function planBannerQa({scope,device,authorizeQa,inventory,isRegisteredQaDevice}={}){
  if(scope?.environment!=='isolated-dev'||scope.surface!==surface||scope.mobile!==true||scope.sterileFrame!==true||
      device?.explicitQaConsent!==true||typeof authorizeQa!=='function'||typeof isRegisteredQaDevice!=='function')return hold;
  try {
    if(await authorizeQa(scope)!==true)return hold;
    if(inventory?.product!=='TNK-PUB-WEB'||inventory.status!=='TEST'||inventory.kind!=='banner'||inventory.approved!==true||
        !usableId(inventory.inventoryId)||!usableId(inventory.placementName))return hold;
    const adid=deviceId(device.adid);
    if(!adid||await isRegisteredQaDevice({inventoryId:inventory.inventoryId,adid})!==true)return hold;
    const plan=Object.freeze({state:'QA_READY',label:displayLabel,canAward:false,canRequest:true,
      sdk:TNK_WEB_QA_SDK,sdkConfig:Object.freeze({inven_id:inventory.inventoryId,adid,env:'DEV'}),
      placementName:inventory.placementName});
    plans.add(plan);return plan;
  }catch{return hold;}
}
// Same-process control contract for an isolated QA view. No built-in network loader.
// Never execute the SDK in a page/frame containing care forms, booked appointments, or user data.
export function mountQaBanner({plan,window:win,slot,loadSdk}={}){
  if(!plans.has(plan)||!win||!slot||typeof loadSdk!=='function'||sdkBound.has(win)||win.tnkads)return false;
  if(slot.dataset?.surface!==surface||slot.dataset.isolatedQa!=='true'||win.document!==slot.ownerDocument)return false;
  sdkBound.add(win);
  const doc=slot.ownerDocument,label=doc.createElement('span'),ins=doc.createElement('ins');
  label.textContent='광고 · 시험용 · 포인트 없음';
  ins.className='tnkads';ins.setAttribute('data-ad-form','banner');
  ins.setAttribute('data-ad-plcmt-nm',plan.placementName);
  ins.setAttribute('data-ad-onfail','dpIsolatedTnkBannerFail');
  let active=true;
  const disable=()=>{active=false;slot.replaceChildren();slot.hidden=true;};
  win.dpIsolatedTnkBannerFail=(code,element)=>{if(element===ins)disable();};
  win.tnkads=function(){win.tnkads.cmd.push(arguments);};
  win.tnkads.cmd=[];
  win.tnkads.cmd.push(()=>{if(active)win.tnkads.setAdSlotConfig(plan.sdkConfig);});
  slot.hidden=false;slot.replaceChildren(label,ins);
  try{Promise.resolve(loadSdk({url:TNK_WEB_QA_SDK,onError:disable})).catch(disable);}
  catch{disable();return false;}
  return true;
}
