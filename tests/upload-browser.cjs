const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright'),{spawn,execFileSync}=require('node:child_process');
const origin='http://127.0.0.1:8784',fixture=path.join(__dirname,'.fixtures-process');
execFileSync('python',['tests/process-fixtures.py']);const server=spawn('python',['-m','http.server','8784','--bind','127.0.0.1'],{stdio:'ignore'});
(async()=>{let b;try{
for(let i=0;i<30;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
b=await chromium.launch({args:['--no-sandbox']});const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'}),errors=[];
p.on('pageerror',e=>errors.push(String(e)));await p.goto(origin);
const run=p.locator('#run'),input=p.locator('#document'),card=p.locator('#file-card');
assert.ok(await run.isDisabled());assert.ok(await p.locator('#external').isVisible());assert.equal(await p.locator('#mode').inputValue(),'standard');assert.ok(await p.locator('#local-corpus').isChecked());assert.ok(await p.locator('#scan-ocr').isChecked());assert.ok(!(await p.locator('#external').isChecked()));
async function geometry(){await p.evaluate(()=>scrollTo(0,0));await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const g=await p.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth,bottom:document.getElementById('run').getBoundingClientRect().bottom,h:innerHeight}));assert.ok(g.scroll<=g.w+1,JSON.stringify(g));assert.ok(g.bottom<=g.h,JSON.stringify(g));}
for(const w of [360,390,430,768,1024,1440,1920]){await p.setViewportSize({width:w,height:w<=430?844:900});await geometry();}
await p.setViewportSize({width:390,height:844});const chooser=p.waitForEvent('filechooser');await p.getByRole('button',{name:'Выбрать файл',exact:true}).click();await(await chooser).setFiles(path.join(fixture,'known.pdf'));await p.waitForFunction(()=>!document.getElementById('run').disabled);assert.ok(await card.isVisible());assert.equal(await p.locator('#file-name').innerText(),'known.pdf');assert.match(await p.locator('#file-size').innerText(),/PDF/);await geometry();
const replacement=p.waitForEvent('filechooser');await p.getByRole('button',{name:'Заменить',exact:true}).click();await(await replacement).setFiles(path.join(fixture,'mixed-note.docx'));await p.waitForFunction(()=>!document.getElementById('run').disabled);assert.equal(await p.locator('#file-name').innerText(),'mixed-note.docx');
await input.setInputFiles(path.join(fixture,'fake.pdf'));await p.waitForFunction(()=>document.getElementById('status').textContent.includes('Предыдущий файл сохранён'));assert.equal(await p.locator('#file-name').innerText(),'mixed-note.docx');assert.ok(await run.isEnabled());
await p.locator('#remove-file').click();assert.ok(await run.isDisabled());assert.ok(await card.isHidden());assert.ok(await p.locator('#choose-file').evaluate(e=>e===document.activeElement));
const bytes=Array.from(fs.readFileSync(path.join(fixture,'known.pdf')));await p.evaluate(bytes=>{const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(bytes)],'known.pdf',{type:'application/pdf'}));const drop=document.getElementById('drop');drop.dispatchEvent(new DragEvent('dragenter',{dataTransfer:dt,bubbles:true,cancelable:true}));if(!drop.classList.contains('active'))throw Error('drag not active');drop.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));},bytes);await p.waitForFunction(()=>!document.getElementById('run').disabled);assert.equal(await p.locator('#file-name').innerText(),'known.pdf');
await p.locator('.advanced > summary').click();await p.locator('#local-corpus').uncheck();await p.locator('#external').check();assert.match(await p.locator('#upload-privacy-note').innerText(),/Разрешён/);await p.locator('#external').uncheck();await p.locator('.advanced > summary').click();
for(const name of ['known.pdf','mixed-note.docx']){
 if(name!=='known.pdf'){await input.setInputFiles(path.join(fixture,name));await p.waitForFunction(()=>!document.getElementById('run').disabled);}
 await run.click();await p.locator('#result').getByRole('heading',{name,exact:true}).waitFor({timeout:110000});await p.waitForFunction(()=>!document.getElementById('run').disabled);assert.equal(await p.locator('#file-name').innerText(),name);
}
assert.deepEqual(errors,[]);console.log('PASS upload: seven widths, first-screen CTA, default options, picker, PDF/DOCX replacement, invalid replacement preserves file, removal, drag/drop, consent, two actual analyses, no JS errors');
}finally{if(b)await b.close();server.kill()}})().catch(e=>{console.error(e);process.exitCode=1});
