/** Replay full document uploads through the check form and built-in academic corpus. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const origin='http://127.0.0.1:8768';
const fixtures=process.env.WORK_FIXTURES;
assert.ok(fixtures&&fs.existsSync(join(fixtures,'gold-results.json')), 'Run tests/whole-work.py --out DIRECTORY first');
const server=spawn('python',['-m','http.server','8768','--bind','127.0.0.1'],{stdio:'ignore'});

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined,args:['--no-sandbox']});
 try{
  const c=await browser.newContext({viewport:{width:393,height:860},acceptDownloads:true});
  const requests=[];
  await c.route('**/*',async r=>{
   if(new URL(r.request().url()).origin===origin)return r.continue();
   requests.push(r.request().url());await r.abort();
  });
  const page=await c.newPage();
  const observations={};
  await page.goto(origin);
  const names=['sparse-24.pdf','six-source-mosaic.docx','valid-citations.pdf','valid-citations.docx','wrong-citations.pdf','wrong-citations.docx'];
  for(const name of names){
   await page.locator('#document').setInputFiles(join(fixtures,name));
   await page.locator('#mode').selectOption('deep');
   await page.locator('#run').click();
   await page.locator('#result').getByRole('heading',{name,exact:true}).waitFor({timeout:65000});
   const result=await page.evaluate(async()=>{
    const id=document.querySelector('#result .result-heading small').textContent.match(/[a-f0-9]{32}/)[0];
    const response=await window.OrigentisBrowserApi('/api/jobs/'+id);
    return (await response.json()).result;
   });
   assert.equal(result.name,name);
   assert.equal(result.percent,null,'Offline default corpus should not imply a general score');
   assert.equal(result.score.reason,'local_index_only');
   assert.ok(result.matches.length>0,name+' has no confirmed match');
   const pageList=[...new Set(result.matches.map(m=>m.page).filter(Number.isInteger))].sort((a,b)=>a-b);
   observations[name]={pages:result.pages,evidence_pages:pageList,source_count:result.source_count,counts:result.counts};
   if(name==='sparse-24.pdf'){
    assert.equal(result.pages,24);
    assert.deepEqual(pageList,[2,12,23]);
    const d=page.waitForEvent('download');await page.getByRole('button',{name:'Скачать PDF'}).click();await d;
   }
   if(name==='six-source-mosaic.docx')assert.equal(new Set(result.matches.map(m=>m.source_url)).size,6);
   if(name.startsWith('wrong-citations'))assert.equal(result.counts.quoted,0);
   if(name.startsWith('valid-citations'))assert.ok(result.counts.quoted>=1080,JSON.stringify(result.counts));
  }
  assert.deepEqual(requests,[]);
  fs.writeFileSync(join(fixtures,'browser-observations.json'),JSON.stringify(observations,null,2));
  console.log(JSON.stringify({egress:requests.length,...observations},null,2));
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>server.kill());
