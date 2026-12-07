import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOwnRoomRewardStatus} from './own-room-status.mjs';

const actor={personId:'p1',active:true};
const access={roomId:'r1',personId:'p1',kind:'hospital',active:true,verified:true,isOwner:true};
const request={method:'GET',roomId:'r1',request:{}};
function testService(opts={}){
 const scopes=[], reads=[];
 const status=createOwnRoomRewardStatus({mode:'dev-read-only',
 authenticate:async()=>Object.hasOwn(opts,'actor')?opts.actor:actor,
 isAllowedDevActor:async()=>opts.allowed!==false,
 authorizeOwnRoom:async s=>{scopes.push(s);return Object.hasOwn(opts,'scope')?opts.scope:access;},
 readOwnBalance:async s=>{reads.push(s);return Object.hasOwn(opts,'balance')?opts.balance:null;}});
 return {status,reads,scopes};
}
for(const kind of ['hospital','vet','enterprise']){
 test(kind+' returns only own unavailable status with no invented points',async()=>{
  const {status,reads}=testService({scope:{...access,kind}});
  const r=await status({...request,kind:'admin',personId:'wrong'});
  assert.deepEqual(r.body,{state:'not-connected',kind,participationEnabled:false});
  assert.match(r.headers['Cache-Control'],/no-store/);
  assert.deepEqual(reads,[{personId:'p1'}]);
 });
}
test('permits an actually verified zero, never turns on participation',async()=>{
 const {status}=testService({balance:0});
 assert.deepEqual((await status(request)).body,{state:'available',kind:'hospital',points:0,participationEnabled:false});
});
test('denies cross-room, cross-user, unverified, unsupported, ownerless and anonymous before balance read',async()=>{
 for (const opts of [{allowed:false},{scope:{...access,roomId:'r2'}},{scope:{...access,personId:'p2'}},{scope:{...access,active:false}},{scope:{...access,verified:false}},{scope:{...access,kind:'guardian'}},{scope:{...access,isOwner:false}},{actor:null}]){
  const {status,reads}=testService(opts);
  assert.equal((await status(request)).status,opts.actor===null?401:403);
  assert.equal(reads.length,0);
 }
});
test('rejects mutations and fails closed on invalid balance',async()=>{
 const {status}=testService({balance:2.8});
 assert.equal((await status({...request,method:'POST'})).status,405);
 assert.equal((await status(request)).status,503);
 assert.throws(()=>createOwnRoomRewardStatus({mode:'production'}),/CONFIG_REQUIRED/);
});
