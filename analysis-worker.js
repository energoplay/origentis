'use strict';
importScripts('./pyodide.js','./retrieval.js','./sources-v11.js','./academic-corpus.js','./score-policy.js','./ai-style.js','./bibliography.js');
const readComponent = async path=>{
 const r=await fetch(path,{credentials:'same-origin',signal:AbortSignal.timeout(20000)}); if(!r.ok)throw Error('Не удалось загрузить компоненты анализа.'); return r.text();
};
const stages=(stage,step,stats,limitedStep)=>postMessage({state:'running',stage,step,stats,limitedStep});
self.onmessage=async({data})=>{
 try{
  stages('Запускаем локальное ядро анализа',1);
  const [py,matcher,extractor,positioner,pmcReader,insights]=await Promise.all([
    loadPyodide({indexURL:new URL('./',self.location.href).href}), readComponent('match.txt'),readComponent('extract.txt'),readComponent('windows.txt'),readComponent('pmc-reader.txt'),readComponent('core-insights.txt').catch(()=>null)
  ]);
  py.FS.writeFile('/tc_match.py',matcher);
  py.FS.writeFile('/tc_extract.py',extractor);
  py.FS.writeFile('/tc_windows.py',positioner);
  py.FS.writeFile('/tc_pmc.py',pmcReader);if(insights)py.FS.writeFile('/tc_insights.py',insights);
  py.runPython("import sys, json, re, hashlib\nsys.path.insert(0,'/')\nfrom tc_extract import extract\nfrom tc_match import analyze\nfrom tc_windows import windows\nfrom tc_pmc import read_pmc");
  const mode=['quick','standard','deep'].includes(data.mode)?data.mode:'standard',limit={quick:6,standard:14,deep:32}[mode];
  async function extractFile(file){
   py.FS.writeFile('/document-buffer.bin',new Uint8Array(await file.arrayBuffer()));
   py.globals.set('file_name',file.name);
   try{return JSON.parse(py.runPython("with open('/document-buffer.bin','rb') as f: _buf=f.read()\njson.dumps(extract(file_name, _buf),ensure_ascii=False)"));}
   finally{py.FS.unlink('/document-buffer.bin');py.globals.delete('_buf');}
  }
  stages('Извлекаем текст документа',1);
  const document=data.doc||await extractFile(data.file);
  const text=document.text;
  if(!text?.trim()||!/[\p{L}\p{N}]/u.test(text))throw Error('В документе нет читаемого текста.');
  stages('Подготовка текста и локальных источников',2,{words:(text.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu)||[]).length,pagesTotal:document.pages??null,blocks:document.blocks?.length??null},document.unreadable_pages?.length?1:undefined);
  if(document.text.length>600000)throw Error('Текст превысил лимит веб-версии; результат не рассчитан.');
  const local=[],warnings=[...(document.warnings||[])];const timings={};const started=performance.now();
  for(const file of data.sourceFiles){
   try {
    const source=await extractFile(file);
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source.text));
    const hash=Array.from(new Uint8Array(digest),c=>c.toString(16).padStart(2,'0')).join('');
    local.push({title:file.name,url:'local:sha256:'+hash,text:source.text,provider:'Локальные TXT'});
   } catch {warnings.push('Не удалось прочитать один из TXT-источников.');}
  }
  py.globals.set('check_text',document.text);py.globals.set('search_limit',limit);
  py.globals.set('blocks_json',JSON.stringify(document.blocks||[]));
  const fragments=data.online?JSON.parse(py.runPython("json.dumps(windows(check_text, search_limit, json.loads(blocks_json)),ensure_ascii=False)")):[];
  stages(data.online?'Ищем доступные полные тексты источников':'Ищем доступные локальные источники',3,{fragmentsTotal:fragments.length});
  const parser=xml=>{
   py.globals.set('pmc_xml',xml);
   try{return JSON.parse(py.runPython("json.dumps(read_pmc(pmc_xml),ensure_ascii=False)"));}
   finally{py.globals.delete('pmc_xml');}
  };
  const compact=navigator.deviceMemory<=2||navigator.hardwareConcurrency<=2;
  const wide=navigator.deviceMemory>4&&navigator.hardwareConcurrency>4;
  const libraryPromise=(async()=>{
   if(!data.useCorpus)return [[],null];
   importScripts('./library.js');
   return self.OrigentisLibrary.corpus(text,mode,compact?1:wide?3:2);
  })();
  const corpusPromise=data.useCorpus?self.OrigentisSources.corpus(document.text,mode):Promise.resolve([[],{name:'Белорусские темы · локальный индекс',state:'disabled',sources:0}]);
  const academicPromise=data.useCorpus?self.OrigentisAcademic.corpus(document.text,mode):self.OrigentisAcademic.disabled();
  const safe=(promise,fallback)=>Promise.resolve(promise).catch(()=>fallback);
  const unavailable={name:'Внешний поиск',state:'unavailable',sources:0};
  const [[remote,coverage],[indexed,indexState],[academic,academicStates],[extra,extraState],bibliography]=await Promise.all([
   safe(self.OrigentisSources.discover(fragments,data.online,mode,document.text,parser,stats=>stages('Поиск в доступных источниках',3,stats)),[[],{providers:[unavailable],warnings:['Внешний поиск прерван. Локальные материалы и остальные модули сохранены.'],windows_total:fragments.length,windows_searched:0,windows_relevant:0,web_distinct_relevant:0,regions_relevant:0,positions:[]}]),safe(corpusPromise,[[],{name:'Локальный индекс',state:'unavailable',sources:0}]),safe(academicPromise,[[],[{name:'Академическая коллекция',state:'unavailable',sources:0}]]),safe(libraryPromise,[[],{name:'Wikipedia · архив',state:'unavailable',sources:0}]),safe(self.OrigentisBibliography.lookup(document.text,data.online),{state:{name:'Crossref',state:'unavailable',sources:0,failed:1},items:[]})]);
  coverage.providers.push(bibliography.state);coverage.bibliography=bibliography.items;
  if(bibliography.state.failed)coverage.warnings.push('Часть библиографических DOI Crossref недоступна; метаданные не влияют на процент.');
  const localStates=[indexState,...academicStates];
  if(extraState)localStates.push(extraState);
  coverage.providers.unshift(...localStates);
  coverage.local_indexed=localStates.reduce((n,x)=>n+(x.indexed||0),0);
  coverage.profile=compact?'compact':wide?'extended':'standard';
  const pages=new Set(), sampled=new Set();
  for(const block of document.blocks||[])if(block.page!=null)pages.add(block.page);
  for(const w of coverage.positions||[])if(w.checked&&w.page!=null)sampled.add(w.page);
  coverage.document_pages=document.pages??null;
  coverage.sample_limit=data.online?limit:0;
  coverage.pages_relevant=new Set(coverage.positions.filter(x=>x.relevant&&x.page!=null).map(x=>x.page)).size;
  coverage.pages_selected=new Set(fragments.map(w=>w.page).filter(p=>p!=null)).size;
  coverage.extracted_pages=pages.size||null;coverage.sampled_pages=sampled.size;
  coverage.providers.unshift({name:'Локальные TXT',state:local.length?'active':'not_configured',sources:local.length});
  const all=[...new Map([...remote,...indexed,...academic,...extra,...local].map(x=>[x.url,x])).values()];
  coverage.full_texts=all.length;
  warnings.push(...coverage.warnings);
  warnings.push('Веб-версия: поиск ограничен указанными источниками; общего веб-индекса нет.');
  stages('Сопоставляем текст и проверяем совпадения',4,{sources:all.length,fragmentsChecked:coverage.windows_searched,fragmentsTotal:coverage.windows_total},coverage.providers.some(p=>['unavailable','limited','error'].includes(p.state))||!all.length?3:undefined);
  timings.source_preparation_ms=Math.round(performance.now()-started);const matchStart=performance.now();
  py.globals.set('tc_data',JSON.stringify({document,all,mode}));
  let r,matchFailed=false;
  try{r=JSON.parse(py.runPython(`
x=json.loads(tc_data)
d=x['document']
a=analyze(d,x['all'],mode=x['mode'])
t=d['text']
a.update(pages=d.get('pages'),words=len(re.findall(r"[^\\W_]+(?:[-’'][^\\W_]+)*", t)),chars_with_spaces=len(t),chars_without_spaces=sum(not c.isspace() for c in t))
json.dumps(a,ensure_ascii=False)
`));}catch{matchFailed=true;const chars=Array.from(text);r={pages:document.pages??null,words:(text.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu)||[]).length,chars_with_spaces:chars.length,chars_without_spaces:chars.filter(c=>! /\s/u.test(c)).length,percent:null,counts:{original:null,borrowed:null,quoted:null,self:null},eligible:null,source_count:null,matches:[],suspicions:[],warnings:['Сопоставление прервано: данные о совпадениях отсутствуют.']};}
  timings.match_ms=Math.round(performance.now()-matchStart);
  let diagnostics={};try{diagnostics=JSON.parse(py.runPython('from tc_insights import inspect\njson.dumps(inspect(d),ensure_ascii=False)'));}catch{warnings.push('Диагностика внутренних повторов недоступна; основные результаты сохранены.');}
  for(const key of ['tc_data','x','d','t','a','check_text','blocks_json'])py.globals.delete(key);
  coverage.semantic_state=data.useSemantic?'not_run':'disabled';
  const incomplete=Boolean(document.unreadable_pages?.length);
  if(incomplete)warnings.push('Процент для всего PDF не показан: не все страницы прочитаны. Подтверждённые совпадения из прочитанного текста сохранены.');
  const explicit=local.filter(x=>(x.text.match(/[\p{L}\p{N}]+/gu)||[]).length>=8).length;
  stages('Анализируем стилевые признаки ИИ',5,{matches:matchFailed?null:r.matches.length},matchFailed?4:undefined);
  const styleStart=performance.now();
  let ai;try{ai=self.OrigentisAI.analyze(document.text,incomplete);}catch{ai={state:'unavailable',incomplete};warnings.push('Стилевой анализ не выполнен. Результаты сопоставления сохранены.');}
  try{
   importScripts('./ai-model.js');
   ai.detector=self.OrigentisModel.analyze(text);
  }catch{
   ai.detector={status:'Результат неопределён',detail:'Локальный классификатор недоступен.',regions:[]};
   warnings.push('Не удалось выполнить классификацию текста.');
  }
  if(incomplete)ai.detector.detail='Только прочитанные страницы. '+ai.detector.detail;
  timings.style_ms=Math.round(performance.now()-styleStart);
  stages('Рассчитываем итоговые показатели',6,{words:r.words},ai.state!=='indicators'?5:undefined);
  const score=matchFailed?{state:'hidden',reason:'matching_failed',message:'Сопоставление прервано: общий процент не рассчитан.'}:self.OrigentisScorePolicy.evaluate({result:r,coverage,online:data.online,explicit,incomplete});
  // The conservative overall score is unchanged. The observed share is a
  // separate measurement of confirmed unquoted matches among processed characters.
  const observed=Number.isFinite(r.eligible)&&r.eligible>0&&r.source_count>0&&Number.isFinite(r.counts?.borrowed)
    ? Math.round(10000*r.counts.borrowed/r.eligible)/100 : null;
  const base={...r,...diagnostics,timings,document_text:document.text,observed_borrowed:observed,date:new Date().toISOString(),coverage,id:data.id,name:data.name,score,
    ai_style:ai,match_failed:matchFailed,version:'origentis-web-5.0',status:r.percent||incomplete||ai.state==='indicators'?'completed_with_limits':'not_completed',
    incomplete_document:incomplete,percent:score.state==='hidden'?null:r.percent,
    counts:score.state==='hidden'?{...r.counts,original:null}:r.counts,
    warnings:[...new Set([...warnings,...(r.warnings||[])])]};
  if(data.useSemantic&&all.length&&!matchFailed){
   // A global timeout or unavailable model must never discard completed exact comparison.
   postMessage({state:'semantic_pending',result:base});
   const semantic=await new Promise(resolve=>{
    let w=null;const settle=result=>{clearTimeout(timer);w?.terminate();resolve(result);};
    const timer=setTimeout(()=>settle({state:'unavailable',rows:[]}),150000);
    try {
     w=new Worker(new URL('./semantic-worker.mjs',self.location.href),{type:'module'});
     w.onmessage=({data:event})=>{if(event.state==='progress')stages('Дополнительный анализ: '+event.stage,6);else settle(event);};
     w.onerror=()=>settle({state:'unavailable',rows:[]});
     w.postMessage({document,sources:all,matches:r.matches,mode});
    }catch{settle({state:'unavailable',rows:[]});}
   });
   coverage.semantic_state=semantic.state;
   coverage.semantic_sampling=semantic.sampling;
   coverage.semantic_candidates=semantic.rows.length;
   base.suspicions=[...(base.suspicions||[]),...semantic.rows];
   if(semantic.state==='unavailable')base.warnings.push('Локальная смысловая модель не загрузилась или не уложилась в лимит. Показаны результаты текстового сопоставления.');
  }
  for(const [kind,rows] of [['match',base.matches||[]],['candidate',base.suspicions||[]]])for(const [i,row] of rows.entries()){row.fragment_id=kind+'-'+i+'-'+row.start+'-'+row.end;row.citation_status=row.kind==='quoted'?'linked_quote':kind==='match'?'unconfirmed_citation':'requires_review';}
  timings.analysis_ms=Math.round(performance.now()-started);
  stages('Подготовка данных отчёта',7,{},score.state==='hidden'?6:undefined);
  postMessage({state:'done',result:base});
 }catch(err){
  const msg=String(err.message||err);
  postMessage({state:'error',error:msg.split('\n').filter(Boolean).at(-1)?.slice(0,250)||'Проверку не удалось завершить.'});
 }
};
