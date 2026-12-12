/* Descriptive analysis only; not an authorship classifier. */
(function(root){
function analyze(text,incomplete=false){
 const s=String(text||'').normalize('NFC').trim(),tokens=s.match(/[\p{L}\p{N}]+/gu)||[];
 const sentences=s.split(/[.!?…]+(?:\s+|$)/u).map(x=>x.match(/[\p{L}\p{N}]+/gu)||[]).filter(x=>x.length>=4);
 if(tokens.length<150||sentences.length<8)return {state:'insufficient',words:tokens.length,sentences:sentences.length,incomplete};
 const n=sentences.length,mean=sentences.reduce((a,b)=>a+b.length,0)/n;
 const variation=Math.sqrt(sentences.reduce((a,b)=>a+(b.length-mean)**2,0)/n)/mean;
 const starts=new Set(sentences.map(x=>x.slice(0,2).join(' ').toLowerCase()));
 const templates=(s.match(/(?:таким образом|следует отметить|важно отметить|в заключение|необходимо подчеркнуть|такім чынам|варта адзначыць|in conclusion|it is important to note|it is worth noting)/giu)||[]).length;
 return {state:'indicators',words:tokens.length,sentences:n,variation:Math.round(variation*100)/100,repeated:n-starts.size,templates,incomplete};
}
root.OrigentisAI={analyze};
})(self);
