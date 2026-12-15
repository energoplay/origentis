// Fixed public snippets from Wikimedia projects. See SOURCES-5.md for attribution.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
  const page=await b.newPage();
  const origin='https://energoplay.github.io/origentis/test-sources';
  await page.route(origin,r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto(origin);
  await page.addScriptTag({path:'sources-v11.js'});
  const data=await page.evaluate(async()=>{
   const q=[['ru','попытка реализовать возможности ВикиУчебника для самостоятельного написания учебника'],
     ['be','таксама яна зьяўляецца дзяржаўнай мовай Украіны непрызнанага Прыднястроўя'],
     ['en','Such areas include quantum physics and the exploration']];
   let doc='';
   const windows=q.map(([lang,query])=>{
    doc+=' '.repeat(130);
    const start=doc.length;doc+=query;
    return {start,end:doc.length,lang,query};
   });
   const [sources,c]=await OrigentisSources.discover(windows,true,'deep',doc,()=>[]);
   return {bodies:sources.map(x=>[x.provider,x.title,x.text.length]),coverage:c};
  });
  console.log(JSON.stringify(data));
  assert(data.bodies.some(x=>x[0]==='Викиучебник'));
  assert(data.bodies.some(x=>x[0]==='Викиверситет'));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
