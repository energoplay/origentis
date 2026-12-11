/* Browser-local OCR. All binaries and language data are same-origin static assets. */
const pageMaxSide=2400, rasterMaxPixels=4_500_000, uploadMaxPixels=24_000_000;
const imageExt=/\.(png|jpe?g|webp)$/i;
const abortError=()=>new DOMException('Проверка отменена.','AbortError');
const checkAbort=signal=>{if(signal?.aborted)throw abortError();};

export const looksLikeImageFile = name => typeof name==='string' && imageExt.test(name);

function imageDimensions(name, b) {
 const d=new DataView(b.buffer,b.byteOffset,b.byteLength);
 const ascii=(o,n)=>String.fromCharCode(...b.subarray(o,o+n));
 if(/\.png$/i.test(name)&&b.length>=24&&b[0]===137&&ascii(1,7)==='PNG\r\n\x1a\n'&&ascii(12,4)==='IHDR')
   return [d.getUint32(16),d.getUint32(20)];
 if(/\.jpe?g$/i.test(name)&&b[0]===255&&b[1]===216){
   let i=2;
   while(i+9<b.length&&b[i]===255){
      while(b[i]===255)i++;
      const marker=b[i++];
      if(marker===0xd9||marker===0xda||i+7>b.length)break;
      const len=d.getUint16(i);
      if(len<2||i+len>b.length)break;
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&len>=7)
        return [d.getUint16(i+5),d.getUint16(i+3)];
      i+=len;
   }
 }
 if(/\.webp$/i.test(name)&&b.length>=30&&ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP'){
   const le24=o=>b[o]+(b[o+1]<<8)+(b[o+2]<<16);
   if(ascii(12,4)==='VP8X' && !(b[20]&2))return [le24(24)+1,le24(27)+1];
   if(ascii(12,4)==='VP8L'&&b[20]===47)return [1+(d.getUint16(21,true)&16383),1+((b[22]>>>6)+(b[23]<<2)+((b[24]&15)<<10))];
   if(ascii(12,4)==='VP8 '&&b[23]===157&&b[24]===1&&b[25]===42)
      return [d.getUint16(26,true)&16383,d.getUint16(28,true)&16383];
 }
 throw new Error('Не удалось определить формат или размер изображения. Используйте обычный PNG, JPEG или WebP.');
}

function dimensions(w,h,{upscale=1}={}){
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)throw new Error('Недопустимый размер изображения.');
 const scale=Math.min(upscale,pageMaxSide/Math.max(w,h),Math.sqrt(rasterMaxPixels/(w*h)));
 return [Math.max(1,Math.floor(w*scale)),Math.max(1,Math.floor(h*scale)),scale];
}

function raster(w,h){
 const canvas=document.createElement('canvas');
 canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d',{alpha:false});
 if(!ctx)throw new Error('Браузер не смог выделить память для OCR.');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
 return {canvas,ctx};
}

async function pngBytes(canvas,signal){
 checkAbort(signal);
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Не удалось обработать изображение.')),'image/png'));
 checkAbort(signal);
 const buffer=await blob.arrayBuffer();
 checkAbort(signal);
 return buffer;
}

export function createLocalOcr({signal,onProgress,timeoutMs=45000}={}){
 let worker=null, pending=null, destroyed=false, id=0;
 const stop=(err)=>{
    if(destroyed)return;
    destroyed=true;
    signal?.removeEventListener('abort',cancel);
    worker?.terminate();worker=null;
    if(pending){
      const p=pending;pending=null;clearTimeout(p.timer);p.reject(err);
    }
 };
 const cancel=()=>stop(abortError());
 signal?.addEventListener('abort',cancel,{once:true});
 return {
   async recognizes(bytes){
     checkAbort(signal);
     if(destroyed)throw new Error('Распознавание завершено.');
     if(pending)throw new Error('OCR уже обрабатывает страницу.');
     if(!(bytes instanceof ArrayBuffer)||bytes.byteLength<16||bytes.byteLength>22*1024*1024)
       throw new Error('Изображение превышает возможности браузерного OCR.');
     if(!worker){
       worker=new Worker(new URL('./ocr-supervisor.js',import.meta.url),{name:'origentis-ocr'});
       worker.onerror=(e)=>{e.preventDefault();stop(new Error('Локальные файлы OCR недоступны.'));};
       worker.onmessageerror=()=>stop(new Error('Браузер не смог прочитать ответ OCR.'));
       worker.onmessage=({data})=>{
         if(!pending||data?.id!==pending.id)return;
         if(typeof data.progress==='number'){
           try { onProgress?.({phase:data.phase,progress:data.progress}); } catch {}
           return;
         }
         if(data.error){ stop(new Error('Не удалось распознать страницу локально.'));return; }
         const p=pending;pending=null;clearTimeout(p.timer);
         p.resolve(String(data.text||'').trim());
       };
     }
     return new Promise((resolve,reject)=>{
       const n=++id;
       pending={id:n,resolve,reject,timer:setTimeout(()=>stop(new Error('Превышено время локального распознавания.')),Math.min(60000,Math.max(1000,timeoutMs)))};
       try{worker.postMessage({id:n,bytes},[bytes]);}
       catch{stop(new Error('Не удалось передать изображение локальному OCR.'));}
     });
   },
   async close(){stop(abortError());},
 };
}

export function hasReadableOcr(text){
 const words=text.match(/\p{L}{2,}/gu)||[];
 return words.length>=3&&words.reduce((sum,w)=>sum+Array.from(w).length,0)>=12;
}

function imageDocument(text){
 if((text.match(/\p{L}/gu)||[]).length<8)throw new Error('На изображении не удалось распознать достаточно текста.');
 const body=text.trim(), blocks=[];
 const breakPattern=/\n[\t ]*\n+/gu;
 let start=0, cp=0;
 const add=(end)=>{
   const chunk=body.slice(start,end), length=Array.from(chunk).length;
   if(chunk.trim())blocks.push({start:cp,end:cp+length,page:1,kind:'ocr'});
   cp+=length;
 };
 for(const m of body.matchAll(breakPattern)){
   add(m.index);cp+=Array.from(m[0]).length;start=m.index+m[0].length;
 }
 add(body.length);
 return {text:body,blocks,pages:1,warnings:['Текст распознан с изображения локально; возможны пропуски и ошибки OCR.']};
}

export async function extractImageOcr(file,{signal,onProgress}={}){
 checkAbort(signal);
 if(!file?.size||file.size>20*1024*1024||!looksLikeImageFile(file.name))
   throw new Error('Выберите PNG, JPEG или WebP до 20 МиБ.');
 const header=new Uint8Array(await file.slice(0,512*1024).arrayBuffer());
 const [w,h]=imageDimensions(file.name,header);
 if(!w||!h||w*h>uploadMaxPixels||Math.max(w,h)>8000)
   throw new Error('Изображение слишком велико. Лимит: 24 Мп и 8000 пикселей по стороне.');
 checkAbort(signal);
 if(typeof createImageBitmap!=='function')throw new Error('Этот браузер не поддерживает локальное чтение изображений.');
 const bitmap=await createImageBitmap(file).catch(()=>{throw new Error('Изображение не удалось прочитать.');});
 const session=createLocalOcr({signal,onProgress});
 let canvas;
 try{
   checkAbort(signal);
   const [scaledW,scaledH]=dimensions(bitmap.width,bitmap.height);
   const target=raster(scaledW,scaledH);canvas=target.canvas;
   target.ctx.drawImage(bitmap,0,0,scaledW,scaledH);
   return imageDocument(await session.recognizes(await pngBytes(canvas,signal)));
 }finally{
   bitmap.close();if(canvas)canvas.width=canvas.height=0;
   await session.close();
 }
}

export async function extractPdfOcrPage(page, session,{signal}={}){
 checkAbort(signal);
 const base=page.getViewport({scale:1});
 const [, , scale]=dimensions(base.width,base.height,{upscale:2.6});
 const vp=page.getViewport({scale});
 const {canvas,ctx}=raster(Math.max(1,Math.floor(vp.width)),Math.max(1,Math.floor(vp.height)));
 let render;
 const cancel=()=>render?.cancel();
 signal?.addEventListener('abort',cancel,{once:true});
 try {
   checkAbort(signal);
   render=page.render({canvasContext:ctx,viewport:vp,background:'#fff'});
   await render.promise;
   checkAbort(signal);
   const bytes=await pngBytes(canvas,signal);
   const abort=()=>session.close();
   signal?.addEventListener('abort',abort,{once:true});
   let text;
   try{checkAbort(signal);text=await session.recognizes(bytes);}
   finally{signal?.removeEventListener('abort',abort);}
   checkAbort(signal);
   // Only a genuinely white render counts as a blank page. Dark, noisy or
   // image-only pages without readable text remain explicitly incomplete.
   let blank=false;
   if(!hasReadableOcr(text)){
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    blank=true;
    for(let i=0;i<pixels.length;i+=4){
     if(pixels[i]<250||pixels[i+1]<250||pixels[i+2]<250){blank=false;break;}
    }
   }
   return {text,blank};
 } catch(e) { checkAbort(signal);throw e; }
 finally { signal?.removeEventListener('abort',cancel);canvas.width=canvas.height=0; }
}

// Heuristic for mixed raster+text PDFs: a scanned page may have a selectable footer.
// PDF.js paints image XObjects into a unit square at the current graphics transform.
export async function pdfPageHasLargeRaster(page,ops,{signal}={}){
 checkAbort(signal);
 const f=await page.getOperatorList();
 checkAbort(signal);
 const [x0,y0,x1,y1]=page.view;
 const area=Math.abs((x1-x0)*(y1-y0));
 if(!Number.isFinite(area)||area<1)return false;
 const save=[], imageCodes=[ops.paintImageXObject,ops.paintInlineImageXObject].filter(Number.isInteger);
 let a=1,b=0,c=0,d=1, score=0;
 for(let i=0;i<f.fnArray.length;i++){
    const op=f.fnArray[i],arg=f.argsArray[i];
    if(op===ops.save)save.push([a,b,c,d]);
    else if(op===ops.restore) [a,b,c,d]=save.pop()||[1,0,0,1];
    else if(op===ops.transform&&arg?.length>=6){
      const [m,n,o,p]=arg;
      [a,b,c,d]=[a*m+c*n,b*m+d*n,a*o+c*p,b*o+d*p];
    }else if(imageCodes.includes(op)){
      score+=Math.min(1,Math.abs(a*d-b*c)/area);
      if(score>=.40)return true;
    }
 }
 return false;
}
