const WORD=/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu;
const ignored=new Set(['title','title_page','contents','toc','bibliography','appendix','header','footer','page_number','footnote']);
const segment=new Intl.Segmenter('und',{granularity:'sentence'});
const numeric=t=>new Set(t.replace(/(\d),(?=\d)/g,'$1.').match(/\b\d{2,}(?:\.\d+)?\b/g)||[]);
const surface=t=>t.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[’ʼ]/g,"'").match(WORD)?.join(' ')||'';
function lang(t){
 const latin=(t.match(/\p{Script=Latin}/gu)||[]).length;
 const cyr=(t.match(/\p{Script=Cyrillic}/gu)||[]).length;
 if(latin>=4*cyr&&latin>10)return 'latin';
 if(cyr<4*latin||cyr<=10)return 'mixed';
 if(/[ўЎ]/u.test(t)||/(?:^|[^\p{L}])(?:гэта|пасля|ёсць|гэтыя|якія|галоўны)(?:[^\p{L}]|$)/iu.test(t))return 'be';
 if(/[ыэё]/iu.test(t)&&!/[іїєґ]/iu.test(t))return 'ru';
 return 'cyr';
}
function codepointOffsets(t){
 const cpTo16=[0],utf16ToCp=new Uint32Array(t.length+1);let offset=0,i=0;
 for(const ch of t){for(let j=0;j<ch.length;j++)utf16ToCp[offset+j]=i;offset+=ch.length;cpTo16.push(offset);i++;}
 utf16ToCp[offset]=i;
 return {cpTo16,utf16ToCp};
}
function extract(t,blocks=null) {
 const out=[];
 const {cpTo16,utf16ToCp}=codepointOffsets(t);
 const regions=Array.isArray(blocks)&&blocks.length?blocks:[{start:0,end:cpTo16.length-1}];
 function add(a,b,page){
  const txt=t.slice(a,b);
  if(!txt||!(/\p{L}/u.test(txt)))return;
  out.push({text:txt,start:utf16ToCp[a],end:utf16ToCp[b],page:page??null,lang:lang(txt)});
 }
 for(const r of regions){
  if(ignored.has(r.kind)||!Number.isInteger(r.start)||!Number.isInteger(r.end)||r.start<0||r.end<=r.start)continue;
  const from=cpTo16[r.start],to=cpTo16[r.end];
  if(from===undefined||to===undefined)continue;
  let pending=[];
  function take(force=false){
   while(pending.length>=12&&(force||pending.length>=68)){
    let len=pending.length<=68?pending.length:pending.length<80?pending.length-12:68;
    add(pending[0][0],pending[len-1][1],r.page);
    pending=pending.slice(len);
   }
  }
  for(const s of segment.segment(t.slice(from,to))){
   if(/\n\s*\n/.test(s.segment.slice(0,5))){take(true);pending=[];}
   const abs=from+s.index;
   for(const w of s.segment.matchAll(WORD))pending.push([abs+w.index,abs+w.index+w[0].length]);
   if(pending.length)pending.at(-1)[1]=abs+s.segment.trimEnd().length;
   take(true);
  }
  take(true);
 }
 return out;
}
function sample(a,n){
 if(n<=0)return [];
 if(a.length<=n)return a;
 if(n===1)return [a[Math.floor(a.length/2)]];
 return Array.from({length:n},(_,i)=>a[Math.round(i*(a.length-1)/(n-1))]);
}
// Keep independent coverage for translated passages that share no words.
// Use half of the source budget for anchors. The rest rotates over all
// source pools, redistributing unused slots rather than losing them.
function selectSources(pools,documents,limit){
 const terms=t=>new Set(surface(t).split(' ').filter(w=>w.length>=5||/^\d{3,}$/.test(w)));
 const df=new Map();
 for(const d of documents)for(const w of terms(d.text))df.set(w,0);
 const hits=[];
 for(const pool of pools)for(const row of pool){
  const words=[...terms(row.text)].filter(w=>df.has(w));
  for(const w of words)df.set(w,df.get(w)+1);
  if(words.length)hits.push({row,words});
 }
 for(const hit of hits)hit.score=hit.words.reduce((v,w)=>v+1/df.get(w),0);
 hits.sort((a,b)=>b.score-a.score);
 const chosen=new Set(hits.slice(0,Math.floor(limit/2)).map(h=>h.row));
 let active=pools.map(pool=>pool.filter(row=>!chosen.has(row))).filter(pool=>pool.length);
 while(chosen.size<limit&&active.length){
  const left=limit-chosen.size;
  if(left<active.length)active=sample(active,left);
  const quota=Math.floor(left/active.length);
  for(const pool of active)for(const row of sample(pool,quota))chosen.add(row);
  active=active.map(pool=>pool.filter(row=>!chosen.has(row))).filter(pool=>pool.length);
 }
 return [...chosen];
}
export function plan(doc,sources,matches=[],mode='standard'){
 const [docLimit,sourceLimit]=mode==='deep'?[56,128]:mode==='quick'?[16,45]:[32,76];
 const eligible=extract(doc.text,doc.blocks).filter(d=>!matches.some(m=>Math.max(0,Math.min(m.end,d.end)-Math.max(m.start,d.start))>=.65*(d.end-d.start)));
 const documents=sample(eligible,docLimit);
 const pools=[],seen=new Set();let sourceTotal=0;
 for(const s of sources){
  if(typeof s.text!=='string'||seen.has(s.text))continue;
  seen.add(s.text);
  const a=extract(s.text);
  for(const row of a)Object.assign(row,{source_title:s.title||s.url||'Локальный источник',source_url:s.url||null,provider:s.provider||null,published:s.published||null});
  sourceTotal+=a.length;
  if(a.length)pools.push(a);
 }
 const selected=sourceTotal<=sourceLimit?pools.flat():selectSources(pools,documents,sourceLimit);
 return {documents,sources:selected,documentsTotal:eligible.length,sourcesTotal:sourceTotal};
}
const cross=(a,b)=>a!==b&&a!=='mixed'&&b!=='mixed'&&((a==='latin')!==(b==='latin')||(a==='ru'&&b==='be')||(a==='be'&&b==='ru'));
function dot(a,b){let v=0;for(let i=0;i<a.length;i++)v+=a[i]*b[i];return v;}
export function rankCandidates(packet,vectors){
 const result=[];
 const sources=packet.sources.map(s=>({s,key:surface(s.text),numbers:numeric(s.text)}));
 const reverse=new Float32Array(sources.length);
 const lists=packet.documents.map((d,i)=>{
  const key=surface(d.text),numbers=[...numeric(d.text)],list=[];
  for(const [j,item] of sources.entries()){
   if(key===item.key||numbers.some(n=>!item.numbers.has(n)))continue;
   const translation=cross(d.lang,item.s.lang);
   const score=dot(vectors.document[i],vectors.sources[j]);
   if(!Number.isFinite(score))continue;
   reverse[j]=Math.max(reverse[j],score);
   if(score>=(translation?.877:.89))list.push({...item,j,score,translation});
  }
  return list.sort((a,b)=>b.score-a.score);
 });
 for(const [i,list] of lists.entries()){
  // Weak candidates must be reciprocal neighbours. Repeated copies of
  // the same evidence do not provide an independent competing hypothesis.
  const best=list.find(x=>x.score>=.91||x.score+1e-6>=reverse[x.j]);
  if(!best)continue;
  const runner=list.find(x=>x.key!==best.key);
  if(best.score>=.91||!runner||best.score-runner.score>=.015){
   const {s,score,translation}=best,d=packet.documents[i];
   result.push({start:d.start,end:d.end,page:d.page,text:d.text,source_start:s.start,source_end:s.end,source_text:s.text,source_title:s.source_title,source_url:s.source_url,provider:s.provider,published:s.published,kind:translation?'possible_translation':'semantic_candidate',confidence:'candidate',match_type:'multilingual_e5_small',similarity:Math.min(1,Math.round(score*10000)/10000)});
  }
 }
 return result.sort((a,b)=>b.similarity-a.similarity||a.start-b.start).slice(0,20);
}

// Limit padding-heavy batches without dropping any of the selected evidence.
export function inferenceBatchSize(segments,start,device={}){
 const high=Number(device.deviceMemory)>4&&Number(device.hardwareConcurrency)>4;
 const slots=high?4:2;
 const budget=high?2500:1050;
 let max=0,size=0;
 while(size<slots&&start+size<segments.length){
  const next=Math.max(max,Array.from(segments[start+size].text).length);
  if(size&&next*(size+1)>budget)break;
  size++;max=next;
 }
 return size;
}
