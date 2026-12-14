const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const port=Number(process.env.SEM_TEST_PORT||8765);
const origin='http://127.0.0.1:'+port;
const first='After the sprinkler failed in April, the archivists moved the surviving folios from the damp basement into a ventilated room on the second floor.';
const tr='Пасля паломкі распырсквальніка ў красавіку архівісты перанеслі ацалелыя рукапісы з вільготнага склепа ў вентыляванае памяшканне на другім паверсе.';
const ru='Из-за поломки разбрызгивателя в апреле сотрудники архива перенесли уцелевшие рукописи из сырого подвала в проветриваемое помещение на втором этаже.';
const para='A malfunction in the fire suppression system during April forced the staff to take the intact manuscript volumes upstairs, to an airy second-floor room away from the moist cellar.';
const en2='During the flood of 2017, engineers closed the bridge in Brest after finding cracks in three concrete supports, and reopened it after repairs in 2019.';
const be2='Падчас паводкі ў 2017 годзе інжынеры закрылі мост у Брэсце пасля выяўлення расколін у трох бетонных апорах і адкрылі яго пасля рамонту ў 2019 годзе.';
const distractor='The museum staff requested archival supplies and donated manuscripts so the visitors could learn about the history of the village in the basement exhibit.';
const modelDir=process.env.SEM_MODEL_DIR;
const fixtureCreated=Boolean(modelDir&&!fs.existsSync('.test-model'));
if(fixtureCreated)fs.symlinkSync(require('node:path').resolve(modelDir),'.test-model','dir');
const server=`from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
class Handler(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Access-Control-Allow-Origin','*')
  super().end_headers()
ThreadingHTTPServer(('127.0.0.1',${port}),Handler).serve_forever()`;
const setup=spawn('python',['-c',server],{stdio:'ignore'});
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const c=await b.newContext({viewport:{width:393,height:860}});
  const egress=[];let assetsOffline=false;
  await c.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.origin===origin)return r.continue();
   egress.push([u.href,r.request().method(),r.request().postData()]);
   if(assetsOffline)return r.fulfill({status:503,headers:{'access-control-allow-origin':'*'}});
   if(!modelDir)return r.continue();
   const hf=u.hostname==='huggingface.co'&&u.pathname.startsWith('/Xenova/multilingual-e5-small/resolve/');
   const cdn=u.hostname==='cdn.jsdelivr.net';
   if(hf||cdn){
    const rel=hf?u.pathname.split('/').slice(5).join('/'):u.pathname.includes('onnxruntime-web')?'wasm/'+u.pathname.split('/').at(-1):'transformers.min.js';
    const file=modelDir+'/'+rel;
    if(!fs.existsSync(file))return r.fulfill({status:404});
    const type=file.endsWith('.json')?'application/json':file.endsWith('.js')?'text/javascript':file.endsWith('.wasm')?'application/wasm':'application/octet-stream';
    if(file.endsWith('.onnx')||file.endsWith('.wasm'))return r.fulfill({status:302,headers:{location:origin+'/.test-model/'+rel,'access-control-allow-origin':'*'}});
    return r.fulfill({path:file,contentType:type,headers:{'access-control-allow-origin':'*'}});
   }
   return r.fulfill({status:400});
  });
  const page=await c.newPage();
  page.on('requestfailed',r=>console.log('FAILED',r.url(),r.failure()?.errorText));
  page.on('console',m=>{if(m.type()==='warning'||m.type()==='error')console.log(m.type()+': '+m.text());});
  await page.goto(origin);
  const started=Date.now();
  const {results:ret,stages}=await page.evaluate(async ({first,tr,ru,para,distractor,en2,be2})=>{
    const w=new Worker('./semantic-worker.mjs',{type:'module'});
    return new Promise((resolve,reject)=>{
     const timeout=setTimeout(()=>{w.terminate();reject(new Error('worker timeout'));},100000);
     const results=[], stages=[], payloads=[
      {document:{text:en2},sources:[{text:be2,title:'BY'},{text:distractor,title:'D'}]},
      {document:{text:ru},sources:[{text:tr,title:'BY'},{text:distractor,title:'D'}]},
      {document:{text:first},sources:[{text:para,title:'EN'},{text:distractor,title:'D'}]},
      {document:{text:first},sources:[{text:distractor,title:'D'}]}
     ];
     let i=0;
     function send(){if(i>=payloads.length){clearTimeout(timeout);w.terminate();resolve({results,stages});return;}w.postMessage({...payloads[i],matches:[],mode:'standard'});}
     w.onmessage=e=>{if(e.data.state==='progress'){stages.push(e.data.stage);return;}results.push(e.data);i++;send();};
     w.onerror=e=>reject(new Error(e.message));
     send();
    });
  },{first,tr,ru,para,distractor,en2,be2});
  console.log('Elapsed',Date.now()-started,'ms',JSON.stringify(ret.map(x=>[x.state,x.rows.map(y=>[y.source_title,y.kind,y.similarity])])));
  console.log('assets',egress.map(x=>x[0]));
  assert.equal(ret[0].rows[0]?.kind,'possible_translation');
  assert.equal(ret[1].rows[0]?.source_title,'BY');
  assert.equal(ret[2].rows[0]?.kind,'semantic_candidate');
  assert.equal(ret[3].rows.length,0);
  assert.ok(egress.length>0&&egress.every(([url,m,body])=>m==='GET'&&!body&&!/sprinkler|рукапісы|подвала/i.test(decodeURIComponent(url))));
  console.log('PASS real model translation/paraphrase/negative control and only GET model asset traffic');
  assert.ok(stages.some(x=>/Загрузка весов модели: \d+ из 113 МиБ/.test(x)),JSON.stringify(stages));
  assert.ok(stages.some(x=>/фрагментов: \d+ из/.test(x)),JSON.stringify(stages));
  const before=egress.length;
  assetsOffline=true;
  await page.locator('.advanced > summary').click();
  await page.locator('#local-corpus').uncheck();
  async function check(expected){
   const old=await page.locator('#result .result-heading small').allTextContents();
   await page.locator('#run').click();
   await page.waitForFunction(old=>{
    const current=document.querySelector('#result .result-heading small')?.textContent;
    return current&&current!==old[0]&&!document.querySelector('#run').disabled;
   },old,{timeout:150000});
   const result=await page.evaluate(async()=>{
    const id=document.querySelector('#result .result-heading small').textContent.match(/[a-f0-9]{32}/)[0];
    return (await(await OrigentisBrowserApi('/api/jobs/'+id)).json()).result;
   });
   assert.equal(result.coverage.semantic_state,expected);
   if(expected==='active')assert.ok(result.suspicions.some(x=>x.kind==='possible_translation'));
   return result.percent;
  }
  await page.locator('#document').setInputFiles({name:'ru.txt',mimeType:'text/plain',buffer:Buffer.from(ru)});
  await page.locator('#sources').setInputFiles({name:'be-source.txt',mimeType:'text/plain',buffer:Buffer.from(tr)});
  const metrics=await check('disabled');
  assert.equal(egress.length,before);
  await page.locator('#local-semantic').check();
  assert.deepEqual(await check('active'),metrics);
  assert.equal(egress.length,before,'all pinned files, including WASM and JS, should be available on the second run');
  console.log('PASS warm run made zero model requests and preserved report percentages');
  await page.evaluate(async()=>{for(const k of await caches.keys())await caches.delete(k);});
  assert.deepEqual(await check('unavailable'),metrics);
  console.log('PASS browser fallback preserves base report if cache and model server are unavailable');
 }finally{await b.close();}
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>{setup.kill();if(fixtureCreated)fs.unlinkSync('.test-model');});
