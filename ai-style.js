/* Descriptive stylometry, not a calibrated AI authorship classifier. */
(function(root){
function analyze(text,incomplete=false){
 const s=String(text||'').normalize('NFC').trim(),tokens=s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
 const sentences=s.split(/[.!?…]+(?:\s+|$)/u).map(x=>x.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(x=>x.length>=4);
 if(tokens.length<150||sentences.length<8)return {state:'insufficient',words:tokens.length,sentences:sentences.length,incomplete};
 const n=sentences.length,mean=sentences.reduce((a,b)=>a+b.length,0)/n;
 const variation=Math.sqrt(sentences.reduce((a,b)=>a+(b.length-mean)**2,0)/n)/mean;
 const repeated=n-new Set(sentences.map(x=>x.slice(0,2).join(' '))).size;
 const templates=(s.match(/(?:таким образом|следует отметить|важно отметить|в заключение|необходимо подчеркнуть|такім чынам|варта адзначыць|in conclusion|it is important to note|it is worth noting)/giu)||[]).length;
 const grams=new Set();let repeatedGrams=0;for(let i=0;i<tokens.length-2;i++){const k=tokens.slice(i,i+3).join(' ');if(grams.has(k))repeatedGrams++;else grams.add(k);}
 const window=50,counts=new Map();let total=0;for(let i=0;i<tokens.length;i++){const x=tokens[i];counts.set(x,(counts.get(x)||0)+1);if(i>=window){const y=tokens[i-window],v=counts.get(y)-1;if(v)counts.set(y,v);else counts.delete(y);}if(i>=window-1)total+=counts.size/window;}
 const mattr=total/(tokens.length-window+1),trigramRepeat=repeatedGrams/(tokens.length-2),regularity=1/(1+variation);
 const index=Math.round(10000*(repeated/n+regularity+trigramRepeat+1-mattr)/4)/100;
 return {state:'indicators',words:tokens.length,sentences:n,variation:Math.round(variation*100)/100,repeated,templates,mattr:Math.round(mattr*1000)/1000,trigram_repeat:Math.round(trigramRepeat*1000)/1000,index,incomplete,method:'style-index-1'};
}
root.OrigentisAI={analyze};
})(self);