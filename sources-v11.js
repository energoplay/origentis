'use strict';
(() => {
 const labels={wiki:'Википедия',library:'Викитека',books:'Викиучебник',university:'Викиверситет',pmc:'PubMed Central',europe:'Europe PMC',rfc:'RFC Editor',europeFull:'Europe PMC · полный текст XML'};
 const domains={wiki:'wikipedia.org',library:'wikisource.org',books:'wikibooks.org',university:'wikiversity.org'};
 const uiCorpus='Белорусские темы · локальный индекс';
 const stop=new Set('на по из и или для этот это такое также была были after that with from about house their гэты гэта гэтых яна яны сваё былі часам'.split(' '));
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const wordlist=t=>Array.from(t.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[\u0301\u00ad\u200b\u200c\u200d\u2060\ufeff]/gu,'').replace(/(\p{L})-\r?\n(?=\p{Ll})/gu,'$1').matchAll(/[\p{L}\p{N}]+/gu),m=>m[0]);

 async function readResponse(url,max,attempts=1,deadline){
  for(let n=0;n<attempts;n++){
   const ms=deadline?Math.min(8500,deadline-Date.now()):8500;
   if(ms<=0)throw new Error('Search deadline');
   let response;try{response=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(ms)});}catch(e){if(n+1<attempts&&(!deadline||deadline-Date.now()>500)){await sleep(330);continue;}throw e;}
   if(!response.ok){
    if(n===0&&attempts>1&&[502,503,504].includes(response.status)){await sleep(330);continue;}
    throw new Error('HTTP '+response.status);
   }
   if(Number(response.headers.get('content-length'))>max)throw new Error('Source limit');
   const rd=response.body?.getReader();
   if(!rd)throw new Error('Source stream unavailable');
   let size=0,txt='';const dec=new TextDecoder();
   try{
    while(true){
     const x=await rd.read();if(x.done)return txt+dec.decode();
     size+=x.value.byteLength;if(size>max)throw new Error('Source limit');txt+=dec.decode(x.value,{stream:true});
    }
   }finally{await rd.cancel().catch(()=>{});}
  }
 }
 const json=async (u,max=950000,attempts=1,deadline)=>JSON.parse(await readResponse(u,max,attempts,deadline));
 function wikiParams(window,type,useTerms=false){
   const lang=['ru','be','en','uk','pl'].includes(window.lang)?window.lang:'ru';
   const domain=lang+'.'+domains[type];
   const p={action:'query',format:'json',formatversion:'2',origin:'*',
     generator:'search',gsrsearch:useTerms?window.keywords:'"'+window.query+'"',gsrnamespace:'0',
     gsrlimit:useTerms?'3':'1',prop:'extracts|info',explaintext:'1',exsectionformat:'plain',inprop:'url',redirects:'1',maxlag:'5'};
   return [domain,'https://'+domain+'/w/api.php?'+new URLSearchParams(p)];
 }
 async function wiki(window,type,keywordFallback,deadline,cache){
  const pull=async(terms)=>{
   const [domain,url]=wikiParams(window,type,terms);
   // Share duplicate keyword lookups only inside this check.
   if(!cache.has(url))cache.set(url,json(url,950000,2,deadline));
   const v=await cache.get(url);
   if(!v?.query?.pages&&v?.batchcomplete!==true&&!v?.error)throw Error('Missing MediaWiki data');
   if(v.error)throw new Error('MediaWiki API '+String(v.error.code));
   const pages=(v?.query?.pages||[]).slice(0,3);
   // MediaWiki may return a full extract for only the first search result.
   // Request the remaining articles by ID, without resending the phrase.
   if(terms)for(let i=0;i<pages.length;i++){
    const page=pages[i];
    if(page.extract||!Number.isSafeInteger(page.pageid))continue;
    const endpoint='https://'+domain+'/w/api.php?'+new URLSearchParams({
     action:'query',format:'json',formatversion:'2',origin:'*',
     pageids:String(page.pageid),prop:'extracts|info',explaintext:'1',
     exsectionformat:'plain',inprop:'url',maxlag:'5'
    });
    try{
     if(!cache.has(endpoint))cache.set(endpoint,json(endpoint,950000,1,deadline));
     pages[i]=(await cache.get(endpoint))?.query?.pages?.[0]||page;
    }catch{/* Preserve the other candidates. */}
   }
   return pages.flatMap(article=>{
     if(typeof article.extract!=='string'||article.extract.length<120||article.extract.length>280000||typeof article.fullurl!=='string')return [];
     let u;try{u=new URL(article.fullurl);}catch{return [];}
     if(u.host!==domain||u.protocol!=='https:'||u.username||u.password)return [];
     // Exclude tables of contents, navigation stubs and unrelated keyword
     // matches in the educational projects. A returned title is never evidence.
     if((type==='books'||type==='university')&&!termsNearby(window.query,wordlist(article.extract)))return [];
     return [{title:article.title||domain,url:u.href,text:article.extract,provider:labels[type],revision_at:article.touched||null}];
   });
  };
  const full=await pull(false);
  if(keywordFallback&&window.keywords&&!full.some(row=>termsNearby(window.query,wordlist(row.text)))){
   try{return [...full,...await pull(true)];}catch{if(!full.length)throw Error('Keyword search unavailable');}
  }
  return full;
 }
 let lastNcbi=0;
 async function ncbi(path,params,deadline){
  // Fewer than three requests per second without an API key.
  const due=Math.max(Date.now(),lastNcbi+390);
  if(deadline&&due>=deadline)throw new Error('Search deadline');
  lastNcbi=due;
  await sleep(Math.max(0,due-Date.now()));
  return await readResponse('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/'+path+'?'+new URLSearchParams({db:'pmc',tool:'origentis',...params}),1800000,1,deadline);
 }
 async function pmc(window,deadline){
  const j=JSON.parse(await ncbi('esearch.fcgi',{term:'"'+window.query+'" AND open access[filter]',retmode:'json',retmax:2},deadline));
  if(j.error||!Array.isArray(j.esearchresult?.idlist)) throw new Error('Invalid PMC search');
  return j.esearchresult.idlist.map(String).filter(x=>/^\d{1,12}$/.test(x));
 }
 const europeBase='https://www.ebi.ac.uk/europepmc/webservices/rest/';
 async function europe(window,deadline){
  // window.query was selected locally; reject operators and do not send extra text.
  if(!/^[\p{L}\p{N} ’'\-]{1,210}$/u.test(window.query)||window.query.split(/ +/).length>8)throw new Error('Invalid query window');
  const u=europeBase+'search?'+new URLSearchParams({query:'"'+window.query+'" AND OPEN_ACCESS:y',format:'json',pageSize:'3'}).toString().replace(/%[0-9A-F]{2}/g,x=>x.toLowerCase());
  const j=await json(u,200000,2,deadline);
  if(!Array.isArray(j.resultList?.result))throw new Error('Invalid Europe PMC search');
  return j.resultList.result.map(x=>typeof x.pmcid==='string'&&/^PMC[1-9]\d{4,11}$/.test(x.pmcid)?x.pmcid.slice(3):null).filter(Boolean);
 }
 const pmcURL=id=>'https://pmc.ncbi.nlm.nih.gov/articles/PMC'+id+'/';
 async function rfc(num,deadline){
  const url='https://www.rfc-editor.org/rfc/rfc'+num+'.txt';
  const text=await readResponse(url,750000,2,deadline);
  if(!new RegExp('(?:RFC|Request for Comments:)\\s*'+num+'\\b','i').test(text.slice(0,8000)))throw new Error('Invalid RFC response');
  return {title:'RFC '+num,url,text,provider:labels.rfc};
 }
 function rfcIDs(text){
  return [...new Set(Array.from(text.matchAll(/\bRFC[ \t-]*([1-9]\d{0,4})\b/gi),m=>m[1]))].slice(0,4);
 }
 function localRank(corpus,text,limit){
   const source=wordlist(text), grams=new Set();
   // Seven words, as in the final matcher. Repetition never boosts rank.
   for(let i=0;i+7<=source.length;i++){
    const g=source.slice(i,i+7);
    if(new Set(g.filter(x=>x.length>=4&&!stop.has(x))).size>=3)grams.add(g.join(' '));
   }
   const matches=[], candidates=[], retrieval=self.OrigentisRetrieval;
   const fuzzy=retrieval?.shingles(source,true), df=new Map();
   const items=corpus?.items||[];
   for(const v of items){
    if(typeof v?.text!=='string'||typeof v.url!=='string'||v.text.length>125000)continue;
    let u;try{u=new URL(v.url);}catch{continue;}
    if(u.protocol!=='https:'||u.username||u.password||!/^(be|ru|en)\.wikipedia\.org$/.test(u.host))continue;
    const w=wordlist(v.text), exact=new Set();
    for(let i=0;i+7<=w.length;i++){
      const key=w.slice(i,i+7).join(' ');
      if(grams.has(key))exact.add(key);
    }
    if(exact.size){matches.push({v,hits:exact.size});continue;}
    if(!fuzzy)continue;
    const candidate=retrieval.shingles(w,true), shared=[];
    let tri=0;
    for(const k of candidate.triples)if(fuzzy.triples.has(k))tri++;
    for(const k of candidate.pairs){
     if(!fuzzy.pairs.has(k))continue;
     shared.push(k);
     df.set(k,(df.get(k)||0)+1);
    }
    if(tri>=3||shared.length>=6)candidates.push({v,tri,shared});
   }
   // Adjacent stem pairs survive sparse edits. Downrank pairs common to many articles.
   for(const c of candidates)c.hits=c.shared.reduce((n,k)=>n+Math.log((items.length+1)/df.get(k)),c.tri);
   const order=(a,b)=>b.hits-a.hits||(a.v.url<b.v.url?-1:1);
   return [...matches.sort(order),...candidates.sort(order).slice(0,2)].slice(0,limit).map(x=>x.v);
 }
 let pendingCorpus;
 async function loadCorpus(){
   const r=await fetch('./public-corpus.json',{credentials:'same-origin',signal:AbortSignal.timeout(7000)});
   if(!r.ok)throw Error('Local corpus not served');
   const a=await r.json();if(!Array.isArray(a.items)||a.items.length<1||a.items.length>140)throw Error('Corpus missing or too large');
   return a;
 }
 async function corpus(text,mode){
  try{
   const a=await(pendingCorpus??=loadCorpus());
   const results=localRank(a,text,{quick:4,standard:7,deep:10}[mode]);
   return [results,{name:uiCorpus,state:'active',sources:results.length,indexed:a.items.length}];
  } catch{pendingCorpus=null;return [[],{name:uiCorpus,state:'unavailable',sources:0}];}
 }
 // Signals of topical relevance in successfully retrieved bodies, not evidence of copying.
 // A hint must have at least three distinct non-generic query terms in a short context.
 const coverageStop=new Set([...stop,...'все как что это для при или над без был была быть мы они нас его нее этот также якія гэтага гэтых будзь алё калі яны кожны was were been that this some have has each such those these where would could should which there their about they your our many will only more most very into over under than from them through'.split(' ')]);
 function termsNearby(query,bodyWords){
  const terms=new Set(wordlist(query).filter(t=>t.length>=4&&/\p{L}/u.test(t)&&!coverageStop.has(t)));
  if(terms.size<3)return false;
  const last=new Map();
  for(let i=0;i<bodyWords.length;i++){
   const term=bodyWords[i];
   if(!terms.has(term))continue;
   last.set(term,i);
   for(const [key,pos] of last)if(i-pos>=30)last.delete(key);
   if(last.size>=Math.max(3,Math.ceil(terms.size/2)))return true;
  }
  return false;
 }
 function across(a,count){
  const n=Math.min(a.length,count);
  return new Set(Array.from({length:n},(_,i)=>a[n===1?Math.floor(a.length/2):Math.round(i*(a.length-1)/(n-1))]));
 }
 async function discover(windows,online,mode,doc,parsePMC,onProgress=()=>{}){
  const budget={quick:8,standard:21,deep:36}[mode], maxChars={quick:850000,standard:1800000,deep:3200000}[mode];
  const deadline=Date.now()+{quick:16000,standard:32000,deep:57000}[mode], searchDeadline=deadline-8500;
  const states=Object.fromEntries(Object.keys(labels).map(key=>[key,{name:labels[key],state:online?'not_applicable':'disabled',sources:0,queries:0,failed:0}]));
  const wikiCache=new Map(),jobs=[],worked=new Set(), sourceIDs=[], sources=[],warnings=[];
  const citations=online?rfcIDs(doc):[];
  if(online){
   const eligible=windows.map((w,i)=>w.lang==='en'?i:-1).filter(i=>i>=0);
   const allIndices=windows.map((w,i)=>i);
   const pmcSubset=across(eligible,{quick:1,standard:3,deep:6}[mode]);
   const europeSubset=across(eligible,{quick:1,standard:2,deep:4}[mode]);
   const librarySubset=across(allIndices,{quick:2,standard:5,deep:12}[mode]);
   // Additional projects accept exact phrases only. Never expand the union of
   // transmitted spans or send the whole text to a new service.
   const extra=windows.length>=3?{quick:0,standard:2,deep:5}[mode]:0;
   const books=across(allIndices.filter(i=>['ru','be','en'].includes(windows[i].lang)),extra);
   const university=across(allIndices.filter(i=>['ru','en'].includes(windows[i].lang)),extra);
   const keywordSubset=across(allIndices,{quick:0,standard:4,deep:12}[mode]);
   // Start with anchors across the document. Tight network deadlines should not
   // turn a deep check into a prefix-only check.
   const anchors=[...across(allIndices,Math.min(8,allIndices.length))];
   // Give both ends and the centre a chance even if the first requests stall.
   const priority=[...across(anchors,Math.min(3,anchors.length))];
   anchors.sort((a,b)=>Number(priority.includes(b))-Number(priority.includes(a)));
   const used=new Set(anchors);
   const ordered=[...anchors,...allIndices.filter(i=>!used.has(i))];
   for(const i of priority)jobs.push(['wiki',i,keywordSubset.has(i)]);
   for(const n of citations)jobs.push(['rfc',n]);
   for(const i of ordered){
    if(!priority.includes(i))jobs.push(['wiki',i,keywordSubset.has(i)]);
    if(librarySubset.has(i))jobs.push(['library',i,false]);
    if(books.has(i))jobs.push(['books',i,false]);
    if(university.has(i))jobs.push(['university',i,false]);
    if(pmcSubset.has(i))jobs.push(['pmc',i]);
    if(europeSubset.has(i))jobs.push(['europe',i]);
   }
  }
  const collected=new Array(jobs.length);let next=0,finishedJobs=0;
  onProgress({searchTasksDone:0,searchTasksTotal:jobs.length,fragmentsChecked:0});
  await Promise.all(Array.from({length:Math.min(5,jobs.length)},async ()=>{
   for(let n=next++;n<jobs.length;n=next++){
    const [type,i,keywords]=jobs[n];
    try{
     if(Date.now()>=searchDeadline)throw new Error('Search deadline');
     if(type==='pmc')collected[n]=await pmc(windows[i],searchDeadline);
     else if(type==='europe')collected[n]=await europe(windows[i],searchDeadline);
     else if(type==='rfc')collected[n]=[await rfc(i,searchDeadline)];
     else collected[n]=await wiki(windows[i],type,keywords,searchDeadline,wikiCache);
     states[type].queries++;
     if(type!=='rfc')worked.add(i);
    }catch{states[type].failed++;}
    finally{finishedJobs++;onProgress({searchTasksDone:finishedJobs,searchTasksTotal:jobs.length,fragmentsChecked:worked.size});}
   }
  }));
  const pools={wiki:[],library:[],books:[],university:[],pmc:[],europe:[],rfc:[]}, europeanIDs=[];
  for(let i=0;i<jobs.length;i++){
   const type=jobs[i][0];
   if(type==='pmc')sourceIDs.push(...(collected[i]||[]));else if(type==='europe')europeanIDs.push(...(collected[i]||[]));else pools[type].push(...(collected[i]||[]));
  }
  const explicitPMC=online?Array.from(doc.matchAll(/\bPMC[ \t-]*([1-9]\d{4,11})\b/gi),m=>m[1]).slice(0,5):[];
  // Alternate results from the two indices within one full-text budget.
  const ep=new Set(europeanIDs), queue=[];
  for(let i=0;i<Math.max(europeanIDs.length,sourceIDs.length);i++){
   if(europeanIDs[i])queue.push(europeanIDs[i]);
   if(sourceIDs[i])queue.push(sourceIDs[i]);
  }
  const uniqIDs=[...new Set([...explicitPMC,...queue])].slice(0,mode==='deep'?6:4);
  states.europe.candidates=ep.size;
  if(uniqIDs.length){
   try{
    const xml=await ncbi('efetch.fcgi',{id:uniqIDs.join(','),retmode:'xml'},deadline);
    const found=parsePMC(xml);states.pmc.queries++;
    if(!Array.isArray(found))throw new Error('Invalid PMC full text');
    // Keep only openly licensed journal text; metadata and abstract are not sources.
    for(const source of found){
     const id=uniqIDs.find(id=>source.url===pmcURL(id));
     if(!id)continue;
     if(ep.has(id))pools.europe.push({...source,provider:'Europe PMC → PubMed Central'});
     else pools.pmc.push(source);
    }
    const available=new Set([...pools.pmc,...pools.europe].map(x=>x.url));
    if(uniqIDs.some(id=>!available.has(pmcURL(id))))states.pmc.failed++;
    if(uniqIDs.some(id=>ep.has(id)&&!available.has(pmcURL(id))))states.europe.failed++;
   }catch{states.pmc.failed++;if(uniqIDs.some(id=>ep.has(id)))states.europe.failed++;}
  }
  // Independent official OA endpoint; only IDs already discovered, no extra document text.
  const have=new Set([...pools.pmc,...pools.europe].map(x=>x.url));
  const missing=uniqIDs.filter(id=>!have.has(pmcURL(id))).slice(0,mode==='deep'?3:2);
  if(missing.length&&Date.now()<deadline){
   await Promise.all(missing.map(async id=>{
    try{
     if(Date.now()>=deadline)throw Error('Search deadline');
     const xml=await readResponse(europeBase+'PMC'+id+'/fullTextXML',1800000,1,deadline);
     const found=parsePMC(xml);
     const body=Array.isArray(found)?found.find(x=>x.url===pmcURL(id)):null;
     if(!body)throw Error('No licensed body');
     states.europeFull.queries++;pools.europe.push({...body,provider:labels.europeFull});
    }catch{states.europeFull.failed++;}
   }));
  }
  let chars=0, excluded=0;
  const seen=new Set(), schedule=['rfc','europe','pmc','wiki','library','books','university'];
  while(sources.length<budget&&schedule.some(t=>pools[t].length)){
   for(const t of schedule){
    let x;
    do{x=pools[t].shift();}while(x&&seen.has(x.url));
    if(x&&sources.length<budget){
     seen.add(x.url);
     if(chars+x.text.length<=maxChars){chars+=x.text.length;sources.push(x);if(x.provider===labels.europeFull)states.europeFull.sources++;else states[t].sources++;}
     else{excluded++;}
    }
   }
  }
  if(excluded||schedule.some(t=>pools[t].length))warnings.push('Часть найденных материалов не включена: достигнут лимит объёма или количества источников.');
  for(const s of Object.values(states))if(online&&(s.queries||s.failed))s.state=s.queries?(s.failed?'limited':'active'):'unavailable';
  if(!online)warnings.push('Фразы не отправлялись: внешний поиск выключен.');
  else if(!windows.length&&!citations.length)warnings.push('Не удалось выбрать безопасные короткие фрагменты для внешнего поиска.');
  else if(worked.size<windows.length||Object.values(states).some(s=>s.failed))warnings.push('Часть внешних запросов или полных текстов недоступна.');
  const selected=new Map(sources.map(v=>[v.url,v])), mapped=new Map(), cached=new Map(), relevantBodies=new Set();
  for(let j=0;j<jobs.length;j++){
   const [type,i]=jobs[j];if(type==='rfc')continue;
   for(const x of (collected[j]||[])){
    const url=typeof x==='string'?pmcURL(x):x.url, source=selected.get(url);
    if(!source)continue;
    if(!cached.has(url)){
     const words=wordlist(source.text);
     cached.set(url,{words,key:words.join(' ')});
    }
    const tokenBody=cached.get(url);
    if(termsNearby(windows[i].query,tokenBody.words)){
     mapped.set(i,true);relevantBodies.add(tokenBody.key);
    }
   }
  }
  const docLength=Array.from(doc).length;
  // Span coverage includes punctuation inside the selected window, no double count.
  let searchedChars=0,last=0;
  for(const {start,end} of [...worked].map(i=>windows[i]).sort((a,b)=>a.start-b.start)){
   if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>docLength||end<=start)continue;
   searchedChars+=Math.max(0,end-Math.max(last,start));last=Math.max(last,end);
  }
  const groups=new Set([...mapped.keys()].map(i=>Math.min(2,Math.floor(((windows[i].start+windows[i].end)/2)*3/(docLength||1)))));
  return [sources,{providers:Object.values(states),warnings,windows_total:windows.length,windows_searched:worked.size,
    document_chars:docLength,searched_chars:searchedChars,windows_relevant:mapped.size,web_distinct_relevant:relevantBodies.size,regions_relevant:groups.size,
    positions:windows.map((w,i)=>({start:w.start,end:w.end,page:w.page??null,checked:worked.has(i),relevant:mapped.has(i)})),semantic_state:'not_configured'}];
 }
 self.OrigentisSources={discover,corpus,localRank};
})();
