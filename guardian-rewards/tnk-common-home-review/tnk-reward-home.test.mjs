import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getTnkRewardHomeView,mountTnkRewardHome} from './tnk-reward-home.mjs';
const base={mode:'dev-review',page:'home',signedIn:true,role:'hospital'};
const response={role:'hospital',ownScopeVerified:true,balanceSource:'awarded-ledger',balanceState:'available',awardedPoints:0,testPoints:100,payoutEnabled:false};
test('all four post-login role homes have disabled cards; not on conversation or production',()=>{
 for(const role of ['hospital','vet','enterprise','guardian']){
  assert.equal(getTnkRewardHomeView({...base,role}).entryHref,null);
  assert.equal(getTnkRewardHomeView({...base,role,page:'chat'}),null);
 }
 assert.equal(getTnkRewardHomeView({...base,mode:'production'}),null);
 assert.equal(getTnkRewardHomeView({...base,signedIn:false}),null);
});
test('shows only a server-verified awarded balance; zero can be real, test balance never is',()=>{
 const view=serverStatus=>getTnkRewardHomeView({...base,serverStatus});
 assert.equal(view(response).balanceText,'0P');
 assert.equal(view({...response,awardedPoints:3100}).balanceText,'3,100P');
 for(const x of [{...response,awardedPoints:undefined},{...response,role:'guardian'},{...response,balanceSource:'test-ledger'},{...response,ownScopeVerified:false}]){
  assert.equal(view(x).balanceText,'잔액을 확인할 수 없습니다.');
 }
});
test('only approved server TEST against fixed local path opens, never externally',()=>{
 const status={...response,mode:'TEST',testEntryEnabled:true};
 const entry=(serverStatus,devEntry)=>getTnkRewardHomeView({...base,serverStatus,devEntry}).entryHref;
 assert.equal(entry(status,'/rewards/tnk/dev-start'),'/rewards/tnk/dev-start');
 for(const bad of ['https://example.invalid','//bad.invalid','/rewards/tnk/dev-start?secret=1','/jobs/'])assert.equal(entry(status,bad),null);
 assert.equal(entry({...status,mode:'LIVE'},'/rewards/tnk/dev-start'),null);
 assert.equal(entry({...status,payoutEnabled:true},'/rewards/tnk/dev-start'),null);
});
test('mount reuses component slot on refresh and removes it when leaving home',()=>{
 let current=null;
 function node(tag){
  return {tag,textContent:'',children:[],attrs:{},setAttribute(k,v){this.attrs[k]=v;},appendChild(x){this.children.push(x);},
  replaceWith(x){current=x;},remove(){current=null;}};
 }
 const container={ownerDocument:{createElement:node},querySelector:()=>current,appendChild(x){current=x;}};
 assert.equal(mountTnkRewardHome(container,base),true);
 assert.equal(current.children.find(x=>x.tag==='button').disabled,true);
 const old=current;
 assert.equal(mountTnkRewardHome(container,{...base,serverStatus:response}),true);
 assert.notEqual(current,old);
 assert.equal(current.children[1].children[1].textContent,'0P');
 assert.equal(mountTnkRewardHome(container,{...base,page:'chat'}),false);
 assert.equal(current,null);
});
