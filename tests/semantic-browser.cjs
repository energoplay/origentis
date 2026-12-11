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
if(modelDir&&!fs.existsSync('.test-model'))fs.symlinkSync(modelDir,'.test-model','dir');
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
  const egress=[];
  await c.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.origin===origin)return r.continue();
   egress.push([u.href,r.request().method(),r.request().postData()]);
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
  const ret=await page.evaluate(async ({first,tr,ru,para,distractor,en2,be2})=>{
    const w=new Worker('./semantic-worker.mjs',{type:'module'});
    return new Promise((resolve,reject)=>{
     const timeout=setTimeout(()=>{w.terminate();reject(new Error('worker timeout'));},100000);
     const results=[], payloads=[
      {document:{text:en2},sources:[{text:be2,title:'BY'},{text:distractor,title:'D'}]},
      {document:{text:ru},sources:[{text:tr,title:'BY'},{text:distractor,title:'D'}]},
      {document:{text:first},sources:[{text:para,title:'EN'},{text:distractor,title:'D'}]},
      {document:{text:first},sources:[{text:distractor,title:'D'}]}
     ];
     let i=0;
     function send(){if(i>=payloads.length){clearTimeout(timeout);w.terminate();resolve(results);return;}w.postMessage({...payloads[i],matches:[],mode:'standard'});}
     w.onmessage=e=>{if(e.data.state==='progress')return;results.push(e.data);i++;send();};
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
  const before=egress.length;
  await page.locator('#local-corpus').uncheck();
  await page.locator('#document').setInputFiles({name:'ru.txt',mimeType:'text/plain',buffer:Buffer.from(ru)});
  await page.locator('#sources').setInputFiles({name:'be-source.txt',mimeType:'text/plain',buffer:Buffer.from(tr)});
  await page.locator('#run').click();
  await page.locator('#result').getByText(/Смысловой и переводной анализ: отключён/).waitFor({timeout:45000});
  const metrics=await page.locator('#result .metrics').first().innerText();
  assert.equal(egress.length,before);
  await page.locator('#local-semantic').check();
  await page.locator('#run').click();
  await page.locator('#result').getByText(/Возможный перевод/).first().waitFor({timeout:110000});
  assert.equal(await page.locator('#result .metrics').first().innerText(),metrics);
  console.log('PASS browser form opt-in; same percentages with and without semantic candidates');
 }finally{await b.close();}
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>setup.kill());
