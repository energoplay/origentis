const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const pool=require('../public-corpus.json');
const env={self:{},URL,URLSearchParams,AbortSignal,TextDecoder,setTimeout};
for(const file of ['retrieval.js','sources-v11.js']){
 const code=fs.readFileSync((process.argv[2]||".")+"/"+file,"utf8");
 if(process.argv[2]){global.self=env.self;vm.runInThisContext(code);}else vm.runInNewContext(code,env);
}
const {discover,localRank}=env.self.OrigentisSources;
async function test(){
 let calls=0;
 env.fetch=async (url,opts)=>{
  assert.equal(opts.cache,'no-store');
  calls++;
  if(new URL(url).hostname.includes('wikisource'))return Response.json({});
  return Response.json({query:{pages:[]}});
 };
 const windows=[0,5].map(i=>({lang:'ru',query:'научные материалы контрольного эксперимента номер '+i,keywords:'материалы эксперимента',start:i,end:i+10}));
 const [hits,c]=await discover(windows,true,'standard','📊'+'a'.repeat(15),()=>[]);
 assert.equal(calls,5); // two wiki lookups, one shared keyword fallback, two bad library lookups
 assert.equal(c.searched_chars,15);assert.equal(c.document_chars,16);
 assert.equal(c.windows_relevant,0);assert.equal(hits.length,0);
 assert.equal(c.providers.find(p=>p.name==='Викитека').state,'unavailable');
 const phrase='Контрольный образец содержит редкую последовательность результатов';
 const body=(phrase+' для проверки дополнительной страницы источника. ').repeat(3);
 let pulled=false;
 env.fetch=async url=>{
  const u=new URL(url),q=u.searchParams;
  if(u.hostname.includes('wikisource'))return Response.json({query:{pages:[]}});
  const first={pageid:1,title:'Unrelated',fullurl:u.origin+'/wiki/Unrelated',extract:'Unrelated material describing regional history and customs. '.repeat(5)};
  if(q.get('pageids')==='2'){
   pulled=true;
   return Response.json({query:{pages:[{pageid:2,title:'Relevant',fullurl:u.origin+'/wiki/Relevant',extract:body}]}});
  }
  if(q.has('gsrsearch')&&!q.get('gsrsearch').startsWith('"')){
   assert.equal(q.get('gsrlimit'),'3');
   return Response.json({query:{pages:[first,{pageid:2}]}});
  }
  return Response.json({query:{pages:[first]}});
 };
 const [second,coverage]=await discover([{lang:'ru',query:phrase,keywords:'редкая последовательность результатов',start:0,end:phrase.length}],true,'standard',phrase,()=>[]);
 assert.ok(pulled);
 assert.ok(second.some(row=>row.text===body));
 assert.equal(coverage.windows_relevant,1);

}
function benchmark(){
 // Uniform sampling by language, deterministic midpoint passage. Large pool is always intact.
 for(const lang of ['ru','be','en']){
  const rows=pool.items.filter(v=>v.url.startsWith('https://'+lang+'.'));
  let top1=0,top4=0,count=0;
  for(let i=0;i<4;i++){
   const ref=rows[Math.floor(rows.length*i/4)], words=ref.text.match(/[\p{L}\p{N}]+/gu), start=Math.floor(words.length/2);
   const excerpt=words.slice(start,start+80);
   for(const query of [excerpt,excerpt.filter((_,k)=>k%4!==0)]){
    const hits=localRank(pool,query.join(' '),4);
    if(hits[0]===ref)top1++;
    if(hits.includes(ref))top4++;
    count++;
   }
  }
  console.log({lang,count,top1,top4});
 }
}
if(!process.argv[2])test().catch(e=>{console.error(e);process.exitCode=1;});
if(process.argv[2])benchmark();
