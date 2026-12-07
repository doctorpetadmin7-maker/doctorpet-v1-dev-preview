import {test} from 'node:test';
import assert from 'node:assert/strict';
import {captureTnkPilotInvite,readTnkPilotInvite,tnkPilotRequestOptions} from '../tnk-pilot-session.mjs';
import {tnkPilotRooms} from '../tnk-pilot-entry.mjs';
import {createGuardianTnkController} from '../guardian-rewards-ui.mjs';

const firstParty='https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site';
const invitation='2'.repeat(64), bearer='1'.repeat(64), room='pair-'+'7'.repeat(32);
const offer='https://api3.tnkfactory.com/tnk/offerwall.web.main?app_id=qa&md_user_nm=dp_'+'h'.repeat(32);
function browser(hash,origin=firstParty) {
  const storage = new Map(), events=[];
  const win={location:{origin,pathname:'/care/tnk-test/',hash},history:{replaceState(a,b,path){events.push(path);win.location.hash='';}},
    sessionStorage:{getItem:key=>storage.get(key),setItem(key,value){events.push('store');storage.set(key,value);},removeItem:key=>storage.delete(key)}};
  return {win,events};
}
test('capture replaces the invitation fragment before storing it in this first-party tab',()=>{
  const {win,events}=browser('#invite='+invitation);
  assert.equal(captureTnkPilotInvite(win),invitation);assert.deepEqual(events,['/care/tnk-test/','store']);
  assert.equal(captureTnkPilotInvite(win),invitation);
  win.location.hash='#invite=broken';assert.equal(captureTnkPilotInvite(win),'');assert.equal(readTnkPilotInvite(win),'');
  const foreign=browser('#invite='+invitation,'https://elsewhere.invalid');
  assert.equal(captureTnkPilotInvite(foreign.win),'');assert.deepEqual(foreign.events,[]);
});
test('pilot header is scoped to status GET or an explicit pilot launch POST, never a normal launch',()=>{
  const {win}=browser('#invite='+invitation);captureTnkPilotInvite(win);
  const options={method:'POST',headers:{'content-type':'application/json'}};
  assert.equal(tnkPilotRequestOptions(win,'/api/rewards/status',{method:'GET'}).headers['X-DrPet-TNK-Pilot'],invitation);
  assert.equal(tnkPilotRequestOptions(win,'/api/rewards/launch',options,true).headers['X-DrPet-TNK-Pilot'],invitation);
  assert.equal(tnkPilotRequestOptions(win,'/api/rewards/launch',options),options);
  for(const path of ['https://example.org/api/rewards/launch','/api/rewards/launch?token=1','/api/chat','/api/guardian/intake','/api/rewards/status'])
    assert.equal(tnkPilotRequestOptions(win,path,options,true),options);
});
test('both clinics recover a previously verified real room via intake GET without forwarding an invitation',async()=>{
  for(const clinic of ['310000001019980001','386000001020110005']){
    const calls=[];
    const win={localStorage:{getItem:key=>key.endsWith(clinic)?bearer:null},async fetch(path,options){
      calls.push([path,options]);return Response.json({stage:'ready',room:{id:room,pet:'합성 반려동물'}});}};
    const rooms=await tnkPilotRooms(win,clinic,()=>[{room,token:bearer}]);
    assert.equal(rooms.length,1); assert.equal(calls.length,1);
    assert.equal(calls[0][0],'/api/guardian/intake?clinic='+clinic);assert.equal(calls[0][1].method,'GET');
    assert.deepEqual(calls[0][1].headers,{authorization:'Bearer '+bearer});
    const target=new URL(rooms[0].path,firstParty);
    assert.equal(target.pathname,'/care/welcome/chat/');assert.equal(target.searchParams.get('room'),room);
    assert.equal(target.searchParams.get('action'),'tnk-pilot');assert.equal(target.hash,'#'+bearer);
    const foreign='pair-'+'9'.repeat(32);
    assert.deepEqual(await tnkPilotRooms({...win,localStorage:{getItem:()=>null}},clinic,()=>[{room:foreign,token:bearer}]),[]);
  }
});
test('without prior local credentials, choosing a clinic creates no access token or registration',async()=>{
  const win={localStorage:{getItem:()=>null},fetch:()=>{throw Error('unexpected remote request');}};
  assert.deepEqual(await tnkPilotRooms(win,'310000001019980001',()=>[]),[]);
});
test('pilot launch requires a separate consent and test balance survives expiration without mixing balances',async()=>{
  let invited=true, eligible=true, denied=false;
  const c=createGuardianTnkController({hasPilotInvite:()=>invited,requestFor:async path=>path.endsWith('/status')
    ?Response.json({provider:'tnk',available:false,status:'WAITING_FOR_CONFIGURATION',balancePoints:'37',pilotAvailable:eligible,testBalancePoints:'100'})
    :denied?Response.json({status:'PILOT_INVITATION_UNAVAILABLE'},{status:403}):Response.json({url:offer,mode:'TEST_PILOT'})});
  assert.equal(await c.load(),true);assert.equal(c.state.phase,'ready');assert.equal(c.state.pilot,true);assert.equal(c.state.consent,false);
  assert.equal(await c.launch(),false);c.setConsent(true);assert.equal(await c.launch(),true);assert.equal(c.state.url,offer);
  await c.load();denied=true;c.setConsent(true);assert.equal(await c.launch(),false);assert.equal(c.state.phase,'waiting');assert.equal(c.state.url,null);
  invited=false;eligible=false;await c.load();assert.equal(c.state.testBalancePoints,'100');assert.equal(c.state.balancePoints,'37');assert.equal(c.state.phase,'waiting');
});
