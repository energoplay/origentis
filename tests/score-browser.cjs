const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {spawn,execFileSync}=require('node:child_process');
const origin='http://127.0.0.1:8769';
const paragraphs=Array.from({length:18},(_,i)=>'экспедиция'+i+' изучила контурзалив'+i+' по маякстанция'+i+' вместе с инженербригада'+i+'; результатмодель'+i+' сравнили с архивантенна'+i+' и спектральныйснимок'+i+'. Морфологиякарта'+i+' показала отражения на экспериментальном стенде.');
const doc=paragraphs.join('\n\n');
const src=[paragraphs.slice(0,9).join('\n\n'),paragraphs.slice(9).join('\n\n')];
const irrelevant='Усадьба находилась возле старого рынка. В зимний сезон деревенский магазин работал только по воскресеньям, когда приезжали торговцы тканями и домашней утварью. '.repeat(3);
const server=spawn('python',['-m','http.server','8769','--bind','127.0.0.1'],{stdio:'ignore'});
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
  const c=await b.newContext({viewport:{width:393,height:860},acceptDownloads:true});
  let kind='irrelevant';
  await c.route('**/*',async r=>{
   const u=new URL(r.request().url());if(u.origin===origin)return r.continue();
   const q=u.searchParams.get('gsrsearch')||'';
   const index=Number(q.match(/(?:экспедиция|контурзалив|маякстанция|инженербригада|результатмодель|архивантенна|спектральныйснимок|морфологиякарта)(\d+)/i)?.[1]||0);
   const id=index>=9?1:0;
   const body=kind==='irrelevant'?irrelevant:kind==='mirror'?doc:src[id];
   return r.fulfill({json:{query:{pages:[{title:'Публичный тестовый материал '+id,fullurl:u.origin+'/wiki/Test_'+id,extract:body}]}},headers:{'access-control-allow-origin':'*'}});
  });
  await c.addInitScript(()=>{
   const f=CanvasRenderingContext2D.prototype.fillText;window._pdfText=[];
   CanvasRenderingContext2D.prototype.fillText=function(t,...a){window._pdfText.push(t);return f.call(this,t,...a)};
  });
  const p=await c.newPage();await p.goto(origin);
  await p.locator('#local-corpus').uncheck();
  await p.locator('#external').check();
  await p.locator('#document').setInputFiles({name:'controlled-long.txt',mimeType:'text/plain',buffer:Buffer.from(doc)});
  const run=async()=>{await p.locator('#run').click();await p.locator('#score-scope').waitFor({timeout:50000});};
  await run();
  assert.match(await p.locator('#score-scope').innerText(),/меньше двух/);
  assert.doesNotMatch(await p.locator('#result').innerText(),/100[,.]?0*\s*%/);
  const event=p.waitForEvent('download');await p.getByRole('button',{name:'Скачать PDF'}).click();const pdf=await event;
  assert.match(execFileSync('pdfinfo',[await pdf.path()],{encoding:'utf8'}),/Pages:\s+1\b/);
  const pdfText=await p.evaluate(()=>window._pdfText.join(' '));
  assert.match(pdfText,/Процент скрыт/);
  assert.doesNotMatch(pdfText,/100[,.]?0*\s*%/);
  kind='mirror';await run();
  assert.match(await p.locator('#score-scope').innerText(),/меньше двух/);
  assert.notEqual(await p.locator('#result').getByText(/Подтверждённых совпадений нет в/).count(),1);
  kind='sufficient';await run();
  assert.match(await p.locator('#score-scope').innerText(),/Ограниченный поиск/);
  assert.ok(await p.locator('#result').getByText('Без найденных совпадений',{exact:true}).isVisible());
  await p.locator('#external').uncheck();
  await p.getByText('Свои источники и конфиденциальность',{exact:true}).click();
  await p.locator('#sources').setInputFiles({name:'manual.txt',mimeType:'text/plain',buffer:Buffer.from(src[0])});
  await run();
  assert.match(await p.locator('#score-scope').innerText(),/Локальное сравнение/);
  console.log('PASS: irrelevant and duplicate texts hide score, confirmed evidence retained, sampled and manual scores labelled, one-page PDF has no deceptive 100%');
 }finally{await b.close();}
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>server.kill());
