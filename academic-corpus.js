'use strict';
(() => {
 const catalog={
  'Доклады БГУИР':{label:'Доклады БГУИР · локальный индекс',host:'doklady.bsuir.by',article:/^\/jour\/article\/view\/\d+\/?$/},
  'Studia Białorutenistyczne':{label:'Studia Białorutenistyczne · локальный индекс',host:'journals.umcs.pl',article:/^\/sb\/article\/view\/\d+\/?$/},
  'Наука и техника (БНТУ)':{label:'Наука и техника (БНТУ) · локальный индекс',host:'sat.bntu.by',article:/^\/jour\/article\/view\/\d+\/?$/},
  'Репозиторий БГУ':{label:'Репозиторий БГУ · локальный индекс',host:'elib.bsu.by',article:/^\/handle\/123456789\/\d+\/?$/}
 };
 const license='https://creativecommons.org/licenses/by/4.0/';
 const stop=new Set('на по из и или для этот это такое также была были after that with from about house their гэты гэта гэтых яна яны сваё былі часам'.split(' '));
 const tokens=t=>Array.from(t.normalize('NFKC').toLowerCase().replace(/ё/g,'е').matchAll(/[\p{L}\p{N}]+/gu),m=>m[0]);
 const getItems=c=>c?.schema===1&&Array.isArray(c.items)&&c.items.length<=72?c.items.filter(v=>{
  if(!v || !Object.hasOwn(catalog,v.provider)||v.license!==license || typeof v.text!=='string' || v.text.length<6000 || v.text.length>125000 ||
    typeof v.authors!=='string' || typeof v.title!=='string'||typeof v.doi!=='string'||!/^10\.\d{4,5}\/[\w./-]+$/.test(v.doi)) return false;
  let u;try{u=new URL(v.url);}catch{return false;}
  const policy=catalog[v.provider];
  return u.protocol==='https:'&&u.host===policy.host&&policy.article.test(u.pathname)&&!u.username&&!u.password&&!u.search&&!u.hash;
 }):[];
 function rank(data,text,mode){
  const wanted=new Set(), source=tokens(text);
  for(let i=0;i+8<=source.length;i++){
   const words=source.slice(i,i+8);
   if(new Set(words.filter(x=>x.length>=4&&!stop.has(x))).size>=3)wanted.add(words.join(' '));
  }
  if(!wanted.size)return [];
  const matches=[], candidates=[], retrieval=self.OrigentisRetrieval, fuzzy=retrieval?.keys(text);
  for(const item of getItems(data)){
   const words=tokens(item.text), found=new Set();
   for(let i=0;i+8<=words.length;i++){
    const g=words.slice(i,i+8).join(' ');if(wanted.has(g))found.add(g);
   }
   if(found.size)matches.push({item,hits:found.size});
   else if(fuzzy){const hits=retrieval.count(fuzzy,item.text);if(hits>=3)candidates.push({item,hits});}
  }
  const order=(a,b)=>b.hits-a.hits||(a.item.url<b.item.url?-1:a.item.url>b.item.url?1:0), limit=({quick:3,standard:7,deep:12})[mode]||7;
  return [...matches.sort(order),...candidates.sort(order).slice(0,mode==='deep'?3:2)].slice(0,limit).map(x=>x.item);
 }
 async function load(path,limit){
  const r=await fetch(path,{credentials:'same-origin',signal:AbortSignal.timeout(7000)});
  if(!r.ok||!r.body||Number(r.headers.get('content-length'))>limit)throw Error('Academic corpus missing');
  const read=r.body.getReader(), d=new TextDecoder();let size=0,txt='';
  try{
   while(true){
    const x=await read.read();if(x.done)break;
    size+=x.value.byteLength;if(size>limit)throw Error('Academic corpus limit');
    txt+=d.decode(x.value,{stream:true});
   }
   const data=JSON.parse(txt+d.decode());

   return data;
  }finally{await read.cancel().catch(()=>{});}
 }
 // A shared 8-token span always has the same minimum across five 4-grams.
 // Hash hits only select shards. rank() verifies the original strings.
 function hash(key){
  let h=2166136261;
  for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),16777619);
  return h>>>0;
 }
 function fingerprints(text){
  const words=tokens(text), exact=new Set(), ring=[];
  for(let i=3;i<words.length;i++){
   ring[i%5]=hash(words.slice(i-3,i+1).join(' '));
   if(i>=7)exact.add(Math.min(...ring));
  }
  return [exact,new Set(Array.from(self.OrigentisRetrieval?.keys(text)||[],hash))];
 }
 function count(encoded,query){
  const bytes=atob(encoded);
  if(bytes.length%4)throw Error('Invalid shard index');
  let hits=0;
  for(let i=0;i<bytes.length;i+=4){
   const key=bytes.charCodeAt(i)*16777216+bytes.charCodeAt(i+1)*65536+bytes.charCodeAt(i+2)*256+bytes.charCodeAt(i+3);
   if(query.has(key))hits++;
  }
  return hits;
 }
 let pending;
 function states(state){return Object.values(catalog).map(v=>({name:v.label,state,sources:0}));}
 async function corpus(text,mode){
  try{
   const index=await(pending??=load('./academic/index.json',1500000));
   if(index.schema!==2||!index.items?.length||index.items.length>72)throw Error('Invalid corpus');
   const [exact,fuzzy]=fingerprints(text);
   const queue=index.items.map(row=>{
    if(!Object.hasOwn(catalog,row.provider)||!/^[a-f0-9]{64}$/.test(row.sha256))throw Error('Invalid shard');
    return {...row,a:count(row.exact,exact),b:count(row.fuzzy,fuzzy)};
   }).filter(x=>x.a||x.b>=3).sort((a,b)=>b.a-a.a||b.b-a.b);
   const failed=new Set(), items=[];
   async function fetchNext(){
    while(queue.length){
     const row=queue.shift();
     try{
      const data=await load('./academic/'+row.sha256+'.json',520000);
      const [item]=getItems(data);
      if(!item||item.provider!==row.provider||item.sha256!==row.sha256)throw Error('Invalid article');
      items.push(item);
     }catch{failed.add(row.provider);}
    }
   }
   await Promise.all([fetchNext(),fetchNext(),fetchNext()]);
   const hits=items.length?rank({schema:1,items},text,mode):[];
   return [hits,Object.entries(catalog).map(([provider,v])=>{
    const indexed=index.items.filter(x=>x.provider===provider).length;
    return {name:v.label,state:failed.has(provider)?'partial':indexed?'active':'unavailable',sources:hits.filter(x=>x.provider===provider).length,indexed};
   })];
  }catch{pending=null;return [[],states('unavailable')];}
 }
 self.OrigentisAcademic={rank,corpus,fingerprints,getItems,disabled:()=>[[],states('disabled')]};
})();
