'use strict';
(() => {
 const jobs = new Map(), cap = 20*1024*1024;
 const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
 async function pdf(file) {
   const api=await import('./pdf.mjs');
   api.GlobalWorkerOptions.workerSrc=new URL('./pdf.worker.mjs',location.href).href;
   const task=api.getDocument({data:new Uint8Array(await file.arrayBuffer()),useSystemFonts:true,disableFontFace:true,
     isEvalSupported:false,useWorkerFetch:false,stopAtErrors:true,enableXfa:false,maxImageSize:1000000});
   let document;
   try {
    document=await task.promise;
    if(document.numPages>180) throw new Error('Веб-версия принимает PDF до 180 страниц.');
    let body='',pos=0,blocks=[],empty=[];
    for(let i=1;i<=document.numPages;i++){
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
      if((s.match(/\p{L}/gu)||[]).length<35) empty.push(i);
      if(body){body+='\f';pos++;}
      if(s.trim()){const size=Array.from(s).length;blocks.push({start:pos,end:pos+size,page:i,kind:'paragraph'});pos+=size;body+=s;}
      if(pos>600000)throw new Error('Извлечённый текст превысил лимит веб-версии; процент не рассчитан.');
      page.cleanup();
    }
    if(!body.trim()||blocks.length===0) throw new Error('В PDF нет читаемого текстового слоя. Для скана нужна ПК-версия с OCR.');
    const warnings=['В браузере сканы и изображения внутри PDF не распознаются.'];
    if(empty.length)warnings.push('Слабый или отсутствующий текстовый слой на страницах: '+empty.slice(0,20).join(', ')+(empty.length>20?'…':'')+'.');
    return {text:body,blocks,pages:document.numPages,warnings};
   } finally { await task.destroy().catch(()=>{}); }
 }
 function run(id,form){
   const file=form.get('document'), sourceFiles=form.getAll('sources').slice(0,5), job=jobs.get(id);
   let worker, timer;
   function finish(values){
    Object.assign(job,values);
    if(timer)clearTimeout(timer);
    if(worker)worker.terminate();
   }
   (async()=>{
    if(!file?.size||file.size>cap||!/\.(txt|docx|odt|pdf)$/i.test(file.name))throw new Error('Выберите PDF с текстом, DOCX, ODT или TXT до 20 МиБ.');
    if(sourceFiles.some(s=>!s?.size||s.size>2*1024*1024||!/\.txt$/i.test(s.name)))throw new Error('Добавьте только непустые TXT-источники до 2 МиБ.');
    Object.assign(job,{state:'running',stage:'Извлекаем текст на устройстве'});
    const doc=/\.pdf$/i.test(file.name)?await pdf(file):null;
    worker=new Worker(new URL('./analysis-worker.js',location.href));
    worker.onmessage=({data})=>{
      if(data.state==='done'||data.state==='error') finish(data); else Object.assign(job,data);
    };
    worker.onerror=(e)=>{console.error(e.message);finish({state:'error',error:'Не удалось запустить локальное ядро браузера.'});};
    timer=setTimeout(()=>finish({state:'error',error:'Лимит времени проверки. Процент не рассчитан.'}),180000);
    worker.postMessage({id, file:doc?null:file, doc, name:file.name, sourceFiles, mode:form.get('mode'), online:form.get('allow_external')==='1'});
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
