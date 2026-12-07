import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createIsolatedOwnerTrial} from './owner-tnk-sqlite-dev.mjs';
const config={approved:true,isolated:true,origin:'https://test.invalid',callbackPath:'/internal/tnk-owner-test/fixture',placement:'fixture-owner-placement',guardianPlacement:'fixture-other-placement',officialCampaign:'123456',appKey:'fixture-credential-never-used-externally'};
const subject='ow_'+'a'.repeat(32), alternate='ow_'+'b'.repeat(32), seq='fixture_evt_1', own={actorId:'fixture-owner',roomId:'fixture-room'};
function post(overrides={},sign=true){
 const v={seq_id:seq,pay_pnt:'100',md_user_nm:subject,app_id:config.officialCampaign,pay_dt:'1780000000000',app_nm:'Official fixture only',pay_amt:'1',actn_id:'2',...overrides};
 v.md_chk=sign?createHash('md5').update(config.appKey+v.md_user_nm+v.seq_id).digest('hex'):'0'.repeat(32);
 return new Request(config.origin+config.callbackPath+'?'+new URLSearchParams(v));
}
function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'tnk-owner-db-'));t.after(()=>rmSync(dir,{force:true,recursive:true}));
 const file=join(dir,'isolated.sqlite'),db=new DatabaseSync(file);
 db.exec(readFileSync(new URL('./owner-tnk-sqlite-dev.sql',import.meta.url),'utf8'));
 db.prepare('INSERT INTO owner_trial_subject VALUES(?,?,?,?,1)').run(config.placement,subject,own.roomId,own.actorId);
 db.prepare('INSERT INTO owner_trial_subject VALUES(?,?,?,?,1)').run(config.placement,alternate,'fixture-other-room','fixture-other');
 return {db,file,svc:createIsolatedOwnerTrial({...config,db})};
}
test('valid signed event is credited exactly once and is readable after reopening the on-disk database',async t=>{
 const {db,file,svc}=setup(t);
 assert.equal((await svc.receive(post())).status,200);
 assert.equal((await svc.receive(post())).status,200);
 assert.equal((await svc.receive(post({md_user_nm:alternate}))).status,409);
 db.close();
 const reopen=new DatabaseSync(file);try {const s=createIsolatedOwnerTrial({...config,db:reopen});
 assert.deepEqual({...s.readTrialBalance(own)},{records:1,points:100});
 assert.equal(s.readTrialBalance({...own,actorId:'other'}),null);
 assert.deepEqual({...s.readTrialBalance({actorId:'fixture-other',roomId:'fixture-other-room'})},{records:0,points:0});
 assert.equal((await s.receive(post())).status,200);
 assert.deepEqual({...s.readTrialBalance(own)},{records:1,points:100});}finally{reopen.close();}
});
test('invalid signature, non-test campaign, different award and unregistered subject do not write',async t=>{
 const {db,svc}=setup(t);try{
 for(const req of [post({},false),post({app_id:'123457'}),post({pay_pnt:'1000'}),post({md_user_nm:'ow_'+'c'.repeat(32)})])assert.equal((await svc.receive(req)).status,403);
 const duplicateQ=new Request(post().url+'&seq_id=duplicate');assert.equal((await svc.receive(duplicateQ)).status,403);
 assert.deepEqual({...svc.readTrialBalance(own)},{records:0,points:0});
 }finally{db.close();}
});
test('inactive owner denied and no service starts with shared provider placement',async t=>{
 const {db,svc}=setup(t);try{
 db.prepare('UPDATE owner_trial_subject SET active=0 WHERE subject=?').run(subject);
 assert.equal((await svc.receive(post())).status,403);assert.equal(svc.readTrialBalance(own),null);
 assert.throws(()=>createIsolatedOwnerTrial({...config,placement:config.guardianPlacement,db}),/NOT_CONFIGURED/);
 }finally{db.close();}
});