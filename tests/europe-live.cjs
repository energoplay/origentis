const assert = require('node:assert/strict');
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const vm = require('node:vm');
const query='the door threshold would move';
const known='https://pmc.ncbi.nlm.nih.gov/articles/PMC7602790/';
const context={self:{},URL,URLSearchParams,AbortSignal,TextDecoder,setTimeout,fetch:async(url)=>{
 const u=new URL(url);
 // Isolate live Europe PMC discovery from other search providers; don't pre-seed the PMCID.
 if(u.host==='www.ebi.ac.uk'||(u.host==='eutils.ncbi.nlm.nih.gov' && u.pathname.endsWith('/efetch.fcgi'))){
  const b=execFileSync('curl',['-fsS','--max-time','25','-H','Origin: https://energoplay.github.io',u.href],{maxBuffer:1800000});
  return new Response(b);
 }
 return Response.json({query:{pages:[]},esearchresult:{idlist:[]}});
}};
vm.runInNewContext(fs.readFileSync('sources-v11.js','utf8'),context);
const py=(code,input)=>execFileSync('python',['-c',code],{input,encoding:'utf8'});
const parser=xml=>JSON.parse(py("import json,sys; from importlib.machinery import SourceFileLoader as L; print(json.dumps(L('jats','pmc-reader.txt').load_module().read_pmc(sys.stdin.read())))",xml));
(async()=>{
 const parts='In the example, the door threshold was not fixed; if a person kicked the door threshold, the door threshold would move, which indicated that the pilot would be tripped by the door threshold.';
 const [hits,coverage]=await context.self.OrigentisSources.discover([{query,lang:'en',start:0,end:query.length}],true,'standard',parts,parser);
 const hit=hits.find(x=>x.url===known);
 assert.ok(hit&&hit.text.length>20000&&hit.text.includes(parts));
 assert.equal(coverage.providers.find(x=>x.name==='Europe PMC').sources,1);
 const result=JSON.parse(py("import json,sys; from importlib.machinery import SourceFileLoader as L; d,s=json.load(sys.stdin); print(json.dumps(L('origmatcher','match.txt').load_module().analyze({'text':d},[s])))",JSON.stringify([parts,hit])));
 assert.ok(result.matches.length>0&&result.percent.borrowed>95);
 console.log('PASS: Europe PMC phrase search → open JATS → confirmed match',result.percent);
})().catch(err=>{console.error(err);process.exitCode=1;});
