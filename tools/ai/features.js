function tokenize(text){
 return [...text.matchAll(/[\p{L}\p{N}]+/gu)];
}
function features(s,words){
 const a=words.map(m=>m[0].toLowerCase()), v=[];
 const freq=new Map(),lengths=Array(14).fill(0), bins=Array(128).fill(0);
 let upper=0,digit=0,entropy=0;
 for(let i=0;i<a.length;i++){
  const w=a[i];freq.set(w,(freq.get(w)||0)+1);lengths[Math.min(w.length,14)-1]++;
  upper+=Number(words[i][0]!==w);digit+=Number(/\d/u.test(w));
  // Local syntax proxies: short function words and longer words' endings.
  let h=0;for(const c of w.length<5?w:'_'+w.slice(-2))h=(h*31+c.charCodeAt(0))%bins.length;
  bins[h]++;
 }
 for(const n of freq.values())entropy-=n/60*Math.log2(n/60);
 v.push(...lengths,upper,digit,entropy,freq.size,Math.max(...freq.values()));
 for(const punct of [',','.','!','?',':',';','(','-','—','"','«',"'",'\n']){
  v.push(s.split(punct).length-1);
 }
 for(const sep of [/[.!?…]+/u,/[,;:.!?…]+/u]){
  const n=s.split(sep).map(x=>tokenize(x).length).filter(Boolean);
  v.push(n.length,Math.max(...n),Math.min(...n),Math.sqrt(n.reduce((z,x)=>z+(x-60/n.length)**2,0)/n.length));
 }
 for(const n of [2,3]){
  const grams=new Set();
  for(let i=0;i<=a.length-n;i++)grams.add(a.slice(i,i+n).join(' '));
  v.push(a.length-n+1-grams.size);
 }
 return [...v,...bins];
}
