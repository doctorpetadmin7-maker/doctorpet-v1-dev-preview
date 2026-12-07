import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createOwnerTnkD1Ledger} from './ledger.mjs';
import {readFileSync} from 'node:fs';
const migration = process.env.OWNER_TNK_TEST_MIGRATION ?? readFileSync(new URL('./0001_owner_tnk_dev.sql',import.meta.url),'utf8');
function fixture(t){
 const sql=new DatabaseSync(':memory:'); t.after(()=>sql.close());sql.exec(migration);
 const db={prepare(q){return {bind(...params){const stmt=sql.prepare(q);return {first(){return stmt.get(...params)??null},run(){return /^SELECT/.test(q)?{results:stmt.all(...params)}:{meta:stmt.run(...params)};}};}};},
 batch(stmts){sql.exec('BEGIN');try{const result=stmts.map(x=>x.run());sql.exec('COMMIT');return result;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 let active=true;
 return {opts:{mode:'dev-owner-tnk-test',db,ownerPlacement:'owner-test',guardianPlacement:'guardian',officialCampaign:'52379',verifiedIsolation:true,
 reauthorizeOwner:s=>active&&s.personId==='person'&&s.hospitalId==='hospital'&&s.roomId==='room'},disable(){active=false;}};
}
const own={placement:'owner-test',personId:'person',hospitalId:'hospital',roomId:'room'};
test('fails closed: no owner-approved campaign, no isolated binding, shared guardian placement',t=>{
 const f=fixture(t);for(const m of [{officialCampaign:null},{verifiedIsolation:false},{ownerPlacement:'GUARDIAN'},{db:{}}])
  assert.throws(()=>createOwnerTnkD1Ledger({...f.opts,...m}),/NOT_READY/);
});
test('opaque participant stable and active server authorization required for receipt lookup',async t=>{
 const f=fixture(t), d=createOwnerTnkD1Ledger(f.opts);
 const [a,b]=await Promise.all([d.getOrCreateOpaqueSubject(own),d.getOrCreateOpaqueSubject(own)]);
 assert.equal(a,b);assert.match(a,/^ow_[a-f0-9]{32}$/);
 assert.equal(await d.getOrCreateOpaqueSubject({...own,placement:'guardian'}),null);
 assert.equal((await d.findEnrolledOwnerSubject({placement:own.placement,subject:a})).roomId,own.roomId);
 f.disable();assert.equal(await d.findEnrolledOwnerSubject({placement:own.placement,subject:a}),null);
});
test('one exact 100P receipt, concurrent duplicate, conflicts rejected against SQL',async t=>{
 const f=fixture(t), d=createOwnerTnkD1Ledger(f.opts),subject=await d.getOrCreateOpaqueSubject(own);
 const receipt={placement:own.placement,subject,campaign:'52379',ownerRoomId:'room',transactionId:'tx-1',points:100};
 for(const m of [{points:1},{campaign:'7'},{ownerRoomId:'other'},{placement:'guardian'}])assert.equal(await d.recordTestReceiptOnce({...receipt,...m}),'conflict');
 assert.deepEqual(await Promise.all([d.recordTestReceiptOnce(receipt),d.recordTestReceiptOnce(receipt)]),['inserted','duplicate']);
 assert.equal(await d.recordTestReceiptOnce({...receipt,transactionId:'tx-2'}),'conflict');
});
