const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn,execFileSync}=require('node:child_process'),{chromium}=require('playwright'),{createHash}=require('node:crypto');
const origin='http://127.0.0.1:8782',fixture=path.join(__dirname,'.fixtures-stage4'),out='examples/stage4',hash=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});execFileSync('python',['tests/stage4-fixtures.py']);execFileSync('python',['tests/process-fixtures.py']);
const meta=JSON.parse(fs.readFileSync(path.join(fixture,'meta.json'),'utf8')),server=spawn('python',['-m','http.server','8782','--bind','127.0.0.1'],{stdio:'ignore'});
(async()=>{let b;try{for(let i=0;i<30;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
 b=await chromium.launch({args:['--no-sandbox']});const ctx=await b.newContext({viewport:{width:1440,height:1000},acceptDownloads:true,reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[];
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());p.on('pageerror',e=>errors.push(String(e)));
 await p.goto(origin);await p.locator('.advanced > summary').click();await p.getByText('Свои источники и конфиденциальность',{exact:true}).click();
 await p.locator('#sources').setInputFiles(path.join(fixture,'source.txt'));
 const run=async(name,folder=fixture)=>{await p.locator('#document').setInputFiles(name===meta.long?{name,mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:fs.readFileSync(path.join(folder,'long.docx'))}:path.join(folder,name));await p.waitForFunction(()=>!document.getElementById('run').disabled);await p.locator('#run').click();await p.locator('#result').getByRole('heading',{name,exact:true}).waitFor({timeout:110000});await p.waitForFunction(()=>!document.getElementById('run').disabled);return p.evaluate(async()=>{const id=document.querySelector('#result .result-heading small').textContent.match(/[a-f0-9]{32}/)[0];return (await(await OrigentisBrowserApi('/api/jobs/'+id)).json()).result;});};
 const exportFile=async(name,button)=>{const wait=p.waitForEvent('download',{timeout:45000});await button.click();const d=await wait;const bytes=fs.readFileSync(await d.path());assert.equal(bytes.subarray(0,5).toString(),'%PDF-');fs.writeFileSync(name,bytes);return bytes;};
 const build=async(r,kind,file)=>{const bytes=await p.evaluate(async({r,kind})=>{const blob=await OrigentisReport.generate(r,kind);return Array.from(new Uint8Array(await blob.arrayBuffer()));},{r,kind});fs.writeFileSync(file,Buffer.from(bytes));};
 const r=await run(meta.demo);assert.ok(r.percent);assert.ok(r.matches.length>0);assert.ok(r.matches.some(m=>m.source_url===meta.url),'Expected actual linked corpus match');assert.ok(r.ai_style.state==='indicators');
 const overview=p.locator('#result-tab-0-panel');assert.match(await overview.innerText(),/Без совпадений/);
 const short=await exportFile('/tmp/stage4-actual.pdf',p.getByRole('button',{name:'Скачать PDF-отчёт',exact:true}));
 await p.getByRole('button',{name:'Предпросмотр',exact:true}).click();
 const dialog=p.locator('.res-preview');await dialog.getByText('Предпросмотр фактически созданного PDF.').waitFor({timeout:45000});assert.ok(await dialog.locator('canvas').evaluate(e=>e.width>100));
 const repeat=await exportFile('/tmp/stage4-preview.pdf',dialog.getByRole('button',{name:'Скачать PDF',exact:true}));assert.equal(hash(short),hash(repeat));
 await dialog.getByLabel('Вид отчёта').selectOption('extended');await dialog.getByText('Предпросмотр фактически созданного PDF.').waitFor({timeout:45000});
 await dialog.getByRole('button',{name:'Следующая страница'}).click();await dialog.getByText(/^2 \/ \d+$/).waitFor();
 const extended=await exportFile('/tmp/stage4-actual-extended.pdf',dialog.getByRole('button',{name:'Скачать PDF',exact:true}));assert.ok(extended.length>10000);await dialog.getByRole('button',{name:'Закрыть'}).click();
 const result=p.locator('.results-workspace');await result.screenshot({path:out+'/results-desktop.png',animations:'disabled'});
 await p.getByRole('tab',{name:'Заимствования'}).click();await p.locator('.res-mark').first().click();assert.ok(await p.locator('.res-inspector .res-pair').isVisible());await p.getByLabel('Фильтр совпадений').selectOption('exact');assert.ok(await p.locator('.res-mark.exact').count());
 await p.getByRole('tab',{name:'Источники'}).click();assert.ok(await p.locator('.res-source-row').count());await p.getByLabel('Сортировка источников').selectOption('type');await p.locator('.res-source-row button').first().click();assert.equal(await p.getByRole('tab',{name:'Заимствования'}).getAttribute('aria-selected'),'true');
 for(const w of [320,393,768,1440]){await p.setViewportSize({width:w,height:900});for(const name of ['Общие результаты','Заимствования','Источники','Анализ ИИ','Документ']){await p.getByRole('tab',{name,exact:true}).click();await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'overflow '+w+' '+name);}}
 await p.setViewportSize({width:393,height:852});await p.getByRole('tab',{name:'Общие результаты'}).click();await result.screenshot({path:out+'/results-mobile.png',animations:'disabled'});
 await build({...r,demonstration:true},'brief',out+'/brief.pdf');await build({...r,demonstration:true},'extended',out+'/extended.pdf');fs.writeFileSync('/tmp/stage4-data.json',JSON.stringify(r));
 console.log('PASS actual demo check, tabs, evidence, source drill-down, mobile, preview, same bytes and extended download');
 if(process.env.STAGE4_FOCUS!=='layout'){
 const long=await run(meta.long);await build(long,'brief','/tmp/stage4-long.pdf');
 await p.locator('#local-corpus').uncheck();const negative=await run('original.docx');assert.equal(negative.matches.length,0);await build(negative,'brief','/tmp/stage4-negative.pdf');
 const large=await run('large.pdf',path.join(__dirname,'.fixtures-process'));assert.equal(large.pages,30);await build(large,'brief','/tmp/stage4-large.pdf');
 await p.locator('#external').check();await p.locator('#mode').selectOption('quick');const partial=await run('network.docx',path.join(__dirname,'.fixtures-process'));assert.equal(partial.percent,null);await build(partial,'brief','/tmp/stage4-partial.pdf');}
 assert.deepEqual(errors,[]);console.log(process.env.STAGE4_FOCUS==='layout'?'PASS focused layout, no JS errors':'PASS long file name, negative, 30-page PDF, unavailable network, no JS errors');
 }finally{if(b)await b.close();server.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
