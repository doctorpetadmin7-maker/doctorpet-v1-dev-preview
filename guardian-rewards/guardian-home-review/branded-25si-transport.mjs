// Off until the branded 25si view is verified, leaving the legacy links intact.
const brand25Host='https://drpet.kr', brand25Clinic='310000001019980001';
const brand25Allowed=new Map([
 ['/api/guardian/intake',['GET']], ['/api/guardian/intake/complete',['POST']], ['/api/direct-care/notice',['GET']],
 ['/api/direct-care/chat/messages',['GET','POST','DELETE']], ['/api/direct-care/chat/pet-cards',['GET','PUT','DELETE']],
 ['/api/direct-care/chat/chat-text',['GET']], ['/api/direct-care/chat/media',['POST']],
 ['/api/direct-care/chat/voice-preview',['POST']], ['/api/direct-care/chat/bookings',['GET','POST','PATCH','DELETE']],
 ['/api/direct-care/chat/news',['GET']],
 ['/api/direct-care/chat/rewards/status',['GET']], ['/api/direct-care/chat/rewards/launch',['POST']]
]);
const brand25ContentHeaders=new Set(['authorization','content-type','x-media-bytes','x-media-id']);
const brand25Lock={'cache-control':'private, no-store',vary:'Origin','x-content-type-options':'nosniff'};
export async function brand25Transport(request,env,dispatch) {
 const u=new URL(request.url), inner=u.pathname.slice('/api/branded-25si'.length);
 const method=request.method==='OPTIONS'?request.headers.get('access-control-request-method'):request.method;
 const isPair=/^\/api\/direct-care\/pair\/(?:start|approve|claim|offer|request|pending|accept|code-start|code-check|code-confirm)$/.test(inner);
 const isMedia=/^\/api\/direct-care\/chat\/media\/[0-9a-f-]{36}$/.test(inner);
 if(env.DP_BRANDED_25SI!=='on'||request.headers.get('origin')!==brand25Host||!(isMedia?['GET']:isPair?['POST']:brand25Allowed.get(inner))?.includes(method))return new Response(null,{status:403,headers:brand25Lock});
 const headers={...brand25Lock,'access-control-allow-origin':brand25Host};
 const isReward=inner.startsWith('/api/direct-care/chat/rewards/');
 const contentHeaders=isReward?new Set(['authorization','content-type','x-drpet-tnk-pilot']):brand25ContentHeaders;
 const q=u.searchParams, chat=inner.includes('/chat/');
 if([...q.keys()].some(key=>!['clinic',...(chat?['room','side',...((inner.endsWith('/news')||inner.endsWith('/bookings')||inner.endsWith('/messages'))?['id','cursor','after']:[])]:[])].includes(key))||q.getAll('clinic').length!==1||q.get('clinic')!==brand25Clinic||
 (chat&&(q.getAll('side').length!==1||q.get('side')!=='guardian'||q.getAll('room').length!==1||!/^pair-[0-9a-f]{32}$/.test(q.get('room')||''))))return new Response(null,{status:400,headers});
 if(request.method==='OPTIONS'){
  const keys=(request.headers.get('access-control-request-headers')||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);
  if(keys.some(x=>!contentHeaders.has(x)))return new Response(null,{status:403,headers});
  return new Response(null,{status:204,headers:{...headers,'access-control-allow-methods':method,'access-control-allow-headers':[...contentHeaders].join(', '),'access-control-max-age':'60'}});
 }
 if(!isPair&&inner!=='/api/direct-care/notice'&&!/^Bearer [a-f0-9]{64}$/.test(request.headers.get('authorization')||''))return new Response(null,{status:401,headers});
 if(isReward&&request.headers.get('x-drpet-tnk-pilot')!=='enrolled')return new Response(null,{status:403,headers});
 const accepted=new Headers({origin:u.origin});
 for(const key of [...contentHeaders,'cf-connecting-ip'])if(request.headers.has(key))accepted.set(key,request.headers.get(key));
 if(inner==='/api/direct-care/notice')accepted.delete('authorization');
 const hasBody=request.body!==null&&method!=='GET';
 u.pathname=inner;
 const result=await dispatch(new Request(u,{method,headers:accepted,...(hasBody?{body:request.body,duplex:'half'}:{}),redirect:'manual'}));
 if(result.status>=300&&result.status<400)return new Response(null,{status:502,headers});
 for(const key of ['content-type','content-length','content-disposition','etag','content-range','accept-ranges'])if(result.headers.has(key))headers[key]=result.headers.get(key);
 return new Response(result.body,{status:result.status,headers});
}
