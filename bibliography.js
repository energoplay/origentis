/* Crossref metadata only: DOI references, never counted as full-text evidence. */
(function(root){
'use strict';
async function lookup(text,online,fetcher=fetch){
 const state={name:'Crossref · библиографические сведения (не полные тексты)',state:online?'not_applicable':'disabled',sources:0,candidates:0,queries:0,failed:0};
 if(!online)return {state,items:[]};
 const ids=[...new Set((String(text||'').match(/10\.\d{4,9}\/[-._;()/:A-Z0-9]+/gi)||[]).map(x=>x.replace(/[.,;:)\]]+$/,'').toLowerCase()).filter(x=>x.length<=180))].slice(0,4);
 const items=[];
 for(const doi of ids){
  const c=new AbortController(),timer=setTimeout(()=>c.abort(),4500);state.queries++;
  try{const response=await fetcher('https://api.crossref.org/works/'+encodeURIComponent(doi),{signal:c.signal,credentials:'omit'});
   if(response.status===404)continue;if(!response.ok)throw Error('HTTP '+response.status);
   const v=(await response.json()).message;if(!v||String(v.DOI||'').toLowerCase()!==doi)throw Error('Invalid metadata');
   items.push({doi,title:String(v.title?.[0]||doi).slice(0,350),url:'https://doi.org/'+doi,year:Number.isInteger(v.published?.['date-parts']?.[0]?.[0])?v.published['date-parts'][0][0]:null});
  }catch{state.failed++}finally{clearTimeout(timer)}
 }
 state.candidates=items.length;if(ids.length)state.state=state.failed===ids.length?'unavailable':state.failed?'limited':'active';
 return {state,items};
}
root.OrigentisBibliography={lookup};
})(self);
