const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const query='experimental measurements were performed under identical conditions';
const window={query,lang:'en',start:10,end:85};
const requests=[];
let fail=false;
const evidence={url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC7602790/',text:'confirmed full-text article',provider:'PubMed Central'};
const context={self:{},URL,URLSearchParams,AbortSignal,TextDecoder,setTimeout,fetch:async(url,options)=>{
 const u=new URL(url); requests.push([u,options]);
 if(u.host==='www.ebi.ac.uk'&&u.pathname.endsWith('/search')) {
  if(fail)return new Response('',{status:429});
  assert.equal(u.searchParams.get('query'),'"'+query+'" AND OPEN_ACCESS:y');
  return Response.json({resultList:{result:[{pmcid:'PMC7602790'},{pmcid:'invalid'},{pmcid:'PMC7602790'}]}});
 }
 if(u.host==='eutils.ncbi.nlm.nih.gov' && u.pathname.includes('esearch')) return Response.json({esearchresult:{idlist:['7602790']}});
 if(u.host==='eutils.ncbi.nlm.nih.gov' && u.pathname.includes('efetch')) return new Response('<articles>same source</articles>');
 return Response.json({query:{pages:[]}});
}};
vm.runInNewContext(fs.readFileSync('sources-v11.js','utf8'),context);
const parse=x=>x.includes('article')?[evidence]:[];
(async()=>{
 const D=context.self.OrigentisSources.discover;
 const [off,disabled]=await D([window],false,'standard','private document',parse);
 assert.equal(off.length,0); assert.equal(requests.length,0); assert.equal(disabled.providers.find(x=>x.name==='Europe PMC').state,'disabled');
 const [sources,coverage]=await D([window],true,'standard','private document',parse);
 assert.equal(sources.length,1); assert.equal(sources[0].url,evidence.url); assert.equal(sources[0].provider,'Europe PMC → PubMed Central');
 assert.equal(coverage.providers.find(x=>x.name==='Europe PMC').sources,1);
 assert.equal(requests.filter(([u])=>u.pathname.endsWith('/efetch.fcgi')).length,1);
 assert.ok(requests.every(([u,o])=>!u.href.includes('private')&&o.credentials==='omit'));
 fail=true;
 const [fallback,stats]=await D([window],true,'standard','private document',parse);
 assert.equal(fallback.length,1); assert.equal(fallback[0].provider,'PubMed Central');
 assert.equal(stats.providers.find(x=>x.name==='Europe PMC').state,'unavailable');
 fail=false;
 const [noProof,limited]=await D([window],true,'standard','private document',()=>[]);
 assert.equal(noProof.length,0); assert.equal(limited.providers.find(x=>x.name==='Europe PMC').state,'limited');
 console.log('PASS: consent, actual article, mirror dedupe, fallback on rate limit');
})().catch(err=>{console.error(err);process.exitCode=1;});
