const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn,execFileSync}=require('node:child_process'),{chromium}=require('playwright'),{createHash}=require('node:crypto');
const origin='http://127.0.0.1:8786',fixture=path.join(__dirname,'.fixtures-stage4'),out='examples/brief-v2',hash=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});execFileSync('python',['tests/brief-fixtures.py']);
const meta=JSON.parse(fs.readFileSync(path.join(fixture,'meta.json'),'utf8')),server=spawn('python',['-m','http.server','8786','--bind','127.0.0.1'],{stdio:'ignore'});
(async()=>{let b;try{
for(let i=0;i<30;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
b=await chromium.launch({args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true,reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[];let blocked=0;
await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();blocked++;return r.abort('failed')});p.on('pageerror',e=>errors.push(String(e)));
await p.goto(origin);await p.locator('.advanced > summary').click();await p.getByText('Свои источники и конфиденциальность',{exact:true}).click();
await p.locator('#sources').setInputFiles(path.join(fixture,'source.txt'));
async function run(name,file=name){
 await p.locator('#document').setInputFiles({name,mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:fs.readFileSync(path.join(fixture,file))});
 await p.waitForFunction(()=>!document.getElementById('run').disabled);await p.locator('#run').click();await p.locator('#result').getByRole('heading',{name,exact:true}).waitFor({timeout:110000});await p.waitForFunction(()=>!document.getElementById('run').disabled);
 return p.evaluate(async()=>{const id=document.querySelector('#result .result-heading small').textContent.match(/[a-f0-9]{32}/)[0];return (await(await OrigentisBrowserApi('/api/jobs/'+id)).json()).result;});
}
async function pdf(r,label){
 const result=await p.evaluate(async r=>{const b=await OrigentisReport.generate({...r,demonstration:true},'brief');return Array.from(new Uint8Array(await b.arrayBuffer()));},r);
 const bytes=Buffer.from(result);assert.equal(bytes.subarray(0,5).toString(),'%PDF-');fs.writeFileSync(out+'/'+label+'.pdf',bytes);
 fs.writeFileSync('/tmp/brief-'+label+'.json',JSON.stringify(r));
}
async function download(button){const wait=p.waitForEvent('download',{timeout:45000});await button.click();const d=await wait;assert.ok(Buffer.byteLength(d.suggestedFilename(),'utf8')<=220);return fs.readFileSync(await d.path());}
const ordinary=await run(meta.demo);assert.ok(ordinary.percent&&ordinary.matches.length>=2&&ordinary.ai_style.state==='indicators');
await pdf(ordinary,'ordinary');
const direct=await download(p.getByRole('button',{name:'Скачать PDF-отчёт',exact:true}));
await p.addScriptTag({path:require.resolve('jsqr')});
const qr=await p.evaluate(async r=>{const target=new URL('./verify.html?id='+r.id,location.href).href,b=await OrigentisReport.generate({...r,registry_url:target});const api=await import('./pdf.mjs');api.GlobalWorkerOptions.workerSrc=new URL('./pdf.worker.mjs',location.href).href;const pdf=await api.getDocument({data:new Uint8Array(await b.arrayBuffer()),isEvalSupported:false}).promise;try{const pg=await pdf.getPage(1),vp=pg.getViewport({scale:3}),canvas=document.createElement('canvas');canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);const cx=canvas.getContext('2d');await pg.render({canvasContext:cx,viewport:vp}).promise;const im=cx.getImageData(Math.floor((595.28-40-85)*3)-2,705*3-2,260,260);return {decoded:window.jsQR(im.data,im.width,im.height)?.data,target};}finally{await pdf.destroy();}},ordinary);assert.equal(qr.decoded,qr.target);console.log('PASS registered QR decodes to verification URL');
await p.getByRole('button',{name:'Предпросмотр',exact:true}).click();const dialog=p.locator('.res-preview');await dialog.getByText('Предпросмотр фактически созданного PDF.').waitFor({timeout:45000});const preview=await download(dialog.getByRole('button',{name:'Скачать PDF',exact:true}));assert.equal(hash(preview),hash(direct));await dialog.getByRole('button',{name:'Закрыть'}).click();
await p.locator('#sources').setInputFiles(meta.many_sources.map(n=>path.join(fixture,n)));
const many=await run(meta.long,'many.docx');assert.ok(many.percent);const count=await p.evaluate(r=>OrigentisData.sources(r).length,many);assert.ok(count>=5,'Expected at least five actual matched sources: '+count);await pdf(many,'many-sources');await download(p.getByRole('button',{name:'Скачать PDF-отчёт',exact:true}));
await p.locator('#external').check();await p.locator('#mode').selectOption('quick');
const partial=await run('ДЕМО — Частично доступные источники.docx','many.docx');assert.ok(blocked>0);assert.equal(partial.percent,null);assert.ok(Number.isFinite(partial.observed_borrowed));await pdf(partial,'partial');
assert.deepEqual(errors,[]);console.log('PASS actual three analyses, five or more matched sources, mobile download, same preview bytes, withheld percent, no page errors');
}finally{if(b)await b.close();server.kill()}})().catch(e=>{console.error(e);process.exitCode=1});
