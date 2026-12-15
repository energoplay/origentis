// node tests/production.cjs /path/to/assembled-site
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {spawn,execFileSync}=require('node:child_process');
const origin='http://127.0.0.1:8894';
const server=spawn('python',['-m','http.server','8894','--bind','127.0.0.1'],{cwd:process.argv[2],stdio:'ignore'});
(async()=>{
 let b,timer;
 try{
  b=await chromium.launch({args:['--no-sandbox']});
  const p=await b.newPage({viewport:{width:390,height:844}});
  const errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await p.route('**/*',r=>{
   if(new URL(r.request().url()).origin===origin)return r.continue();
   errors.push(r.request().url());return r.abort();
  });
  await p.goto(origin);
  const cdp=await b.newBrowserCDPSession();
  let peak=0;
  async function rss(){
   const {processInfo}=await cdp.send('SystemInfo.getProcessInfo');
   const sizes=execFileSync('ps',['-o','rss=','-p',processInfo.map(x=>x.id).join(',')],{encoding:'utf8'});
   const mib=Math.round(sizes.trim().split(/\s+/).reduce((a,v)=>a+Number(v),0)/1024);
   peak=Math.max(peak,mib);return mib;
  }
  for(const count of (process.argv.length>3?process.argv.slice(3).map(Number):[10,30,50,100])){
  assert.ok(Number.isInteger(count)&&count>0&&count<=100);
  peak=0;
  let bytes=0;
  const response=r=>{bytes+=Number(r.headers()['content-length'])||0};
  p.on('response',response);
  const initial=await rss();
  timer=setInterval(()=>rss().catch(()=>{}),500);
  const result=await p.evaluate(async count=>{
   const pages=Array.from({length:count},(_,i)=>Array.from({length:25},(_,j)=>
    'Research station '+i+' recorded '+(j+1)+' independent measurements of sediment transport near the northern shore during season '+(i*25+j)+'.').join('\n'));
   const form=new FormData();
   form.append('document',new File([pages.join('\n\n')],'study.txt'));
   form.append('sources',new File([pages[Math.floor(count/2)]],'reference.txt'));
   form.append('local_corpus','1');
   const start=performance.now();
   const {id}=await (await OrigentisBrowserApi('/api/check',{method:'POST',body:form})).json();
   for(let i=0;i<600;i++){
    await new Promise(resolve=>setTimeout(resolve,300));
    const job=await (await OrigentisBrowserApi('/api/jobs/'+id)).json();
    if(job.error)throw Error(job.error);
    if(job.result){
     const r=job.result;
     await OrigentisBrowserApi('/api/jobs/'+id,{method:'DELETE'});
     return {version:r.version,words:r.words,chars:r.chars_with_spaces,ms:Math.round(performance.now()-start),
      intact:pages.every(x=>r.document_text.includes(x)),timings:r.timings,sourceCount:r.source_count,
      matches:r.matches.length,styleWindows:r.ai_style.local?.length,status:r.ai_style.detector?.status,warnings:r.warnings};
    }
   }
   throw Error('Timed out');
  },count);
  clearInterval(timer);p.off('response',response);
  console.log(JSON.stringify({count,bytes,initial,peak,...result}));
  assert.deepEqual(errors,[]);
  assert.ok(result.intact&&result.words===count*425&&result.matches&&result.status&&result.styleWindows);
  assert.ok(!result.warnings.some(x=>x.includes('классификацию')));
  }
 }finally{clearInterval(timer);await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
