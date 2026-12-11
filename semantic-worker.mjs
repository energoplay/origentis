import {plan,rankCandidates} from './semantic-core.mjs';

const engineURL='https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js';
const engineDigest='bcf7cf304e51f470ed59409622b9d6ffbad80dfcf5baf6a40c919e4b9c4ff812';
const wasmBase='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.14.0/dist/';
const model='Xenova/multilingual-e5-small';
const revision='761b726dd34fb83930e26aab4e9ac3899aa1fa78';
async function encoder(onStage){
 onStage('Загружаем файлы локальной модели');
 const r=await fetch(engineURL,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
 if(!r.ok)throw Error('Local runtime not available');
 const data=await r.arrayBuffer();
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
 if(digest!==engineDigest)throw Error('Local runtime check failed');
 const url=URL.createObjectURL(new Blob([data],{type:'text/javascript'}));
 try {
  const {pipeline,env}=await import(url);
  env.allowLocalModels=false;
  env.useBrowserCache=true;
  env.backends.onnx.wasm.wasmPaths=wasmBase;
  env.backends.onnx.wasm.numThreads=1;
  return await pipeline('feature-extraction',model,{revision,quantized:true});
 }finally{URL.revokeObjectURL(url);}
}
async function encode(extractor,segments){
 const out=[];
 for(let i=0;i<segments.length;i+=4){
  const b=segments.slice(i,i+4);
  // E5 model card recommends query: on both sides for symmetric similarity.
  const v=await extractor(b.map(s=>'query: '+s.text),{pooling:'mean',normalize:true});
  out.push(...v.tolist());
 }
 return out;
}
let readyEncoder;
self.onmessage=async({data})=>{
 try{
  const p=plan(data.document,data.sources,data.matches,data.mode);
  const sampling={documents_checked:p.documents.length,documents_total:p.documentsTotal,sources_checked:p.sources.length,sources_total:p.sourcesTotal};
  if(!p.documents.length||!p.sources.length){postMessage({state:'not_run',sampling,rows:[]});return;}
  const e=await (readyEncoder||=encoder(stage=>postMessage({state:'progress',stage})));
  postMessage({state:'progress',stage:'Локально проверяем пересказ и переводы'});
  const vectors={document:await encode(e,p.documents),sources:await encode(e,p.sources)};
  postMessage({state:p.documents.length<p.documentsTotal||p.sources.length<p.sourcesTotal?'limited':'active',sampling,rows:rankCandidates(p,vectors)});
 }catch(err){
  console.warn('Origentis semantic worker:',String(err.message||err).slice(0,200));
  postMessage({state:'unavailable',rows:[]});
 }
};
