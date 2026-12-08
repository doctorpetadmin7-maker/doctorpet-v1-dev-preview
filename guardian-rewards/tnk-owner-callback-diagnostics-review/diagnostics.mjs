// DEV only. No endpoint, writer, credentials or provider calls.
const BODY_LIMIT=4096;
const long=/^\d{1,19}$/;
const maxLong=9223372036854775807n;
const failure=stage=>Object.freeze({ok:false,stage});
const opaque=/^ow_[a-f0-9]{32}$/;
const noStore={'cache-control':'no-store','content-type':'text/plain; charset=utf-8'};

async function guardedBody(request){
 if(!request.body||request.bodyUsed)throw Error('FORM_BODY');
 const reader=request.body.getReader(), text=new TextDecoder('utf-8',{fatal:true});
 let size=0,body='';
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)return body+text.decode();
   size+=value.byteLength;
   if(size>BODY_LIMIT){void reader.cancel().catch(()=>{});throw Error('FORM_SIZE');}
   body+=text.decode(value,{stream:true});
  }
 }finally{reader.releaseLock();}
}
const safeNumber=(value,positive=false)=>{
 if(!long.test(value))return null;
 const x=BigInt(value);
 return x>maxLong||(positive&&x===0n)?null:x.toString();
};
export async function inspectOwnerTestForm(request){
 if(request?.method!=='POST')return failure('METHOD');
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded')
  return failure('FORM_TYPE');
 let body;
 try{body=await guardedBody(request);}catch{return failure('FORM_BODY');}
 if(/%(?![a-f0-9]{2})/i.test(body))return failure('FORM_ENCODING');
 const p=new URLSearchParams(body);
 const value=(field,max)=>{
  const x=p.getAll(field);
  return x.length===1&&x[0].length>0&&x[0].length<=max&&!/[\x00-\x1f\x7f\ufffd]/.test(x[0])?x[0]:null;
 };
 const subject=value('md_user_nm',256),sequence=value('seq_id',50),check=value('md_chk',32);
 if(subject===null||sequence===null||check===null||
    !/^[\x21-\x7e]{1,50}$/.test(sequence)||!/^[a-f0-9]{32}$/i.test(check))
  return failure('ENVELOPE_FIELDS');
 if(!opaque.test(subject))return failure('SUBJECT_FORMAT');
 const pts=value('pay_pnt',19),campaign=value('app_id',19),paidAt=value('pay_dt',19),amount=value('pay_amt',128);
 if([pts,campaign,paidAt,amount].includes(null)||safeNumber(pts)===null||safeNumber(campaign,true)===null||safeNumber(paidAt,true)===null||
    !/^(\d{1,19})(?:\.0+)?$/.test(amount)||safeNumber(amount.split('.')[0])===null||value('app_nm',120)===null)
  return failure('AWARD_FIELDS');
 const action=value('actn_id',1);
 if(action===null||!/^[01245]$/.test(action))return failure('ACTION_FIELD');
 return {ok:true,stage:'FORM_ACCEPTED'};
}
// Optional adapter wrapper for an isolated configured TEST route. Will not make
// an unbound opaque alias eligible. The existing receiver owns all authorization,
// campaign/amount decisions, idempotence, and any isolated record.
export function createOwnerTestCallbackDiagnostics({mode,isolated,receiveExisting,recordStage}={}){
 if(mode!=='dev-owner-tnk-test'||isolated!==true||typeof receiveExisting!=='function'||typeof recordStage!=='function')
  throw Error('DEV_ONLY');
 return async request=>{
  let parsed;
  try{parsed=await inspectOwnerTestForm(request.clone());}
  catch{parsed=failure('FORM_BODY');}
  const response=await receiveExisting(request);
  // Always preserve canonical status and body. Shape diagnosis never overrides receiver.
  const stage=(!parsed.ok&&response?.status===400)?'SHAPE_'+parsed.stage:
   ({400:'CANONICAL_400',403:'CANONICAL_403',409:'CANONICAL_409',503:'CANONICAL_503',200:'CANONICAL_200'}[response?.status]??'OTHER_STATUS');
  try{await recordStage({stage,status:response?.status});}catch{/* diagnostics do not alter delivery */}
  return response??new Response('UNAVAILABLE',{status:503,headers:noStore});
 };
}
