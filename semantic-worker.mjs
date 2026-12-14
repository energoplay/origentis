import {inferenceBatchSize,plan,rankCandidates} from './semantic-core.mjs';

const engineURL='https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js';
const engineDigest='bcf7cf304e51f470ed59409622b9d6ffbad80dfcf5baf6a40c919e4b9c4ff812';
const wasmBase='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.14.0/dist/';
const wasmDigests={
 'ort-wasm-simd.wasm':'9bd07bababc65f53d061f457233eeae501be7ceb8a2adb9eef52d87fe776d865',
 'ort-wasm.wasm':'bbdcb6b3c7d294577d806077630460be4e13ca35a345acb5e81188e9649fa74a',
};
const model='Xenova/multilingual-e5-small';
const revision='761b726dd34fb83930e26aab4e9ac3899aa1fa78';
const root='https://huggingface.co/'+model+'/resolve/'+revision+'/';
const weight='onnx/model_quantized.onnx';
const modelFiles=new Set(['config.json','tokenizer.json','tokenizer_config.json','special_tokens_map.json',weight].map(x=>root+x));
const weightMiB=113; // 118,308,185 bytes, this pinned ONNX file only.
const cacheName='origentis-e5-small-'+revision+'-tf2172-ort114';
const mimetypes={bundle:'text/javascript',wasm:'application/wasm'};
async function getCache(name){
 try{return await self.caches?.open(name);}catch{return undefined;}
}
async function from(c,key){
 try {return await c?.match(key);}catch{return undefined;}
}
async function write(c,key,r){
 try{await c?.put(key,r);}catch{/* Cache quota or private browsing must not fail inference. */}
}
async function digest(a){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),x=>x.toString(16).padStart(2,'0')).join('');
}
async function binaryAsset(c,url,hash,mime){
 const old=await from(c,url);
 if(old){
  try{const a=await old.arrayBuffer();if(await digest(a)===hash)return a;}catch{}
  try{await c?.delete(url);}catch{}
 }
 const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer'});
 if(res.status!==200)throw Error('Local runtime not available');
 const data=await res.arrayBuffer();
 if(await digest(data)!==hash)throw Error('Local runtime check failed');
 if(c)await write(c,url,new Response(data,{headers:{'Content-Type':mime}}));
 return data;
}
// Same WebAssembly SIMD capability probe as the pinned ONNX Runtime. One thread
// keeps usage bounded and works without making the whole static site cross-origin isolated.
function supportsSIMD(){
 try{return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,10,30,1,28,0,65,0,253,15,253,12,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,253,186,1,26,11]));}
 catch{return false;}
}
async function encoder(onStage){
 onStage('Проверяем сохранённые файлы локальной модели');
 const [cached,legacy]=await Promise.all([getCache(cacheName),getCache('transformers-cache')]);
 const adapter={
  // Previous versions cached the same pinned HF model. Reuse unchanged exact URLs.
  async match(key){
   if(!modelFiles.has(key))return undefined;
   return (await from(cached,key))||(await from(legacy,key));
  },
  async put(key,response){if(modelFiles.has(key))await write(cached,key,response);},
 };
 const probe=await adapter.match(root+weight);
 const warm=Boolean(probe);
 if(probe?.body)probe.body.cancel().catch(()=>{});
 onStage(warm?'Читаем сохранённые веса модели на устройстве':'Подготавливаем первую загрузку модели');
 const simd=supportsSIMD(),wasmName=simd?'ort-wasm-simd.wasm':'ort-wasm.wasm';
 const [bundle,wasm]=await Promise.all([
  binaryAsset(cached,engineURL,engineDigest,mimetypes.bundle),
  binaryAsset(cached,wasmBase+wasmName,wasmDigests[wasmName],mimetypes.wasm)
 ]);
 const bundleURL=URL.createObjectURL(new Blob([bundle],{type:mimetypes.bundle}));
 const wasmURL=URL.createObjectURL(new Blob([wasm],{type:mimetypes.wasm}));
 let last=-1,at=0;
 try {
  const {pipeline,env}=await import(bundleURL);
  env.allowLocalModels=false;
  env.useBrowserCache=false;
  env.useCustomCache=true;
  env.customCache=adapter;
  env.backends.onnx.wasm.wasmPaths={[wasmName]:wasmURL};
  env.backends.onnx.wasm.simd=simd;
  env.backends.onnx.wasm.numThreads=1;
  return await pipeline('feature-extraction',model,{revision,quantized:true,progress_callback:event=>{
   if(event.file!==weight)return;
   if(event.status==='download'&&!warm)onStage('Загрузка весов модели: 0 из '+weightMiB+' МиБ');
   if(event.status==='progress'&&!warm&&Number.isFinite(event.loaded)){
    const loaded=Math.min(weightMiB,Math.floor(event.loaded/1048576));
    if(loaded>last&&(performance.now()-at>320||loaded===weightMiB)){
     at=performance.now();last=loaded;
     onStage('Загрузка весов модели: '+loaded+' из '+weightMiB+' МиБ');
    }
   }
   if(event.status==='done')onStage('Запускаем локальную смысловую модель');
  }});
 }finally{URL.revokeObjectURL(bundleURL);URL.revokeObjectURL(wasmURL);}
}
async function encode(extractor,segments,progress){
 // Group similar sequence lengths to reduce padding. Restore evidence
 // order before ranking, with one inference per distinct input string.
 const out=new Array(segments.length),byText=new Map();
 segments.forEach(({text},i)=>{
  if(!byText.has(text))byText.set(text,{text,indices:[]});
  byText.get(text).indices.push(i);
 });
 const sorted=[...byText.values()].sort((a,b)=>a.text.length-b.text.length);
 for(let i=0;i<sorted.length;){
  const b=sorted.slice(i,i+inferenceBatchSize(sorted,i,self.navigator));
  const v=await extractor(b.map(s=>'query: '+s.text),{pooling:'mean',normalize:true});
  const width=v.dims[1];
  b.forEach(({indices},j)=>{
   const vector=v.data.subarray(j*width,(j+1)*width);
   for(const idx of indices)out[idx]=vector;
   progress(indices.length);
  });
  i+=b.length;
 }
 return out;
}
let readyEncoder;
self.onmessage=async({data})=>{
 try{
  const p=plan(data.document,data.sources,data.matches,data.mode);
  const sampling={documents_checked:p.documents.length,documents_total:p.documentsTotal,sources_checked:p.sources.length,sources_total:p.sourcesTotal};
  if(!p.documents.length||!p.sources.length){postMessage({state:'not_run',sampling,rows:[]});return;}
  const stage=stage=>postMessage({state:'progress',stage});
  const e=await (readyEncoder||=encoder(stage));
  let done=0,at=0;
  const total=p.documents.length+p.sources.length;
  const progress=n=>{
   done+=n;
   if(done===0||done===total||performance.now()-at>400){
    at=performance.now();stage('Локальная смысловая проверка, фрагментов: '+done+' из '+total);
   }
  };
  progress(0);
  const all=await encode(e,p.documents.concat(p.sources),progress);
  const vectors={document:all.slice(0,p.documents.length),sources:all.slice(p.documents.length)};
  postMessage({state:p.documents.length<p.documentsTotal||p.sources.length<p.sourcesTotal?'limited':'active',sampling,rows:rankCandidates(p,vectors)});
 }catch(err){
  console.warn('Origentis semantic worker:',String(err.message||err).slice(0,200));
  postMessage({state:'unavailable',rows:[]});
 }
};
