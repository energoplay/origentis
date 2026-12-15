const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {spawn,execFileSync}=require('node:child_process');
const origin='http://127.0.0.1:8769';
const source=require('../public-corpus.json').items.find(x=>x.lang==='be');
const copy=source.text.split(/\s+/).slice(20,103).join(' ');
const own='The workshop opened beside a reclaimed tram depot. Seven volunteers assembled the copper frames before a sudden thunderstorm cut power to the building.';
const other='Мастера привезли набор гаечных ключей и проверили уплотнения под небольшим цилиндром возле складской остановки.';
const server=spawn('python',['-m','http.server','8769','--bind','127.0.0.1'],{stdio:'ignore'});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
  const c=await browser.newContext({viewport:{width:393,height:860},acceptDownloads:true});
  let noMatcher=false;
  await c.route('**/*',r=>!r.request().url().startsWith(origin)||noMatcher&&r.request().url().endsWith('/match.txt')?r.abort():r.continue());
  const page=await c.newPage();
  await page.goto(origin);
  async function check(text,{manual,corpus=false,online=false}={}){
   const r=await page.evaluate(async({text,manual,corpus,online})=>{
    const f=new FormData();
    f.append('document',new File([text],'sample.txt'));
    if(manual)f.append('sources',new File([manual],'reference.txt'));
    if(corpus)f.append('local_corpus','1');
    if(online)f.append('allow_external','1');
    const {id}=await (await OrigentisBrowserApi('/api/check',{method:'POST',body:f})).json();
    for(let i=0;i<200;i++){
     await new Promise(resolve=>setTimeout(resolve,200));
     const job=await (await OrigentisBrowserApi('/api/jobs/'+id)).json();
     if(job.error)throw Error(job.error);
     if(job.result)return job.result;
    }
    throw Error('Timed out');
   },{text,manual,corpus,online});
   if(r.percent)assert.equal(Object.values(r.percent).reduce((sum,n)=>sum+Math.round(10*n),0),1000);
   return r;
  }
  const zero=await check(own,{manual:other});
  assert.deepEqual(zero.percent,{original:100,borrowed:0,quoted:0,self:0});
  assert.equal(zero.score.search.state,'local');
  const copied=await check(copy,{corpus:true});
  assert.ok(copied.percent.borrowed>95&&copied.matches.some(m=>m.source_url===source.url));
  const partial=await check(own+'\n\n'+copy,{corpus:true});
  assert.ok(partial.percent.borrowed>0&&partial.percent.original>0);
  const quote=await check(own+'\n\n«'+copy.replace(/[«»]/g,'')+'» [1]\n\nReferences\n[1] '+source.url,{corpus:true});
  assert.ok(quote.percent.quoted>0&&quote.percent.borrowed===0);
  const missing=await check(own);
  assert.equal(missing.percent,null);
  assert.equal(missing.score.reason,'no_sources');
  noMatcher=true;
  const failed=await check(own,{manual:other});
  assert.equal(failed.percent,null);
  assert.equal(failed.score.reason,'matching_failed');
  assert.equal(failed.words,zero.words);
  noMatcher=false;
  const results=[zero,missing,failed];
  for(const [i,r] of results.entries()){
   const bytes=await page.evaluate(async r=>Array.from(new Uint8Array(await (await OrigentisReport.generate(r,'brief')).arrayBuffer())),r);
   const name='/tmp/origentis-score-51-'+i+'.pdf';
   require('node:fs').writeFileSync(name,Buffer.from(bytes));
   assert.match(execFileSync('pdfinfo',[name],{encoding:'utf8'}),/Pages:\s+1\b/);
   const text=execFileSync('pdftotext',['-layout',name,'-'],{encoding:'utf8'});
   assert.doesNotMatch(text,/\b(?:NaN|undefined|null)\b/);
   if(i===0){assert.doesNotMatch(text,/100,0\s*%/);assert.match(text,/\b0,0\s*%/);assert.match(text,/Найдено совпадений/);}
   else assert.match(text,/Нет оценки/);
  }
  console.log('PASS independent text with zero matches, Belarusian Wikipedia copy, partial overlap, linked quote, no source and matcher failure, one-page PDF');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>server.kill());
