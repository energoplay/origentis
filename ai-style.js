/* Descriptive stylometry, not a calibrated AI authorship classifier. */
(function(root){
// UTF-16 offsets refer to the unmodified extracted text. Windows overlap for
// context only. Each token belongs to exactly one core interval.
function localStyle(text){
 const starts=[],words=[];
 for(const m of text.matchAll(/[\p{L}\p{N}]+(?:[-’'ʼ][\p{L}\p{N}]+)*/gu)){
  starts.push(m.index);
  words.push(m[0].normalize('NFC').toLowerCase().replace(/[ʼ’]/g,"'"));
 }
 const rows=[],n=words.length;
 if(n<150)return rows;
 starts[0]=0;starts.push(text.length);
 const size=240,step=120;
 let previous;
 for(let i=0;i<n;i+=step){
  const end=i+step>=n? n:i+step;
  const left=Math.max(0,Math.min(n-size,i-(size-step)/2)),right=Math.min(n,left+size);
  const part=words.slice(left,right),sample=text.slice(starts[left],starts[right]);
  const counts=new Map();
  for(const w of part)counts.set(w,(counts.get(w)||0)+1);
  // Total variation distance between adjacent non-overlapping cores.
  const core=new Map();
  for(let j=i;j<end;j++)core.set(words[j],(core.get(words[j])||0)+1);
  let overlap=0;
  if(previous)for(const [w,c] of core)overlap+=Math.min(c/(end-i),(previous.get(w)||0)/step);
  const marks=sample.match(/\p{P}/gu)||[];
  const be=part.filter(w=>/[іў]/u.test(w)).length,ru=part.filter(w=>/[иъщ]/u.test(w)).length;
  const latin=part.filter(w=>/^[a-z'-]+$/.test(w)).length;
  const language=latin>part.length*.8?'en':latin>part.length*.2?'mixed':
   be>=3&&ru>=3?'mixed':be>=3?'be':ru>=3?'ru':'und';
  rows.push({start:starts[i],end:starts[end],words:end-i,context:part.length,language,
   diversity:counts.size/part.length,punctuation:100*marks.length/part.length,
   shift:previous&&end-i===step?Math.max(0,1-overlap):null});
  previous=core;
 }
 return rows;
}
function analyze(text,incomplete=false){
 text=String(text||"");
 const s=String(text||'').normalize('NFC').trim(),tokens=s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
 const sentences=s.split(/[.!?…]+(?:\s+|$)/u).map(x=>x.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(x=>x.length>=4);
 if(tokens.length<150)return {state:'insufficient',words:tokens.length,sentences:sentences.length,incomplete};
 const n=sentences.length,mean=sentences.reduce((a,b)=>a+b.length,0)/Math.max(1,n);
 const variation=n>=8?Math.sqrt(sentences.reduce((a,b)=>a+(b.length-mean)**2,0)/n)/mean:null;
 const repeated=n-new Set(sentences.map(x=>x.slice(0,2).join(' '))).size;
 const templates=(s.match(/(?:таким образом|следует отметить|важно отметить|в заключение|необходимо подчеркнуть|такім чынам|варта адзначыць|in conclusion|it is important to note|it is worth noting)/giu)||[]).length;
 const grams=new Set();let repeatedGrams=0;for(let i=0;i<tokens.length-2;i++){const k=tokens.slice(i,i+3).join(' ');if(grams.has(k))repeatedGrams++;else grams.add(k);}
 const window=50,counts=new Map();let total=0;for(let i=0;i<tokens.length;i++){const x=tokens[i];counts.set(x,(counts.get(x)||0)+1);if(i>=window){const y=tokens[i-window],v=counts.get(y)-1;if(v)counts.set(y,v);else counts.delete(y);}if(i>=window-1)total+=counts.size/window;}
 const mattr=total/(tokens.length-window+1),trigramRepeat=repeatedGrams/(tokens.length-2),regularity=variation===null?null:1/(1+variation);
 const frequencies=new Map();for(const t of tokens)frequencies.set(t,(frequencies.get(t)||0)+1);
 let entropy=0;for(const c of frequencies.values()){const p=c/tokens.length;entropy-=p*Math.log2(p);}
 const paragraphs=s.split(/\n\s*\n|\f/u).map(p=>p.match(/[\p{L}\p{N}]+/gu)||[]).filter(p=>p.length>=15);
 const pm=paragraphs.length?paragraphs.reduce((a,p)=>a+p.length,0)/paragraphs.length:0;
 const paragraphVariation=pm?Math.sqrt(paragraphs.reduce((a,p)=>a+(p.length-pm)**2,0)/paragraphs.length)/pm:null;
 const windows=[];for(let i=0;i+150<=tokens.length;i+=150){const a=tokens.slice(i,i+150);windows.push(new Set(a).size/a.length);}
 const lexicalShift=windows.length>=2?Math.max(...windows)-Math.min(...windows):null;
 const templateDensity=templates*1000/tokens.length;
 const features=variation===null?[trigramRepeat,1-mattr]:[repeated/n,regularity,trigramRepeat,1-mattr];
 const index=Math.round(10000*features.reduce((sum,v)=>sum+v,0)/features.length)/100;
 return {state:'indicators',local:localStyle(text),words:tokens.length,sentences:n,variation:variation===null?null:Math.round(variation*100)/100,repeated,templates,mattr:Math.round(mattr*1000)/1000,trigram_repeat:Math.round(trigramRepeat*1000)/1000,index,incomplete,entropy:Math.round(entropy*100)/100,template_density:Math.round(templateDensity*100)/100,paragraph_variation:paragraphVariation===null?null:Math.round(paragraphVariation*100)/100,lexical_shift:lexicalShift===null?null:Math.round(lexicalShift*1000)/1000,paragraphs:paragraphs.length,method:variation===null?'style-index-lexical':'style-index-2'};
}
root.OrigentisAI={analyze};
})(self);