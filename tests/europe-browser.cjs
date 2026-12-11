const assert=require('node:assert/strict');
const fs=require('node:fs');
const { chromium }=require('playwright');
const { spawn,execFileSync }=require('node:child_process');
const origin='http://127.0.0.1:8762';
const fixture=process.env.PUBLIC_PMC_XML;
const body=fs.readFileSync(fixture,'utf8');
const parts='In the example, the door threshold was not fixed; if a person kicked the door threshold, the door threshold would move, which indicated that the pilot would be tripped by the door threshold.';
const setup=spawn('python',['-m','http.server','8762','--bind','127.0.0.1'],{stdio:'ignore'});
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
  const c=await b.newContext({viewport:{width:393,height:860},acceptDownloads:true});
  const egress=[];
  await c.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.origin===origin)return r.continue();
    egress.push(u);
    if(u.hostname==='www.ebi.ac.uk')return r.fulfill({json:{resultList:{result:[{pmcid:'PMC7602790'}]}},headers:{'access-control-allow-origin':'*'}});
    if(u.pathname.endsWith('/efetch.fcgi'))return r.fulfill({body,contentType:'text/xml',headers:{'access-control-allow-origin':'*'}});
    if(u.pathname.endsWith('/esearch.fcgi'))return r.fulfill({json:{esearchresult:{idlist:[]}},headers:{'access-control-allow-origin':'*'}});
    return r.fulfill({json:{query:{pages:[]}},headers:{'access-control-allow-origin':'*'}});
  });
  const page=await c.newPage();
  const upload=()=>page.locator('#document').setInputFiles({name:'sample.txt',mimeType:'text/plain',buffer:Buffer.from(parts)});
  await page.goto(origin);
  await page.locator('#local-corpus').uncheck();
  await upload();
  await page.locator('#run').click();
  await page.getByText('Недостаточно данных для процента',{exact:true}).waitFor({timeout:45000});
  assert.equal(egress.length,0);
  await page.locator('#external').check();
  await page.locator('#run').click();
  await page.locator('#result').getByText(/Europe PMC .*1 текстов.*1 кандидатов/).waitFor({timeout:55000});
  await page.locator('#result a[href="https://pmc.ncbi.nlm.nih.gov/articles/PMC7602790/"]').first().waitFor();
  assert.ok(egress.some(x=>x.hostname==='www.ebi.ac.uk'&&x.searchParams.get('query').split('"')[1].split(' ').length<=8));
  let promise=page.waitForEvent('download'); await page.getByRole('button',{name:'Скачать PDF'}).click(); const pdf=await promise;
  const info=execFileSync('pdfinfo',[await pdf.path()],{encoding:'utf8'});
  assert.match(info,/Pages:\s+1\b/);assert.match(info,/A4/);
  console.log('PASS: mobile viewport, no egress without consent, scientific source evidence and one-page A4 PDF');
 }finally{await b.close();}
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>setup.kill());
