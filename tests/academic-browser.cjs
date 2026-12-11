'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {spawn,execFileSync}=require('node:child_process');
const origin='http://127.0.0.1:8765';
const setup=spawn('python',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
const bel='Мэта артыкула – выяўленне падабенстваў і адрозненняў у асвятленні НКС у беларускіх і польскіх медыя, што ў перспектыве можа стаць падставай для выпрацоўкі рэкамендацый па стварэнні этычнага кодэксу журналістаў і іншых актараў, якія працуюць з НКС1.';
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
  const c=await b.newContext({viewport:{width:393,height:860},acceptDownloads:true});
  const egress=[];
  await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();egress.push(u.href);return r.abort();});
  const page=await c.newPage();
  await page.goto(origin);
  assert.equal(await page.locator('#external').isChecked(),false);
  await page.locator('#document').setInputFiles({name:'belarus-literature.txt',mimeType:'text/plain',buffer:Buffer.from(bel)});
  await page.locator('#run').click();
  await page.locator('#result').getByText(/Studia Białorutenistyczne.*1 текстов/).waitFor({timeout:55000});
  await page.locator('#result a[href="https://journals.umcs.pl/sb/article/view/17257"]').first().waitFor();
  assert.equal(egress.length,0);
  let promise=page.waitForEvent('download'); await page.getByRole('button',{name:'Скачать PDF'}).click(); const pdf=await promise;
  const info=execFileSync('pdfinfo',[await pdf.path()],{encoding:'utf8'});
  assert.match(info,/Pages:\s+1\b/);assert.match(info,/A4/);
  console.log('PASS: offline Belarusian academic evidence in app, one-page PDF.');
 }finally{await b.close();}
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>setup.kill());
