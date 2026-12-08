import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planBannerQa,mountQaBanner,TNK_WEB_QA_SDK} from './banner.mjs';
const scope={environment:'isolated-dev',surface:'guardian-benefits-list',mobile:true,sterileFrame:true};
const device={explicitQaConsent:true,adid:'8d4cf8d0-a69f-4d57-969b-92d320df71da'};
const inventory={product:'TNK-PUB-WEB',status:'TEST',kind:'banner',approved:true,inventoryId:'qa-pub-inventory',placementName:'qa_banner'};
const setup={scope,device,inventory,authorizeQa:async()=>true,isRegisteredQaDevice:async({adid})=>adid===device.adid.replaceAll('-','')};
function fixture(){
 const elt=()=>({attrs:{},setAttribute(k,v){this.attrs[k]=v;}});
 const doc={createElement:elt},win={document:doc};
 const slot={dataset:{surface:scope.surface,isolatedQa:'true'},ownerDocument:doc,hidden:true,children:[],
 replaceChildren(...children){this.children=children;}};
 const calls=[];
 return {window:win,slot,calls,loadSdk:spec=>calls.push(spec)};
}
test('unapproved, production, wrong surface or desktop never mounts',async()=>{
 for(const options of [{},{...setup,authorizeQa:async()=>false},{...setup,scope:{...scope,environment:'production'}},{...setup,scope:{...scope,mobile:false}},
 {...setup,scope:{...scope,surface:'consultation'}},{...setup,scope:{...scope,surface:'booking'}},{...setup,scope:{...scope,sterileFrame:false}},
 {...setup,inventory:{...inventory,status:'OP'}},{...setup,inventory:{...inventory,kind:'interstitial'}}]){
  const x=fixture();const plan=await planBannerQa(options);
  assert.equal(plan.canRequest,false);assert.equal(mountQaBanner({...x,plan}),false);assert.deepEqual(x.calls,[]);
 }
});
test('requires consent plus registered nonzero QA device for TEST',async()=>{
 for(const options of [{...setup,device:{...device,explicitQaConsent:false}},{...setup,device:{...device,adid:'0'.repeat(32)}},
 {...setup,device:{...device,adid:undefined}},{...setup,isRegisteredQaDevice:async()=>false}]){
  assert.equal((await planBannerQa(options)).canRequest,false);
 }
});
test('one official DEV banner, never an interstitial, identity or reward',async()=>{
 const x=fixture(),plan=await planBannerQa(setup);
 assert.equal(mountQaBanner({...x,plan}),true);assert.equal(mountQaBanner({...x,plan}),false);
 assert.equal(x.calls.length,1);assert.equal(x.calls[0].url,TNK_WEB_QA_SDK);
 const [label,ad]=x.slot.children;assert.match(label.textContent,/포인트 없음/);
 assert.equal(ad.attrs['data-ad-form'],'banner');assert.equal(ad.attrs['data-ad-plcmt-nm'],'qa_banner');
 let cfg;x.window.tnkads.setAdSlotConfig=x=>cfg=x;x.window.tnkads.cmd[0]();
 assert.equal(cfg.env,'DEV');assert.deepEqual(Object.keys(cfg).sort(),['adid','env','inven_id']);
 x.window.dpIsolatedTnkBannerFail('E4',ad);assert.equal(x.slot.hidden,true);assert.deepEqual(x.slot.children,[]);
});
test('reject serialized/fabricated authorization and prevent mounting outside intended slot',async()=>{
 const x=fixture(),plan=await planBannerQa(setup);
 assert.equal(mountQaBanner({...x,plan:{...plan}}),false);
 x.slot.dataset.surface='booking';assert.equal(mountQaBanner({...x,plan}),false);assert.equal(x.calls.length,0);
});
