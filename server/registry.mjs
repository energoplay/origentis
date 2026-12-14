// Origentis 3.0: immutable, client-submitted report registry.
const hex=/^[a-f0-9]{64}$/, idPattern=/^[a-f0-9]{32}$/;
const str=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const count=v=>v===null||(Number.isSafeInteger(v)&&v>=0&&v<=100000000);
const pct=v=>v===null||(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100);
function validate(m){
 if(!m||typeof m!=='object'||!str(m.name,220)||!str(m.version,64)||!str(m.date,40)||!Number.isFinite(Date.parse(m.date)))return null;
 if(!['pages','words','chars','chars_no_spaces','sources','windows','windows_total'].every(k=>count(m[k])))return null;
 if(!['original','borrowed','observed','ai_index'].every(k=>pct(m[k])))return null;
 if(m.chars!==null&&m.chars_no_spaces!==null&&m.chars_no_spaces>m.chars)return null;
 if(m.windows!==null&&m.windows_total!==null&&m.windows>m.windows_total)return null;
 if(!['indicators','insufficient','unavailable'].includes(m.ai_state)||typeof m.incomplete!=='boolean'||!str(m.scope,450))return null;
 const {name,version,date,pages,words,chars,chars_no_spaces,sources,windows,windows_total,original,borrowed,observed,ai_index,ai_state,incomplete,scope}=m;
 return {name,version,date,pages,words,chars,chars_no_spaces,sources,windows,windows_total,original,borrowed,observed,ai_index,ai_state,incomplete,scope};
}
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
async function readBody(req,limit=8192){
 if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))throw Error('type');
 if(Number(req.headers.get('content-length'))>limit)throw Error('size');
 const reader=req.body?.getReader();if(!reader)throw Error('body');const decoder=new TextDecoder('utf-8',{fatal:true});let s='',n=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>limit){await reader.cancel();throw Error('size')}s+=decoder.decode(value,{stream:true});}s+=decoder.decode();return JSON.parse(s);}finally{reader.releaseLock()}
}
export default {async fetch(req,env){
 const origin=req.headers.get('Origin'),allowed=(env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim());
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Origin'};
 if(origin&&allowed.includes(origin))headers['Access-Control-Allow-Origin']=origin;
 const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
 if(req.method==='OPTIONS'){if(!allowed.includes(origin))return reply(403,{error:'origin'});return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET, POST, DELETE, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600'}})}
 if(origin&&!allowed.includes(origin))return reply(403,{error:'origin'});
 const path=new URL(req.url).pathname;
 if(path==='/health'&&req.method==='GET')return reply(200,{service:'origentis-registry',version:'3.0',trust:'client-submitted'});
 try{
  const ip=req.headers.get('CF-Connecting-IP')||'unknown';
  const limit=await env.RATE.limit({key:ip});if(!limit.success)return reply(429,{error:'rate_limit'});
  if(path==='/reports'&&req.method==='POST'){
   const write=await env.WRITE_RATE.limit({key:ip});if(!write.success)return reply(429,{error:'rate_limit'});
   let b;try{b=await readBody(req)}catch{return reply(400,{error:'invalid_body'})}
   const m=validate(b?.metadata);
   if(!m||!idPattern.test(b?.id||'')||!hex.test(b?.pdf_sha256||'')||!hex.test(b?.delete_sha256||''))return reply(400,{error:'invalid_report'});
   const now=new Date().toISOString(),day=now.slice(0,10)+'T00:00:00.000Z';
   // Atomic INSERT, never replace an existing identifier. Daily write cap.
   const result=await env.DB.prepare('INSERT OR IGNORE INTO reports(id,registered_at,metadata,pdf_sha256,delete_sha256) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM reports WHERE registered_at>=?)<500').bind(b.id,now,JSON.stringify(m),b.pdf_sha256,b.delete_sha256,day).run();
   if(!result.meta.changes){const row=await env.DB.prepare('SELECT id FROM reports WHERE id=?').bind(b.id).first();return reply(row?409:429,{error:row?'already_registered':'daily_limit'})}
   return reply(201,{id:b.id,registered_at:now,trust:'client-submitted'});
  }
  const match=path.match(/^\/reports\/([a-f0-9]{32})$/);
  if(!match)return reply(404,{error:'not_found'});
  const id=match[1];
  if(req.method==='GET'){
   const row=await env.DB.prepare('SELECT id,registered_at,metadata,pdf_sha256,revoked FROM reports WHERE id=?').bind(id).first();
   if(!row)return reply(404,{error:'not_found'});
   if(row.revoked)return reply(410,{error:'revoked'});
   return reply(200,{id:row.id,registered_at:row.registered_at,metadata:JSON.parse(row.metadata),pdf_sha256:row.pdf_sha256,trust:'client-submitted'});
  }
  if(req.method==='DELETE'){
   const write=await env.WRITE_RATE.limit({key:ip});if(!write.success)return reply(429,{error:'rate_limit'});
   let b;try{b=await readBody(req)}catch{return reply(400,{error:'invalid_body'})}
   if(!hex.test(b?.token||''))return reply(400,{error:'invalid_token'});
   const result=await env.DB.prepare("UPDATE reports SET revoked=1,metadata='{}',pdf_sha256='',delete_sha256='' WHERE id=? AND revoked=0 AND delete_sha256=?").bind(id,await hash(b.token)).run();
   return result.meta.changes?reply(200,{revoked:true}):reply(404,{error:'not_found_or_token'});
  }
  return reply(405,{error:'method'});
 }catch{return reply(503,{error:'registry_unavailable'})}
}};
