/* Wikipedia 20231101. Only retrieved article bodies enter the exact matcher. */
(function(root){
'use strict';
function fingerprints(text){
 const words=text.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/\u0301/g,'').match(/[a-zа-яёўі0-9]+/gu)||[];
 const ring=[],keys=new Set();
 for(let i=2;i<words.length;i++){
  let h=2166136261;
  for(const c of words.slice(i-2,i+1).join(' '))h=Math.imul(h^c.charCodeAt(0),16777619);
  ring[(i-2)%7]=h>>>0;
  if(i>=8)keys.add(Math.min(...ring));
 }
 return keys;
}
const decode=a=>JSON.parse(new TextDecoder().decode(a));
async function get(path,max,signal){
 const r=await fetch('./library/'+path,{signal,credentials:'omit'});
 if(!r.ok)throw Error('HTTP '+r.status);
 const a=await r.arrayBuffer();
 if(a.byteLength>max)throw Error('size');
 return a;
}
async function sha(a){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),x=>x.toString(16).padStart(2,'0')).join('');
}
async function load(f,signal){
 if(!/^[a-f0-9]{64}$/.test(f.sha)||f.raw>2000000)throw Error('manifest');
 const a=await get(f.sha+'.bin',490000,signal);
 if(a.byteLength!==f.bytes||await sha(a)!==f.sha)throw Error('hash');
 const body=await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 if(body.byteLength!==f.raw)throw Error('length');
 return body;
}
async function corpus(text,mode,parallel=2){
 const state={name:'Wikipedia · архив RU/BE',state:'not_applicable',indexed:0,sources:0};
 const sources=[],signal=AbortSignal.timeout(16000);
 if(!/[а-яёўі]/iu.test(text))return [sources,state];
 const keys=fingerprints(text);
 if(!keys.size)return [sources,state];
 try{
  const m=decode(await get('manifest.json',64000,signal));
  if(m.version!==1)throw Error('version');
  const jobs=[];
  for(const lang of ['ru','be']){
   if(lang==='be'&&!/[іў]/iu.test(text)&&/[ищъ]/iu.test(text))continue;
   if(lang==='ru'&&!/[ищъ]/iu.test(text)&&/[іў]/iu.test(text))continue;
   const t=m.languages[lang],scores=new Uint32Array(t.count);
   for(const f of t.indexes){
    const v=new DataView(await load(f,signal));
    for(let i=0;i<v.byteLength;i+=6)if(keys.has(v.getUint32(i,true)))scores[v.getUint16(i+4,true)]++;
   }
   state.indexed+=t.count;
   scores.forEach((score,id)=>{if(score>=2)jobs.push({score,id,lang,f:t.shards.find(x=>x.first<=id&&id<x.first+x.count)});});
  }
  const queue=new Map();
  for(const j of jobs.sort((a,b)=>b.score-a.score).slice(0,({quick:3,standard:6,deep:12})[mode]||6)){
   if(!queue.has(j.f))queue.set(j.f,[]);
   queue.get(j.f).push(j);
  }
  state.state='active';
  const pending=[...queue];
  async function next(){
   while(pending.length){
    const [f,rows]=pending.shift();
    try{
     const articles=decode(await load(f,signal));
     for(const j of rows){
      const x=articles[j.id-f.first];
      if(!x.url.startsWith('https://'+j.lang+'.wikipedia.org/wiki/')||await sha(new TextEncoder().encode(x.text))!==x.sha256)throw Error('article');
      sources.push({...x,provider:state.name,score:j.score});
     }
    }catch{state.state='partial';}
   }
  }
  await Promise.all(Array.from({length:parallel},next));
 }catch{state.state='unavailable';}
 state.sources=sources.length;
 return [sources.sort((a,b)=>b.score-a.score||a.url.localeCompare(b.url)),state];
}
root.OrigentisLibrary={corpus};
})(globalThis);
