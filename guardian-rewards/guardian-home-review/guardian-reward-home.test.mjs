import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rewardHomeScope,rewardHomeRequest,rewardHomeDestination,rewardHomeStatus} from './tnk-pilot-entry.mjs';
const origin='https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site',token='a'.repeat(64),invite='b'.repeat(64);
const path='/care/welcome/chat/?clinic=310000001019980001&room=pair-'+'1'.repeat(32)+'&action=tnk-pilot#'+token;
test('existing authenticated room only',()=>{const s=rewardHomeScope(path,origin);assert.equal(s.token,token);for(const p of ['https://evil.invalid'+path,path.replace('room=','hospital=x&room='),path.replace(token,'short'),path.replace('tnk-pilot','other')])assert.throws(()=>rewardHomeScope(p,origin));});
test('direct authenticated APIs and separate consent without visiting chat',()=>{const s=rewardHomeScope(path,origin);for(const provider of ['tnk','appang']){const r=rewardHomeRequest(s,provider,'status',invite);assert.equal(r.options.method,'GET');assert.equal(r.path.includes(token),false);assert.equal(r.path.includes(invite),false);assert.equal(r.options.headers.authorization,'Bearer '+token);assert.throws(()=>rewardHomeRequest(s,provider,'launch',invite));const l=rewardHomeRequest(s,provider,'launch',invite,true);assert.equal(l.options.method,'POST');assert.equal(JSON.parse(l.options.body).consent,true);}});
test('only official test destinations',()=>{const tnk='https://api3.tnkfactory.com/tnk/offerwall.web.main?app_id=test&md_user_nm=dp_'+'x'.repeat(32);const id='ap_'+'1'.repeat(32),app='https://ow.appang.kr/oww?ak='+'x'.repeat(32)+'&uid='+id+'&ud='+id+'&tm=1';assert.equal(rewardHomeDestination('tnk',tnk),tnk);assert.equal(rewardHomeDestination('appang',app),app);assert.equal(rewardHomeDestination('appang',app.replace('tm=1','tm=0')),null);assert.equal(rewardHomeDestination('tnk',tnk+'&other=x'),null);assert.equal(rewardHomeDestination('tnk',app),null);});
test('test status never invents a balance or activates paid advertising',()=>{assert.equal(rewardHomeStatus('tnk',{provider:'tnk',available:false,status:'WAITING_FOR_CONFIGURATION',pilotAvailable:true,testBalancePoints:'100'}).points,'100');assert.equal(rewardHomeStatus('tnk',{provider:'tnk',available:true,status:'READY',pilotAvailable:true,testBalancePoints:'100'}).ready,false);assert.equal(rewardHomeStatus('appang',{provider:'appang',mode:'TEST_ONLY',status:'WAITING_FOR_CONFIGURATION',available:false}).ready,false);assert.throws(()=>rewardHomeStatus('tnk',{provider:'tnk',available:false,status:'WAITING_FOR_CONFIGURATION',testBalancePoints:'-1'}));});

import {captureTnkPilotInvite,captureAppangPilotInvite} from './tnk-pilot-session.mjs';
test('new Galaxy entry reuses the in-scope TNK invite and strips the fragment',()=>{
  const data=new Map(); let cleaned;
  const win={location:{origin,pathname:'/care/reward-test/',hash:'#invite='+invite},history:{replaceState(_a,_b,p){cleaned=p;}},sessionStorage:{setItem(k,v){data.set(k,v);},getItem(k){return data.get(k);},removeItem(k){data.delete(k);}}};
  assert.equal(captureAppangPilotInvite(win),''); assert.equal(captureTnkPilotInvite(win),invite);
  assert.equal(cleaned,'/care/reward-test/'); assert.equal(data.size,1);
  win.location.hash=''; assert.equal(captureTnkPilotInvite(win),invite);
});

import {mountGuardianRewardWelcome,rewardHomeDesktop} from './tnk-pilot-entry.mjs';
import {captureWelcomeTnkInvite} from './tnk-pilot-session.mjs';
import {brand25Transport} from './branded-25si-transport.mjs';
import {readFileSync} from 'node:fs';

test('the branded bridge relays only an enrolled guardian request, never an enrollment or live launch',async()=>{
  const base=origin+'/api/branded-25si/api/direct-care/chat/rewards/';
  const params='?clinic=310000001019980001&room=pair-'+'1'.repeat(32)+'&side=guardian';
  const headers={origin:'https://drpet.kr',authorization:'Bearer '+token,'x-drpet-tnk-pilot':'enrolled','content-type':'application/json'};
  const env={DP_BRANDED_25SI:'on'}, posts=[];
  const dispatch=async req=>{posts.push(req);return Response.json({ok:true});};
  const call=(endpoint,options)=>brand25Transport(new Request(base+endpoint+params,options),env,dispatch);
  const pre=await call('launch',{method:'OPTIONS',headers:{origin:'https://drpet.kr','access-control-request-method':'POST','access-control-request-headers':'authorization,content-type,x-drpet-tnk-pilot'}});
  assert.equal(pre.status,204);
  assert.equal((await call('status',{headers})).status,200);
  assert.equal((await call('launch',{method:'POST',headers,body:'{"consent":true}'})).status,200);
  assert.equal(posts.length,2);assert.equal(posts[1].headers.get('x-drpet-tnk-pilot'),'enrolled');
  assert.equal(posts[1].headers.get('origin'),origin);
  for(const invalid of [{...headers,'x-drpet-tnk-pilot':invite},{origin:'https://drpet.kr',authorization:'Bearer '+token},{...headers,origin:'https://example.com'}]){
    assert.equal((await call('launch',{method:'POST',headers:invalid,body:'{"consent":true}'})).status,403);
  }
  assert.equal(posts.length,2);
});

test('the regular guardian page keeps the clinic parameter when consuming an invitation and leaves pairing fragments alone',()=>{
  let replaced;
  const values=new Map(), pathname='/care/welcome/', search='?clinic=310000001019980001&rewards=tnk';
  const win={location:{origin,pathname,search,hash:'#invite='+invite},history:{state:{existing:true},replaceState(_s,_t,p){replaced=p;}},
    sessionStorage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}};
  assert.equal(captureWelcomeTnkInvite(win),invite);assert.equal(replaced,pathname+search);
  replaced=null;win.location.hash='#connect='+'a'.repeat(32);assert.equal(captureWelcomeTnkInvite(win),invite);assert.equal(replaced,null);
  for(const file of ['care-welcome.html','care-welcome-ezi-qr.html']){
    const page=readFileSync(new URL(file,import.meta.url),'utf8');
    assert.ok(page.indexOf('id="reward-home"')<page.indexOf('id="welcome-title"'));
    assert.match(page,/src="\/guardian-welcome-rewards.mjs"/);
  }
});

test('mobile and tablet with a pointer open the official offerwall in the same tab on one consented click',async()=>{
  const statuses=[],navigations=[];
  class Element {
    constructor(tag){this.tag=tag;this.children=[];this.hidden=false;this.isConnected=true;}
    append(child){this.children.push(child);}
    replaceChildren(){this.children=[];}
    setAttribute(){} removeAttribute(name){delete this[name];}
    walk(){return [this,...this.children.flatMap(child=>child.walk())];}
  }
  const panel=new Element('section');
  const room='pair-'+'1'.repeat(32),clinic='310000001019980001';
  const dest='https://api3.tnkfactory.com/tnk/offerwall.web.main?app_id=test&md_user_nm=dp_'+'x'.repeat(32);
  const win={document:{getElementById:()=>panel,createElement:tag=>new Element(tag)},
    location:{origin,pathname:'/care/welcome/',search:'?clinic='+clinic,assign:value=>navigations.push(value)},
    navigator:{userAgent:'Mozilla/5.0 (Linux; Android 14; SM-S911N)'},matchMedia:()=>({matches:true}),
    localStorage:{getItem:()=>token},sessionStorage:{getItem:()=>null},
    fetch:async(url,opts)=>{
      if(url.startsWith('/api/guardian/intake'))return Response.json({stage:'ready',room:{id:room,pet:'시험'}});
      statuses.push([url,opts]);assert.equal(opts.headers['X-DrPet-TNK-Pilot'],'enrolled');
      return Response.json(opts.method==='GET'?{provider:'tnk',available:false,status:'WAITING_FOR_CONFIGURATION',pilotAvailable:true,testBalancePoints:'0'}:
        {provider:'tnk',mode:'TEST_PILOT',status:'TEST_PILOT',url:dest});
    }};
  assert.equal(rewardHomeDesktop(win),false);
  assert.equal(rewardHomeDesktop({...win,navigator:{platform:'MacIntel',maxTouchPoints:5}}),false);
  assert.equal(rewardHomeDesktop({...win,navigator:{userAgent:'Desktop',maxTouchPoints:0}}),true);
  await mountGuardianRewardWelcome(win,()=>'',()=>[]);await new Promise(resolve=>setImmediate(resolve));
  const check=panel.walk().find(node=>node.type==='checkbox'), launch=panel.walk().find(node=>node.textContent==='TNK 시험 광고 열기');
  assert.ok(check);assert.equal(launch.disabled,true);assert.equal(statuses.length,1);
  check.checked=true;check.onchange();assert.equal(launch.disabled,false);
  launch.onclick();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(statuses[1][1].body,'{"consent":true}');assert.deepEqual(navigations,[dest]);
  assert.equal(panel.walk().some(node=>node.textContent==='대화하기'),false);
});
