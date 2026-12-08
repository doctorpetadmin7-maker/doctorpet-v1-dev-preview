// Local isolated QA only. Never mount in the Worker or point at production.
import {DatabaseSync} from 'node:sqlite';
const encode=row=>JSON.stringify(row,(_k,v)=>typeof v==='bigint'?{_points:v.toString()}:v);
const decode=json=>JSON.parse(json,(_k,v)=>v&&typeof v==='object'&&Object.keys(v).length===1&&typeof v._points==='string'?BigInt(v._points):v);

export function openSqliteAccountingReviewStore({mode,filename}={}){
  if(mode!=='isolated-dev' || typeof filename!=='string' || !filename.endsWith('.qa.sqlite'))throw Error('ISOLATED_DEV_FILE_REQUIRED');
  const db=new DatabaseSync(filename,{enableForeignKeyConstraints:true});
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS completion_plans(id TEXT PRIMARY KEY, snapshot TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS confirmed_completions(
      provider TEXT NOT NULL, placement TEXT NOT NULL, tx TEXT NOT NULL,
      plan_id TEXT NOT NULL UNIQUE REFERENCES completion_plans(id), snapshot TEXT NOT NULL,
      role TEXT NOT NULL, actor_id TEXT NOT NULL, room_id TEXT NOT NULL, linked_hospital_room TEXT,
      PRIMARY KEY(provider,placement,tx));
    CREATE TABLE IF NOT EXISTS direct_referral_projection(
      provider TEXT NOT NULL, placement TEXT NOT NULL, tx TEXT NOT NULL, snapshot TEXT NOT NULL, room_id TEXT NOT NULL,
      PRIMARY KEY(provider,placement,tx),
      FOREIGN KEY(provider,placement,tx) REFERENCES confirmed_completions(provider,placement,tx));
    CREATE INDEX IF NOT EXISTS own_room_projection ON confirmed_completions(role,actor_id,room_id);
    CREATE INDEX IF NOT EXISTS guardian_room_projection ON confirmed_completions(linked_hospital_room);
    CREATE INDEX IF NOT EXISTS referral_room_projection ON direct_referral_projection(room_id);`);
  return Object.freeze({
    getPlan(id){const r=db.prepare('SELECT snapshot FROM completion_plans WHERE id=?').get(id);return r?decode(r.snapshot):null;},
    reservePlan(plan){return db.prepare('INSERT OR IGNORE INTO completion_plans VALUES (?,?)').run(plan.id,encode(plan)).changes===1;},
    record(row,referral,equals){
      db.exec('BEGIN IMMEDIATE');
      try{
        const fields=[row.provider,row.placement,row.transactionId];
        const prior=db.prepare('SELECT snapshot FROM confirmed_completions WHERE provider=? AND placement=? AND tx=?').get(...fields);
        let result;
        if(prior)result=equals(decode(prior.snapshot),row)?'DUPLICATE':'CONFLICT';
        else if(db.prepare('SELECT 1 FROM confirmed_completions WHERE plan_id=?').get(row.planId))result='CONFLICT';
        else{
          db.prepare('INSERT INTO confirmed_completions VALUES (?,?,?,?,?,?,?,?,?)').run(...fields,row.planId,encode(row),row.scope.role,row.scope.actorId,row.scope.roomId,row.linkedHospitalRoomId);
          if(referral)db.prepare('INSERT INTO direct_referral_projection VALUES (?,?,?,?,?)').run(...fields,encode(referral),referral.roomId);
          result='DEV_RECORDED';
        }
        db.exec('COMMIT');return result;
      }catch(error){db.exec('ROLLBACK');throw error;}
    },
    snapshot({scope,includeFinancial}){
      db.exec('BEGIN');
      try {
        const rows=db.prepare('SELECT snapshot FROM confirmed_completions WHERE (role=? AND actor_id=? AND room_id=?) OR (?=1 AND linked_hospital_room=?)')
          .all(scope.role,scope.actorId,scope.roomId,includeFinancial?1:0,scope.roomId).map(r=>decode(r.snapshot));
        const referrals=includeFinancial?db.prepare('SELECT snapshot FROM direct_referral_projection WHERE room_id=?')
          .all(scope.roomId).map(r=>decode(r.snapshot)):[];
        db.exec('COMMIT');return {rows,referrals};
      } catch(error){db.exec('ROLLBACK');throw error;}
    },
    close(){db.close();}
  });
}
