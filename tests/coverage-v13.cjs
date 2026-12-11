const assert=require('node:assert/strict');
const fs=require('node:fs');const vm=require('node:vm');
const windows=Array.from({length:32},(_,i)=>({lang:'ru',query:'редкая строка контрольного научного материала номер '+i,keywords:'редкая строка контрольного материала '+i,start:i*100,end:i*100+80,page:i+1}));
const requests=[];const self={};
vm.runInNewContext(fs.readFileSync('sources-v11.js','utf8'),{self,URL,URLSearchParams,AbortSignal,TextDecoder,setTimeout,fetch:async(url,options)=>{
 const u=new URL(url);requests.push([u,options]);
 return Response.json({query:{pages:[]}});
}});
(async()=>{
 const D=self.OrigentisSources.discover;
 const [s,coverage]=await D(windows,true,'deep','test document',()=>[]);
 const wiki=requests.filter(([u])=>u.hostname.endsWith('wikipedia.org'));
 const lib=requests.filter(([u])=>u.hostname.endsWith('wikisource.org'));
 assert.equal(s.length,0); assert.equal(coverage.windows_searched,32);
 assert.equal(coverage.positions.filter(x=>x.checked).length,32);
 assert.ok(coverage.positions[31].checked);
 assert.ok(wiki.length<=44,'Wikimedia keyword retries have a hard cap');
 assert.ok(lib.length<=16,'Wikisource secondary sampling has a hard cap');
 assert.ok(requests.every(([u,o])=>!u.href.includes('test+document')&&o.credentials==='omit'));
 assert.ok(coverage.providers.every(p=>Number.isFinite(p.queries)));
 console.log('PASS: 32 windows, bounded work, no full document egress');
})().catch(e=>{console.error(e);process.exitCode=1;});
