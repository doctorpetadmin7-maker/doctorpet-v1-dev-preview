import {test} from 'node:test';
import assert from 'node:assert/strict';
import {safeTnkOfferwallUrl,formatTnkPoints,createGuardianTnkController} from '../guardian-rewards-ui.mjs';

const officialFormat = 'abcd1234-5678-90ab-cdef-1234567890ab';
const offer = 'https://api3.tnkfactory.com/tnk/offerwall.web.main?app_id='+officialFormat+'&md_user_nm=dp_'+'a'.repeat(32);
const ready = (points='0') => Response.json({provider:'tnk',available:true,status:'READY',balancePoints:points});
const deferred = () => {let resolve;const promise=new Promise(done=>resolve=done);return{promise,resolve};};

test('offerwall destination accepts only the configured TNK web endpoint and launch parameters',()=>{
  assert.equal(safeTnkOfferwallUrl(offer),offer);
  assert.equal(new URL(safeTnkOfferwallUrl(offer)).searchParams.get('app_id'),officialFormat);
  const legacyOffer=offer.replace(officialFormat,'test-app');
  assert.equal(safeTnkOfferwallUrl(legacyOffer),legacyOffer);
  for (const value of [offer.replace('https:','http:'),offer.replace('api3.tnkfactory.com','api3.tnkfactory.com.evil.invalid'),
    offer.replace('/tnk/offerwall.web.main','/tnk/other'),offer+'&app_id=other',offer+'&app_key=secret',offer+'#fragment',
    offer.replace(officialFormat,officialFormat+'0'),offer.replace(officialFormat,'g'+officialFormat.slice(1)),
    offer.replace(officialFormat,'a'.repeat(36)),
    offer.replace('https://','https://user:pass@'),offer.replace('dp_'+'a'.repeat(32),'person@example.com'),null]) {
    assert.equal(safeTnkOfferwallUrl(value),null);
  }
});

test('large point balances retain integer precision and malformed values are rejected',()=>{
  assert.equal(formatTnkPoints('9007199254740993'),'9,007,199,254,740,993');
  assert.equal(formatTnkPoints('0'),'0');
  for (const value of [1,'-1','0.5','1e9','01',' 1','<b>1</b>','9'.repeat(41)]) assert.throws(()=>formatTnkPoints(value));
});

test('a launch requires fresh voluntary consent and suppresses double clicks',async()=>{
  const waiting=deferred(),calls=[];
  const c=createGuardianTnkController({requestFor:(path,options)=>{calls.push([path,options]);return path.endsWith('/status')?Promise.resolve(ready('1234')):waiting.promise;}});
  assert.equal(await c.launch(),false);
  await c.load();
  assert.equal(await c.launch(),false);
  c.setConsent(true);
  const first=c.launch();
  assert.equal(c.state.phase,'opening');
  assert.equal(await c.launch(),false);
  assert.equal(calls.length,2);
  assert.equal(calls[1][0],'/api/rewards/launch');
  assert.equal(calls[1][1].body,JSON.stringify({consent:true}));
  waiting.resolve(Response.json({url:offer}));
  assert.equal(await first,true);
  assert.equal(c.state.url,offer);
  c.setConsent(false);
  assert.equal(c.state.url,null);
  assert.equal(await c.launch(),false);
});

test('unconfigured status and invalid balances never enable advertising',async()=>{
  const c=createGuardianTnkController({requestFor:async()=>Response.json({provider:'tnk',available:false,status:'WAITING_FOR_CONFIGURATION',balancePoints:'0'})});
  await c.load();c.setConsent(true);
  assert.equal(c.state.phase,'waiting');
  assert.equal(c.state.consent,false);
  assert.equal(await c.launch(),false);
  const bad=createGuardianTnkController({requestFor:async()=>ready('2.5')});
  assert.equal(await bad.load(),false);
  assert.equal(bad.state.phase,'error');
});

test('an explicitly unavailable balance is hidden instead of displaying a synthetic zero',async()=>{
  const c=createGuardianTnkController({requestFor:async()=>Response.json({provider:'tnk',available:false,
    status:'WAITING_FOR_CONFIGURATION',balanceStatus:'UNAVAILABLE',balancePoints:'0'})});
  assert.equal(await c.load(),true);
  assert.equal(c.state.phase,'waiting');
  assert.equal(c.state.balancePoints,null);
});

test('session expiry clears destination, balance, and consent',async()=>{
  let status=200;
  const c=createGuardianTnkController({requestFor:async path=>status!==200?new Response(null,{status}):path.endsWith('/status')?ready('5'):Response.json({url:offer})});
  await c.load();c.setConsent(true);await c.launch();
  status=403;await c.load();
  assert.equal(c.state.phase,'expired');
  assert.equal(c.state.url,null);
  assert.equal(c.state.balancePoints,null);
  assert.equal(c.state.consent,false);
  status=200;await c.load();c.setConsent(true);status=401;await c.launch();
  assert.equal(c.state.phase,'expired');
  assert.equal(c.state.url,null);
});

test('reset rejects late responses and aborts a pending launch',async()=>{
  const waiting=deferred();let signal;
  const c=createGuardianTnkController({requestFor:async(path,options)=>{
    if(path.endsWith('/status'))return ready();
    signal=options.signal;return waiting.promise;
  }});
  await c.load();c.setConsent(true);
  const launching=c.launch();c.reset();
  assert.equal(signal.aborted,true);
  waiting.resolve(Response.json({url:offer}));
  assert.equal(await launching,false);
  assert.equal(c.state.phase,'idle');
  assert.equal(c.state.url,null);
});

test('a failed request or hostile destination never remains clickable',async()=>{
  const c=createGuardianTnkController({requestFor:async path=>path.endsWith('/status')?ready():Response.json({url:'https://evil.invalid/'})});
  await c.load();c.setConsent(true);
  assert.equal(await c.launch(),false);
  assert.equal(c.state.phase,'error');
  assert.equal(c.state.url,null);
  assert.equal(c.state.consent,false);
});
