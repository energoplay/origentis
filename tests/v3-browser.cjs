const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const {createHash}=require('node:crypto');
const {chromium}=require('playwright');const {spawn,execFileSync}=require('node:child_process');
const origin='http://127.0.0.1:8773',fixture=path.join(__dirname,'.fixtures-v3');
execFileSync('python',['tests/v3-fixtures.py']);
const server=spawn('python',['-m','http.server','8773','--bind','127.0.0.1'],{stdio:'ignore'});
(async()=>{let b;try{
 for(let i=0;i<30;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
 b=await chromium.launch({args:['--no-sandbox']});
 const c=await b.newContext({viewport:{width:393,height:852},acceptDownloads:true});const errors=[];
 await c.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await c.newPage();p.on('pageerror',e=>errors.push(String(e)));let registered=null,registeredPdf=null;
 await p.goto(origin);await p.locator('.advanced > summary').click();await p.locator('#local-corpus').uncheck();
 await p.getByText('Свои источники и конфиденциальность',{exact:true}).click();
 await p.locator('#sources').setInputFiles(path.join(fixture,'source.txt'));
 for(const name of ['known.pdf','known.docx','original.docx']){
  await p.locator('#document').setInputFiles(path.join(fixture,name));await p.locator('#run').click();
  await p.locator('#result').getByRole('heading',{name,exact:true}).waitFor({timeout:90000});
  const result=await p.evaluate(async()=>{const id=document.querySelector('#result .result-heading small').textContent.match(/[a-f0-9]{32}/)[0];return (await(await OrigentisBrowserApi('/api/jobs/'+id)).json()).result;});
  assert.equal(result.name,name);assert.ok(result.document_text);
  assert.equal(result.words,(result.document_text.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu)||[]).length);
  assert.equal(result.chars_with_spaces,Array.from(result.document_text).length);
  assert.equal(result.chars_without_spaces,Array.from(result.document_text).filter(x=>!/\s/u.test(x)).length);
  if(name.endsWith('.pdf'))assert.equal(result.pages,1);
  if(name.startsWith('known'))assert.ok(result.matches.length>0,JSON.stringify(result.score));else assert.equal(result.matches.length,0);
  assert.equal(result.ai_style.state,'insufficient');
  const dp=p.waitForEvent('download');await p.getByRole('button',{name:'Скачать PDF-отчёт',exact:true}).click();const d=await dp;const bytes=fs.readFileSync(await d.path());assert.equal(bytes.subarray(0,5).toString(),'%PDF-');assert.match(bytes.toString('latin1'),/\/Count 1/);
  if(name==='known.docx'){
   const api='https://origentis-registry-v3.standoffclon104.workers.dev';
   await c.route(api+'/**',async route=>{const req=route.request(),headers={'access-control-allow-origin':origin,'access-control-allow-methods':'GET, POST, DELETE, OPTIONS','access-control-allow-headers':'content-type'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(req.method()==='POST'){const body=req.postDataJSON();registered={...body,registered_at:new Date().toISOString(),trust:'client-submitted'};return route.fulfill({status:201,headers,json:{id:body.id,registered_at:registered.registered_at}});}
    if(registered&&req.url().endsWith('/reports/'+registered.id)){const {delete_sha256,...publicRow}=registered;return route.fulfill({status:200,headers,json:publicRow});}
    return route.fulfill({status:404,headers,json:{error:'not_found'}});
   });
   await p.addScriptTag({path:require.resolve('jsqr')});
   p.once('dialog',d=>d.accept());const pending=p.waitForEvent('download');await p.getByRole('button',{name:'Зарегистрировать и скачать PDF'}).click();const rd=await pending;registeredPdf=fs.readFileSync(await rd.path());
   assert.equal(createHash('sha256').update(registeredPdf).digest('hex'),registered.pdf_sha256);
   const decoded=await p.evaluate(async base64=>{const api=await import('./pdf.mjs');api.GlobalWorkerOptions.workerSrc=new URL('./pdf.worker.mjs',location.href).href;const pdf=await api.getDocument({data:Uint8Array.from(atob(base64),c=>c.charCodeAt(0)),isEvalSupported:false}).promise;try{const pg=await pdf.getPage(1),vp=pg.getViewport({scale:2.5}),canvas=document.createElement('canvas');canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);const ctx=canvas.getContext('2d');await pg.render({canvasContext:ctx,viewport:vp}).promise;const img=ctx.getImageData(Math.floor((595.28-40-85)*2.5)-3,Math.floor(705*2.5)-3,219,219);return window.jsQR(img.data,img.width,img.height)?.data;}finally{await pdf.destroy();}},registeredPdf.toString('base64'));assert.equal(decoded,origin+'/verify.html?id='+registered.id);
  }
 }
 for(const w of [360,393,768,1280]){await p.setViewportSize({width:w,height:852});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'main overflow '+w);}
 assert.ok(registered&&registeredPdf);
 const verify=await c.newPage();verify.on('pageerror',e=>errors.push(String(e)));
 await verify.goto(origin+'/verify.html?id='+registered.id);await verify.getByText('Запись найдена · PDF ещё не сверён').waitFor();
 await verify.reload();await verify.getByText('Запись найдена · PDF ещё не сверён').waitFor();
 await verify.locator('#verify-file').setInputFiles({name:'registered.pdf',mimeType:'application/pdf',buffer:registeredPdf});
 await verify.getByText('PDF совпадает с зарегистрированной контрольной суммой.',{exact:true}).waitFor();
 await verify.locator('#verify-file').setInputFiles({name:'modified.pdf',mimeType:'application/pdf',buffer:Buffer.concat([registeredPdf,Buffer.from('modified')])});
 await verify.getByText(/PDF не совпадает с зарегистрированной контрольной суммой/).waitFor();
 await verify.close();await p.goto(origin+'/verify.html');assert.ok(await p.getByRole('heading',{name:'Проверить отчёт'}).isVisible());
 for(const w of [360,768,1280]){await p.setViewportSize({width:w,height:852});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'verify overflow '+w);}
 assert.deepEqual(errors,[]);console.log('PASS PDF/DOCX extraction, words/characters, known/negative matches, A4 PDF, mobile widths, verification page');
 }finally{if(b)await b.close();server.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
