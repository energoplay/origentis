'use strict';
(() => {
 const jobs = new Map(), cap = 20*1024*1024;
 const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
 async function pdf(file, opts) {
   const api=await import('./pdf.mjs');
   api.GlobalWorkerOptions.workerSrc=new URL('./pdf.worker.mjs',location.href).href;
   const task=api.getDocument({data:new Uint8Array(await file.arrayBuffer()),useSystemFonts:true,disableFontFace:true,
     isEvalSupported:false,useWorkerFetch:false,stopAtErrors:true,enableXfa:false,maxImageSize:24000000,canvasMaxAreaInBytes:96000000});
   let document, engine=null, ocr=null;
   const recognized=[],unreadable=[];
   const abort=()=>task.destroy().catch(()=>{});
   opts.signal.addEventListener('abort',abort,{once:true});
   const begin=performance.now();
   try {
    document=await task.promise;
    if(document.numPages>180) throw new Error('Веб-версия принимает PDF до 180 страниц.');
    let body='',pos=0,blocks=[];
    for(let i=1;i<=document.numPages;i++){
      opts.signal.throwIfAborted();
      const page=await document.getPage(i), content=await page.getTextContent({disableNormalization:true});
      let s='',prev=null;
      for(const token of content.items){
       if(typeof token.str!=='string') continue;
       if(prev){
        const same=Math.abs(token.transform[5]-prev.transform[5])<Math.max(1,token.height*.4);
        const gap=token.transform[4]-prev.transform[4]-prev.width;
        s+=(prev.hasEOL||!same)?'\n':gap>Math.max(1,token.height*.14)&&!/\s$/.test(prev.str)&&!/^\s/.test(token.str)?' ':'';
       }
       s+=token.str;prev=token;
      }
      let kind='paragraph';
      let weak=(s.match(/\p{L}/gu)||[]).length<35;
      if(opts.ocr){
       try {
        engine=engine||await import('./ocr.js');
        if(!weak)weak=await engine.pdfPageHasLargeRaster(page,api.OPS,{signal:opts.signal});
        if(weak&&recognized.length<14&&performance.now()-begin<115000){
         opts.onStage('Распознаём страницу '+i+' из '+document.numPages);
         ocr=ocr||engine.createLocalOcr({signal:opts.signal,timeoutMs:35000});
         const text=await engine.extractPdfOcrPage(page,ocr,{signal:opts.signal});
         if((text.match(/\p{L}/gu)||[]).length>=Math.max(3,Math.min(35,(s.match(/\p{L}/gu)||[]).length))){
          if(s.trim()&&!text.toLowerCase().includes(s.trim().toLowerCase())&&s.trim().length<100)s=text+'\n'+s;
          else s=text;
          kind='ocr';recognized.push(i);weak=false;
         }
        }
       }catch(e){if(opts.signal.aborted)throw e;weak=true;}
      }
      if(weak)unreadable.push(i);
      if(body){body+='\f';pos++;}
      if(s.trim()){const size=Array.from(s).length;blocks.push({start:pos,end:pos+size,page:i,kind});pos+=size;body+=s;}
      if(pos>600000)throw new Error('Извлечённый текст превысил лимит веб-версии; процент не рассчитан.');
      page.cleanup();
    }
    if(!body.trim()||blocks.length===0) throw new Error('В PDF не удалось извлечь текст. Для скана включите распознавание OCR.');
    const warnings=[];
    if(recognized.length)warnings.push('Локальный OCR: '+recognized.length+' страниц. Распознавание может содержать ошибки.');
    if(unreadable.length)warnings.push('Текст извлечён не полностью. Слабый текстовый слой или пропуск OCR: страницы '+unreadable.slice(0,20).join(', ')+(unreadable.length>20?'…':'')+'.');
    if(!opts.ocr)warnings.push('OCR PDF выключен. Изображения внутри документа не распознавались.');
    return {text:body,blocks,pages:document.numPages,warnings,ocr_pages:recognized,unreadable_pages:unreadable};
   } finally { opts.signal.removeEventListener('abort',abort);if(ocr)await ocr.close();await task.destroy().catch(()=>{}); }
 }
 function run(id,form){
   const file=form.get('document'), sourceFiles=form.getAll('sources').slice(0,5), job=jobs.get(id);
   let worker, timer, finished=false;
   const controller=new AbortController();
   function finish(values){
    if(finished)return;finished=true;
    Object.assign(job,values);
    controller.abort();
    if(timer)clearTimeout(timer);
    if(worker)worker.terminate();
   }
   (async()=>{
    if(!file?.size||file.size>cap||!/\.(txt|docx|odt|pdf|png|jpe?g|webp)$/i.test(file.name))throw new Error('Выберите PDF, DOCX, ODT, TXT, PNG, JPEG или WebP до 20 МиБ.');
    if(sourceFiles.some(s=>!s?.size||s.size>2*1024*1024||!/\.txt$/i.test(s.name)))throw new Error('Добавьте только непустые TXT-источники до 2 МиБ.');
    Object.assign(job,{state:'running',stage:'Извлекаем текст на устройстве'});
    timer=setTimeout(()=>finish({state:'error',error:'Лимит времени проверки. Процент не рассчитан.'}),225000);
    const opts={ocr:form.get('scan_ocr')==='1',signal:controller.signal,onStage:stage=>{if(!finished)job.stage=stage;}};
    let doc;
    if(/\.pdf$/i.test(file.name))doc=await pdf(file,opts);
    if(/\.(png|jpe?g|webp)$/i.test(file.name)){
      opts.onStage('Распознаём изображение на устройстве');
      const engine=await import('./ocr.js');
      doc=await engine.extractImageOcr(file,{signal:opts.signal});
    }
    if(finished)return;
    worker=new Worker(new URL('./analysis-worker.js',location.href));
    worker.onmessage=({data})=>{
      if(data.state==='done'||data.state==='error') finish(data); else Object.assign(job,data);
    };
    worker.onerror=(e)=>{console.error(e.message);finish({state:'error',error:'Не удалось запустить локальное ядро браузера.'});};
    worker.postMessage({id, file:doc?null:file, doc, name:file.name, sourceFiles, mode:form.get('mode'), online:form.get('allow_external')==='1',useCorpus:form.get('local_corpus')==='1'});
   })().catch(err=>finish({state:'error',error:String(err.message||err).slice(0,250)}));
 }
 window.OrigentisBrowserApi=async (path,options={})=>{
  const method=options.method||'GET';
  if(path==='/api/check'&&method==='POST'){
   if(!(options.body instanceof FormData))return reply({error:'Не выбран документ.'},400);
   if(jobs.size>=20){const oldest=[...jobs].find(([,x])=>x.state==='done'||x.state==='error');if(oldest)jobs.delete(oldest[0]);}
   const id=crypto.randomUUID().replace(/-/g,'');
   jobs.set(id,{id,state:'queued',stage:'Файл получен в браузере'});run(id,options.body);
   return reply({id},202);
  }
  const key=path.match(/^\/api\/jobs\/([a-f0-9]{32})$/)?.[1];
  if(!jobs.has(key))return reply({error:'Проверка не найдена в текущей вкладке.'},404);
  if(method==='DELETE'){jobs.delete(key);return reply({deleted:true});}
  return reply(jobs.get(key));
 };
})();
