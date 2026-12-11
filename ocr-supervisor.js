/* Private outer worker: termination ends this worker and its Tesseract subworker. */
'use strict';
let core;
let current=null;
const local = name => new URL('./'+name,self.location.href).href;
self.onmessage = async ({data}) => {
  const {id,bytes}=data||{};
  if (current||!(bytes instanceof ArrayBuffer)) return;
  const reply=(value)=>self.postMessage({id,...value});
  let rejectCurrent;
  const failure=new Promise((_,reject)=>{rejectCurrent=()=>reject(new Error('Tesseract failed'));});
  current={reply, reject:rejectCurrent};
  try {
    if(!core){
      importScripts(local('ocr-tesseract-6.0.1.min.js'));
      core=await Promise.race([failure,self.Tesseract.createWorker(['bel','rus','eng'],1,{
        workerPath:local('ocr-tesseract-worker-6.0.1.min.js'),
        corePath:local(''),
        langPath:local(''),
        workerBlobURL:false, cacheMethod:'none',gzip:true,
        errorHandler:()=>current?.reject(),
        logger:(x)=>{if(x&&typeof x.status==='string'&&Number.isFinite(x.progress))
          current?.reply({progress:Math.min(1,Math.max(0,x.progress)),phase:x.status==='recognizing text'?'recognizing':'loading'});
        },
      })]);
      await Promise.race([failure,core.setParameters({tessedit_pageseg_mode:'3'})]);
    }
    const result=await Promise.race([failure,core.recognize(new Uint8Array(bytes),{}, {text:true})]);
    const text=String(result?.data?.text||'');
    if(text.length>200000)throw new Error('OCR output limit');
    reply({text});
  } catch {
    // Do not surface original images, worker stacks, URLs or document contents as errors.
    reply({error:'Не удалось распознать изображение локально.'});
  } finally { current=null; }
};
