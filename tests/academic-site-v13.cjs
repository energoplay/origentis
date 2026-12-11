const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const { spawn }=require('node:child_process');
const origin='http://127.0.0.1:8763';
const sample='Мэта артыкула – выяўленне падабенстваў і адрозненняў у асвятленні НКС у беларускіх і польскіх медыя, што ў перспектыве можа стаць падставай для выпрацоўкі рэкамендацый па стварэнні этычнага кодэксу журналістаў і іншых актараў, якія працуюць з НКС1.';
const server=spawn('python',['-m','http.server','8763','--bind','127.0.0.1'],{stdio:'ignore'});
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
  const c=await b.newContext({viewport:{width:393,height:860}});
  const egress=[];
  await c.route('**/*',async r=>{
    if(new URL(r.request().url()).origin===origin) return r.continue();
    egress.push(r.request().url());return r.abort();
  });
  const page=await c.newPage();
  await page.goto(origin);
  await page.locator('#document').setInputFiles({name:'belarusian-fixture.txt',mimeType:'text/plain',buffer:Buffer.from(sample)});
  await page.locator('#run').click();
  await page.locator('#result').getByText(/Studia Białorutenistyczne .*1 текстов/).waitFor({timeout:40000});
  assert.equal(egress.length,0);
  assert.ok(await page.locator('#result a[href="https://journals.umcs.pl/sb/article/view/17257"]').count());
  for (const [label,url,copy] of [
    [/Наука и техника.*БНТУ.*1 текстов/,'https://sat.bntu.by/jour/article/view/2953','Ячеистый бетон как негорючий минеральный звуко- и теплоизоляционный, а также конструкционный стеновой материал широко применяется в строительном производстве.'],
    [/Репозиторий БГУ.*1 текстов/,'https://elib.bsu.by/handle/123456789/338808','Graphene- and carbon-based structures attract much attention from researchers due to the strong influence of growth methods on their electrical and other properties.'],
  ]) {
   await page.locator('#document').setInputFiles({name:'university-publication.txt',mimeType:'text/plain',buffer:Buffer.from(copy)});
   await page.locator('#run').click();
   await page.locator('#result').getByText(label).waitFor({timeout:40000});
   assert.ok(await page.locator('#result a[href="'+url+'"]').count());
  }
  assert.equal(egress.length,0);
  console.log('PASS: direct provider evidence for UMCS + BNTU + BSU in mobile browser; zero third-party requests.');
 }finally{await b.close();}
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>server.kill());
