'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const vm=require('node:vm');
const corpus=JSON.parse(fs.readFileSync('academic-corpus.json'));
let sent=0,manifests=0,broken=false;
const context={self:{},URL,atob,Response,AbortSignal,TextDecoder,fetch:async(url,settings)=>{
 assert.match(url,/^\.\/academic\/(index|[0-9a-f]{64})\.json$/);if(url.endsWith('index.json'))manifests++;assert.equal(settings.credentials,'same-origin');
 assert.equal(settings.method,undefined);assert.equal(settings.body,undefined);
 sent++;
 if(broken)return new Response('fail',{status:503});
 return Response.json(JSON.parse(fs.readFileSync(url)));
}};
const russian='Компьютерное'; // Do not seed any URLs in document text.
const belarusian='Мэта артыкула – выяўленне падабенстваў і адрозненняў у асвятленні НКС у беларускіх і польскіх медыя, што ў перспектыве можа стаць падставай для выпрацоўкі рэкамендацый па стварэнні этычнага кодэксу журналістаў і іншых актараў, якія працуюць з НКС1.';
const compile=()=>vm.runInNewContext(fs.readFileSync('academic-corpus.js','utf8'),context);
(async()=>{
 vm.runInNewContext(fs.readFileSync('retrieval.js','utf8'),context);
 compile();
 const discover=context.self.OrigentisAcademic.corpus;
 assert.equal(corpus.items.length,12);
 assert.equal(new Set(corpus.items.map(x=>x.doi)).size,corpus.items.length);
 for(const x of corpus.items){assert.equal(x.license,'https://creativecommons.org/licenses/by/4.0/');assert.ok(x.authors&&x.text.length>6000);}
 const [sources,states]=await discover(belarusian,'deep');
 assert.equal(states.length,4);
 assert.ok(states.every(x=>x.state==='active'));
 const src=sources.find(x=>x.url==='https://journals.umcs.pl/sb/article/view/17257');
 assert.ok(src&&src.text.includes(belarusian));
 const py=String.raw`from importlib.machinery import SourceFileLoader as L
import json,sys
d,s=json.load(sys.stdin)
r=L('a','match.txt').load_module().analyze({'text':d},s)
assert r['percent']['borrowed']>95 and r['matches'][0]['source_access']=='full_text',r
`;
 execFileSync('python',['-c',py],{input:JSON.stringify([belarusian,sources])});
 const bg=corpus.items.find(x=>x.url==='https://doklady.bsuir.by/jour/article/view/4344');
 const sample=bg.text.split('\n').find(x=>x.length>300);
 const [bgFound]=await discover(sample,'standard');
 assert.ok(bgFound.some(x=>x.url===bg.url));
 const bntu='Ячеистый бетон как негорючий минеральный звуко- и теплоизоляционный, а также конструкционный стеновой материал широко применяется в строительном производстве.';
 const bsu='Graphene- and carbon-based structures attract much attention from researchers due to the strong influence of growth methods on their electrical and other properties.';
 for(const [sample,url] of [[bntu,'https://sat.bntu.by/jour/article/view/2953'],[bsu,'https://elib.bsu.by/handle/123456789/338808']]){
  const [results]=await discover(sample,'deep');
  const match=results.find(x=>x.url===url);
  assert.ok(match&&match.license_evidence===url, 'actual article and license: '+url);
  execFileSync('python',['-c',py],{input:JSON.stringify([sample,[match]])});
 }
 const hacked=corpus.items.map(x=>({...x,license:'https://creativecommons.org/licenses/by-nc/4.0/'}));
 assert.equal(context.self.OrigentisAcademic.rank({schema:1,items:hacked},bntu,'deep').length,0);
 assert.ok(!context.self.OrigentisAcademic.rank({items:[{...bg,url:'https://example.com/tool'}]},sample,'standard').length);
 assert.equal(manifests,1,'immutable index reused within a worker');
 assert.ok(sent<13,'only selected papers loaded');
 const index=JSON.parse(fs.readFileSync('academic/index.json'));
 assert.equal(index.items.length,22);
 assert.equal(states.reduce((n,x)=>n+x.indexed,0),22);
 const counts={};
 for(const row of index.items){
   const item=JSON.parse(fs.readFileSync('academic/'+row.sha256+'.json')).items[0];
   assert.equal(require('node:crypto').createHash('sha256').update(item.text).digest('hex'),row.sha256);
   const excerpt=item.text.slice(Math.floor(item.text.length/2)).slice(0,500);
   const [results]=await discover(excerpt,'deep');
   assert.equal(results[0]?.url,item.url,item.doi);
   counts[item.lang]=(counts[item.lang]||0)+1;
 }
 console.log('Top-1 retrieval for 500-character midpoints:',counts);
 broken=true;
 const [missing,problems]=await discover(belarusian,'deep');
 assert.equal(missing.length,0);
 assert.ok(problems.some(x=>x.state==='partial'));
 broken=true; compile();
 const [nothing,status]=await context.self.OrigentisAcademic.corpus(russian,'quick');
 assert.equal(nothing.length,0);assert.ok(status.every(x=>x.state==='unavailable'));
 console.log('PASS: 22 CC BY academic works; original and new sources incl. BSU and BNTU; true matches; same-origin and failure.');
})().catch(err=>{console.error(err);process.exitCode=1;});
