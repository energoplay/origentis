'use strict';
(() => {
 const jobs = new Map(), active=new Map(), cap=20*1024*1024;
 const ocrBudgetMs=720000, extendedJobMs=900000, baseJobMs=225000;
 const timedPage=(parent,ms)=>{
   const controller=new AbortController(), abort=()=>controller.abort();
   if(parent.aborted)abort();else parent.addEventListener('abort',abort,{once:true});
   const timer=setTimeout(abort,ms);
   return {signal:controller.signal,close(){clearTimeout(timer);parent.removeEventListener('abort',abort);}};
 };
 const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
 async function pdf(file, opts) {
   const api=await import('./pdf.mjs');
   opts.signal.throwIfAborted();
   api.GlobalWorkerOptions.workerSrc=new URL('./pdf.worker.mjs',location.href).href;
   const bytes=new Uint8Array(await file.arrayBuffer());opts.signal.throwIfAborted();
   const task=api.getDocument({data:bytes,useSystemFonts:true,disableFontFace:true,
     isEvalSupported:false,useWorkerFetch:false,stopAtErrors:true,enableXfa:false,maxImageSize:24000000,canvasMaxAreaInBytes:96000000});
   let document, engine=null, ocr=null, reportPage=null, failures=0, timedOut=false;
   const recognized=[],unreadable=[],blankPages=[];
   const abort=()=>task.destroy().catch(()=>{});
   opts.signal.addEventListener('abort',abort,{once:true});
   const begin=performance.now();
   try {
    document=await task.promise;
    opts.onStats({pagesTotal:document.numPages,pagesProcessed:0});
    if(document.numPages>180) throw new Error('Веб-версия принимает PDF до 180 страниц.');
    let body='',pos=0,blocks=[],words=0;
    for(let i=1;i<=document.numPages;i++){
      opts.signal.throwIfAborted();
      opts.onStage('Читаем страницу '+i+' из '+document.numPages);
      let page,content;
      try{page=await document.getPage(i);content=await page.getTextContent({disableNormalization:true});}
      catch(e){if(opts.signal.aborted)throw e;page?.cleanup();unreadable.push(i);opts.onStats({pagesProcessed:i,pagesReadable:blocks.length});continue;}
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
      // A short selectable heading is not missing text. A dominant raster
      // still needs OCR even if a selectable page number or footer is present.
      let weak=!s.trim();
      try {
       engine=engine||await import('./ocr.js');
       if(!weak)weak=await engine.pdfPageHasLargeRaster(page,api.OPS,{signal:opts.signal});
       if(opts.ocr&&weak&&failures<3){
         const remaining=ocrBudgetMs-(performance.now()-begin);
         if(remaining<1000){timedOut=true;}
         else{
          const title='Распознаём страницу '+i+' из '+document.numPages;
          opts.onStage(title);
          reportPage=({phase,progress})=>{
           if(phase==='recognizing')opts.onStage(title+' · '+Math.round(progress*100)+'%');
          };
          const deadline=timedPage(opts.signal,Math.min(35000,remaining));
          // Reuse a single Tesseract worker to bound memory and load language data once.
          try{
           ocr=ocr||engine.createLocalOcr({signal:opts.signal,timeoutMs:35000,onProgress:event=>reportPage?.(event)});
           const {text,blank}=await engine.extractPdfOcrPage(page,ocr,{signal:deadline.signal});
           failures=0;
           if(blank&&!s.trim()){blankPages.push(i);weak=false;}
           else if(engine.hasReadableOcr(text)&&(text.match(/\p{L}/gu)||[]).length>=Math.min(35,(s.match(/\p{L}/gu)||[]).length)){
            if(s.trim()&&!text.toLowerCase().includes(s.trim().toLowerCase())&&s.trim().length<100)s=text+'\n'+s;
            else s=text;
            kind='ocr';recognized.push(i);weak=false;
           }
          }finally{deadline.close();reportPage=null;}
         }
        }
      }catch(e){
       if(opts.signal.aborted)throw e;
       weak=true;failures++;
       if(ocr){await ocr.close();ocr=null;}
      }
      if(weak)unreadable.push(i);
      if(body){body+='\f';pos++;}
      if(s.trim()){const size=Array.from(s).length;blocks.push({start:pos,end:pos+size,page:i,kind});pos+=size;body+=s;}
      if(pos>600000)throw new Error('Извлечённый текст превысил лимит веб-версии; процент не рассчитан.');
      words+=(s.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu)||[]).length;
      opts.onStats({pagesProcessed:i,pagesReadable:blocks.length,words});page.cleanup();
    }
    if(!body.trim()||blocks.length===0) throw new Error('В PDF не удалось извлечь текст. Для скана включите распознавание OCR.');
    const warnings=[];
    const pages = all => {
     const ranges=[];
     for(let i=0;i<all.length;){
      const start=all[i++];let stop=start;
      while(all[i]===stop+1)stop=all[i++];
      ranges.push(stop===start?String(start):start+'–'+stop);
     }
     return ranges.join(', ');
    };
    if(recognized.length)warnings.push('Локальный OCR: '+recognized.length+' страниц. Распознавание может содержать ошибки.');
    if(blankPages.length)warnings.push('Пустые страницы: '+pages(blankPages)+'.');
    if(unreadable.length)warnings.push('Текст извлечён не полностью. Слабый текстовый слой или пропуск OCR: страницы '+pages(unreadable)+'.');
    if(timedOut)warnings.push('Достигнут предел времени OCR (до 12 минут). Для оставшихся страниц попробуйте отдельный PDF.');
    if(failures>=3)warnings.push('OCR остановлено после трёх ошибок подряд. Остальные страницы проверены на наличие текстового слоя.');
    if(!opts.ocr)warnings.push('OCR PDF выключен. Изображения внутри документа не распознавались.');
    return {text:body,blocks,pages:document.numPages,warnings,ocr_pages:recognized,blank_pages:blankPages,unreadable_pages:unreadable};
   } finally { opts.signal.removeEventListener('abort',abort);if(ocr)await ocr.close();await task.destroy().catch(()=>{}); }
 }
 function run(id,form){
   const file=form.get('document'), sourceFiles=form.getAll('sources').slice(0,5), job=jobs.get(id);
   let worker, timer, exactResult, finished=false;
   const update=(values)=>{if(finished)return;const {stats,step,limitedStep,...rest}=values;Object.assign(job,rest);if(stats)Object.assign(job.stats,stats);if(Number.isInteger(step))job.step=Math.max(job.step,step);if(Number.isInteger(limitedStep)&&!job.limitedSteps.includes(limitedStep))job.limitedSteps.push(limitedStep);};
   const controller=new AbortController();
   function finish(values){
    if(finished)return;finished=true;
    Object.assign(job,values);job.finishedAt=Date.now();
    active.delete(id);
    controller.abort();
    if(timer)clearTimeout(timer);
    if(worker)worker.terminate();
   }
   active.set(id,()=>finish({state:'cancelled'}));
   (async()=>{
    if(!file?.size||file.size>cap||!/\.(txt|docx|odt|pdf|png|jpe?g|webp)$/i.test(file.name))throw new Error('Выберите PDF, DOCX, ODT, TXT, PNG, JPEG или WebP до 20 МиБ.');
    if(sourceFiles.some(s=>!s?.size||s.size>2*1024*1024||!/\.txt$/i.test(s.name)))throw new Error('Добавьте только непустые TXT-источники до 2 МиБ.');
    await window.OrigentisFileCheck.validate(file);if(finished)return;
    update({state:'running',step:1,stage:'Извлекаем текст на устройстве'});
    const opts={ocr:form.get('scan_ocr')==='1',signal:controller.signal,onStage:stage=>update({stage,step:1}),onStats:stats=>update({stats})};
    const maximum=opts.ocr&&/\.pdf$/i.test(file.name)?extendedJobMs:baseJobMs;
    timer=setTimeout(()=>{
     if(exactResult){
      exactResult.coverage.semantic_state='unavailable';
      exactResult.warnings.push('Лимит времени смысловой проверки. Показаны результаты текстового сопоставления.');job.limitedSteps.push(4);
      finish({state:'done',result:exactResult});
     }else finish({state:'error',error:'Лимит времени проверки. Процент не рассчитан.'});
    },maximum);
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
      if(finished)return;
      if(data.state==='semantic_pending'){exactResult=data.result;update({stage:'Дополнительное смысловое сопоставление',step:6});}
      else if(data.state==='done'||data.state==='error'){if(data.state==='error'&&exactResult){exactResult.coverage.semantic_state='unavailable';exactResult.warnings.push('Дополнительный анализ прерван. Основные показатели сохранены.');job.limitedSteps.push(4);finish({state:'done',result:exactResult});}else finish(data);}else update(data);
    };
    worker.onerror=()=>{if(exactResult){exactResult.coverage.semantic_state='unavailable';exactResult.warnings.push('Дополнительный анализ прерван. Основные показатели сохранены.');job.limitedSteps.push(4);finish({state:'done',result:exactResult});}else finish({state:'error',error:'Не удалось запустить локальное ядро браузера. Попробуйте повторить проверку.'});};
    worker.postMessage({id, file:doc?null:file, doc, name:file.name, sourceFiles, mode:form.get('mode'), online:form.get('allow_external')==='1',useCorpus:form.get('local_corpus')==='1',useSemantic:form.get('local_semantic')==='1'});
   })().catch(err=>{const message=/Invalid PDF|InvalidPDF|Missing PDF|Invalid XRef|FormatError/i.test(String(err?.name)+' '+String(err?.message))?'PDF повреждён или имеет неподдерживаемую структуру. Попробуйте сохранить его заново.':/PasswordException/i.test(String(err?.name))?'PDF защищён паролем. Сохраните незашифрованную копию.':String(err.message||err).slice(0,250);finish({state:'error',error:message});});
 }
 window.OrigentisBrowserApi=async (path,options={})=>{
  const method=options.method||'GET';
  if(path==='/api/check'&&method==='POST'){
   if(!(options.body instanceof FormData))return reply({error:'Не выбран документ.'},400);
   if(active.size)return reply({error:'Дождитесь окончания текущей проверки или отмените её.'},409);
   if(jobs.size>=20){const oldest=[...jobs].find(([,x])=>x.state==='done'||x.state==='error');if(oldest)jobs.delete(oldest[0]);}
   const id=crypto.randomUUID().replace(/-/g,'');
   jobs.set(id,{id,state:'queued',step:0,stats:{},limitedSteps:[],startedAt:Date.now(),stage:'Файл получен в браузере'});run(id,options.body);
   return reply({id},202);
  }
  const key=path.match(/^\/api\/jobs\/([a-f0-9]{32})$/)?.[1];
  if(!jobs.has(key))return reply({error:'Проверка не найдена в текущей вкладке.'},404);
  if(method==='DELETE'){active.get(key)?.();jobs.delete(key);return reply({deleted:true});}
  return reply(jobs.get(key));
 };
})();
