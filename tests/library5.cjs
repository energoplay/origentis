const fs=require('node:fs'),z=require('node:zlib'),assert=require('node:assert/strict');
require('../library.js');
let bad=false;
global.fetch=async path=>new Response(bad&&path.endsWith('.bin')?'broken':fs.readFileSync(path));
(async()=>{
 for(const [lang,t] of Object.entries(require('../library/manifest.json').languages)){
  let ok=0,n=0;
  for(const f of t.shards){
   const rows=JSON.parse(z.gunzipSync(fs.readFileSync('library/'+f.sha+'.bin')));
   for(const r of rows)assert.equal(require('crypto').createHash('sha256').update(r.text).digest('hex'),r.sha256);
   const r=rows[Math.floor(rows.length/2)],s=r.text.slice(100,600);
   const [hits,state]=await OrigentisLibrary.corpus(s,'standard');
   if(hits[0]?.url===r.url)ok++;
   n++;
   assert.ok(state.indexed>=t.count);
  }
  console.log(lang,ok,n);
  assert.equal(ok,n);
 }
 bad=true;
 const [hits,state]=await OrigentisLibrary.corpus('Измерение скорости движения воздушных потоков во время летней экспедиции в горах','standard');
 assert.equal(state.state,'unavailable');assert.equal(hits.length,0);
})().catch(e=>{console.error(e);process.exitCode=1});
