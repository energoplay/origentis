const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const selfObj={};let full=0;let licensed=true;
const article={url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC7602790/',title:'Control',text:'full licensed body '.repeat(60)};
vm.runInNewContext(fs.readFileSync('sources-v11.js','utf8'),{self:selfObj,URL,URLSearchParams,AbortSignal,TextDecoder,setTimeout,fetch:async(url)=>{
const u=new URL(url);
if(u.pathname.endsWith('/search'))return Response.json({resultList:{result:[{pmcid:'PMC7602790'}]}});
if(u.pathname.endsWith('esearch.fcgi'))return Response.json({esearchresult:{idlist:['7602790']}});
if(u.pathname.endsWith('efetch.fcgi'))return new Response('',{status:429});
if(u.pathname.endsWith('/fullTextXML')){full++;return new Response('<article>control</article>');}
return Response.json({query:{pages:[]}});
}});
(async()=>{const D=selfObj.OrigentisSources.discover,win={query:'experimental measurements were performed under identical conditions',lang:'en',start:0,end:73};const parse=x=>licensed&&x.includes('article')?[article]:[];
let [s,c]=await D([win],true,'standard','private document',parse);assert.equal(s.length,1);assert.equal(full,1);assert.equal(c.providers.find(x=>x.name.includes('полный текст XML')).sources,1);
licensed=false;[s,c]=await D([win],true,'standard','private document',parse);assert.equal(s.length,0);assert.equal(c.providers.find(x=>x.name.includes('полный текст XML')).state,'unavailable');
console.log('PASS independent Europe PMC fullTextXML fallback (mocked network), licensed-only evidence');
})().catch(e=>{console.error(e);process.exitCode=1;});
