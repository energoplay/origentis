const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const {spawn,execFileSync}=require('node:child_process');
const origin='http://127.0.0.1:8779',fixture=path.join(__dirname,'.fixtures-process');
execFileSync('python',['tests/process-fixtures.py']);
const expected=JSON.parse(fs.readFileSync(path.join(fixture,'expected.json'),'utf8'));
const server=spawn('python',['-m','http.server','8779','--bind','127.0.0.1'],{stdio:'ignore'});
(async()=>{let b;try{
for(let i=0;i<30;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
b=await chromium.launch({args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:393,height:852},acceptDownloads:true,reducedMotion:'reduce'});
let blocked=0;await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();blocked++;return r.abort('failed')});
const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));
const run=p.locator('#run'),select=p.locator('#document'),progress=p.locator('#check-progress');
const waitReady=()=>p.waitForFunction(()=>!document.getElementById('run').disabled);
const choose=async name=>{await select.setInputFiles(path.join(fixture,name));await waitReady();assert.match(await p.locator('#selection').innerText(),new RegExp(name.replace('.','\\.')));};
const begin=async()=>{await run.click();};
const getResult=async name=>{await p.locator('#result').getByRole('heading',{name,exact:true}).waitFor({timeout:110000});await waitReady();const r=await p.evaluate(async()=>{const id=document.querySelector('#result .result-heading small').textContent.match(/[a-f0-9]{32}/)[0];return (await(await OrigentisBrowserApi('/api/jobs/'+id)).json()).result;});assert.equal(r.name,name);assert.ok(r.document_text);assert.equal(r.version,'origentis-web-5.1.1');assert.ok(r.ai_style.detector.status);assert.ok(!r.ai_style.detector.detail.includes('классификатор недоступен'));assert.ok(Number.isFinite(r.timings?.match_ms));assert.ok(r.matches.every(m=>m.fragment_id&&m.citation_status));return r;};
const stats=r=>{assert.equal(r.words,(r.document_text.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu)||[]).length);assert.equal(r.chars_with_spaces,Array.from(r.document_text).length);assert.equal(r.chars_without_spaces,Array.from(r.document_text).filter(x=>!/\s/u.test(x)).length)};
await p.goto(origin);
await p.locator('.advanced > summary').click();await p.locator('#local-corpus').uncheck();
await p.getByText('Свои источники и конфиденциальность',{exact:true}).click();
await p.locator('#sources').setInputFiles(path.join(fixture,'source.txt'));
await p.locator('#remember-checks').check();
if(process.env.PROCESS_FOCUS!=='network'){
await select.setInputFiles(path.join(fixture,'fake.pdf'));await p.waitForFunction(()=>document.getElementById('status').textContent.includes('Содержимое не соответствует'));assert.ok(await run.isDisabled());
await choose('known.pdf');assert.ok(await p.locator('#remove-file').isVisible());await p.locator('#remove-file').click();assert.ok(await run.isDisabled());
await choose('known.pdf');await begin();
// Duplicate submission guard: public browser API refuses a second active job.
const duplicate=await p.evaluate(async()=>{const f=new FormData();f.append('document',new File(['other text'],'other.txt'));return (await OrigentisBrowserApi('/api/check',{method:'POST',body:f})).status;});
assert.equal(duplicate,409);
await p.locator('#scan-cancel').waitFor();
for(const w of [320,393,768,1440]){await p.setViewportSize({width:w,height:852});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'progress overflow '+w)}
await p.setViewportSize({width:393,height:852});
await p.locator('#scan-cancel').click();await p.getByRole('heading',{name:'Проверка отменена',exact:true}).waitFor();await waitReady();
assert.match(await p.locator('#selection').innerText(),/known.pdf/);
await begin();let r=await getResult('known.pdf');stats(r);assert.equal(r.pages,1);assert.ok(r.matches.length>0);assert.equal(await p.locator('#scan-track').getAttribute('aria-valuenow'),'8');
const dp=p.waitForEvent('download');await p.getByRole('button',{name:'Скачать PDF-отчёт',exact:true}).click();const dl=await dp;assert.equal(fs.readFileSync(await dl.path()).subarray(0,5).toString(),'%PDF-');
console.log('PASS select, signature rejection, removal, double launch guard, cancellation, retry, PDF and download');
await choose('mixed-note.docx');await begin();r=await getResult('mixed-note.docx');stats(r);assert.equal(r.pages,null);for(const line of expected.docx)assert.ok(r.document_text.includes(line),'DOCX missing '+line);assert.ok(r.matches.length>0);console.log('PASS DOCX Cyrillic, table, header, footer, footnote, counts, no false pagination');
await choose('known.odt');await begin();r=await getResult('known.odt');stats(r);assert.ok(r.percent.borrowed>95);console.log('PASS ODT extracted and matched');
await choose('large.pdf');await begin();r=await getResult('large.pdf');stats(r);assert.equal(r.pages,30);for(const line of expected.large)assert.ok(r.document_text.includes(line),'PDF missing '+line);assert.match(await p.locator('#scan-stat-pages').innerText(),/30\s*\/\s*30/);console.log('PASS 30-page PDF, all known lines, exact page count and live stats');
await choose('corrupt.pdf');await begin();await p.getByRole('heading',{name:'Проверка не завершена',exact:true}).waitFor({timeout:60000});await waitReady();assert.match(await p.locator('#status').innerText(),/PDF|поврежд|текст/i);
await choose('empty.txt');await begin();await p.getByRole('heading',{name:'Проверка не завершена',exact:true}).waitFor({timeout:60000});await waitReady();assert.match(await p.locator('#status').innerText(),/текст/i);
console.log('PASS broken and empty documents recover without stuck controls');
}
await p.locator('#external').check();await p.locator('#mode').selectOption('quick');
await choose('network.docx');await begin();const networkResult=await getResult('network.docx');const r=networkResult;assert.ok(r.coverage.windows_total>0,'Expected search windows');assert.ok(blocked>0||r.coverage.providers.some(x=>x.failed>0),'Expected a failed external request');assert.ok(r.matches.length>0);assert.ok(r.coverage.providers.some(x=>x.state==='unavailable'||x.state==='limited'));assert.ok(r.percent);assert.ok(Number.isFinite(r.observed_borrowed));console.log('PASS external network failures retain local matches and do not invent score');
const saved=await p.evaluate(()=>localStorage.getItem('origentis-summary-v1'));assert.ok(saved);assert.ok(!saved.includes('document_text'));assert.ok(!saved.includes(expected.docx[1]));assert.ok(!saved.includes('source_text'));
await p.reload();await p.locator('#recent .history-item').first().waitFor();await p.locator('#recent .history-item').first().click();assert.ok(await p.getByText(/Восстановлена только статистика/).isVisible());assert.ok(!(await p.getByRole('button',{name:'Зарегистрировать и скачать PDF'}).count()));
p.once('dialog',d=>d.accept());await p.locator('#clear-history').click();await p.getByText('Локальная история очищена.',{exact:true}).waitFor({state:'attached'});assert.equal(await p.locator('#recent .history-item').count(),0);
assert.deepEqual(errors,[]);console.log('PASS opt-in history, refresh, no raw text stored, clear and no JS errors');
}finally{if(b)await b.close();server.kill()}})().catch(e=>{console.error(e);process.exitCode=1});
