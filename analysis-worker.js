'use strict';
importScripts('./pyodide.js','./sources-v11.js');
const readComponent = async path=>{
 const r=await fetch(path,{credentials:'same-origin'}); if(!r.ok)throw Error('Не удалось загрузить компоненты анализа.'); return r.text();
};
const stages=s=>postMessage({state:'running',stage:s});
self.onmessage=async({data})=>{
 try{
  stages('Запускаем локальное ядро анализа');
  const [py,matcher,extractor,positioner,pmcReader]=await Promise.all([
    loadPyodide({indexURL:new URL('./',self.location.href).href}), readComponent('match.txt'),readComponent('extract.txt'),readComponent('windows.txt'),readComponent('pmc-reader.txt')
  ]);
  py.FS.writeFile('/tc_match.py',matcher);
  py.FS.writeFile('/tc_extract.py',extractor);
  py.FS.writeFile('/tc_windows.py',positioner);
  py.FS.writeFile('/tc_pmc.py',pmcReader);
  py.runPython("import sys, json, re, hashlib\nsys.path.insert(0,'/')\nfrom tc_extract import extract\nfrom tc_match import analyze\nfrom tc_windows import windows\nfrom tc_pmc import read_pmc");
  const mode=['quick','standard','deep'].includes(data.mode)?data.mode:'standard',limit={quick:4,standard:8,deep:16}[mode];
  async function extractFile(file){
   py.FS.writeFile('/document-buffer.bin',new Uint8Array(await file.arrayBuffer()));
   py.globals.set('file_name',file.name);
   try{return JSON.parse(py.runPython("with open('/document-buffer.bin','rb') as f: _buf=f.read()\njson.dumps(extract(file_name, _buf),ensure_ascii=False)"));}
   finally{py.FS.unlink('/document-buffer.bin');}
  }
  stages('Подготовка текста и локальных источников');
  const document=data.doc||await extractFile(data.file);
  if(document.text.length>600000)throw Error('Текст превысил лимит веб-версии; результат не рассчитан.');
  const local=[],warnings=[...(document.warnings||[])];
  for(const file of data.sourceFiles){
   try {
    const source=await extractFile(file);
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source.text));
    const hash=Array.from(new Uint8Array(digest),c=>c.toString(16).padStart(2,'0')).join('');
    local.push({title:file.name,url:'local:sha256:'+hash,text:source.text,provider:'Локальные TXT'});
   } catch {warnings.push('Не удалось прочитать один из TXT-источников.');}
  }
  py.globals.set('check_text',document.text);py.globals.set('search_limit',limit);
  const fragments=data.online?JSON.parse(py.runPython("json.dumps(windows(check_text, search_limit),ensure_ascii=False)")):[];
  if(data.online)stages('Ищем доступные полные тексты источников');
  const parser=xml=>{
   py.globals.set('pmc_xml',xml);
   try{return JSON.parse(py.runPython("json.dumps(read_pmc(pmc_xml),ensure_ascii=False)"));}
   finally{py.globals.delete('pmc_xml');}
  };
  const corpusPromise=data.useCorpus?self.OrigentisSources.corpus(document.text,mode):Promise.resolve([[],{name:'Белорусские темы · локальный индекс',state:'disabled',sources:0}]);
  const [[remote,coverage],[indexed,indexState]]=await Promise.all([
   self.OrigentisSources.discover(fragments,data.online,mode,document.text,parser),corpusPromise]);
  coverage.providers.unshift(indexState);
  const pages=new Set(), sampled=new Set();
  for(const block of document.blocks||[])if(block.page!=null)pages.add(block.page);
  for(const w of coverage.positions||[])if(w.checked)for(const b of document.blocks||[])if(b.page!=null&&w.start<b.end&&w.end>b.start)sampled.add(b.page);
  coverage.extracted_pages=pages.size||null;coverage.sampled_pages=sampled.size;
  coverage.providers.unshift({name:'Локальные TXT',state:local.length?'active':'not_configured',sources:local.length});
  const all=[...new Map([...remote,...indexed,...local].map(x=>[x.url,x])).values()];
  coverage.full_texts=all.length;
  warnings.push(...coverage.warnings);
  warnings.push('Веб-версия: поиск ограничен указанными источниками; общего веб-индекса и модели перевода нет.');
  stages('Сопоставляем текст и проверяем совпадения');
  py.globals.set('tc_data',JSON.stringify({document,all,mode}));
  const r=JSON.parse(py.runPython(`
x=json.loads(tc_data)
d=x['document']
a=analyze(d,x['all'],mode=x['mode'])
t=d['text']
a.update(pages=d.get('pages'),words=len(re.findall(r"[^\\W_]+(?:[-’'][^\\W_]+)*", t)),chars_with_spaces=len(t),chars_without_spaces=sum(not c.isspace() for c in t))
json.dumps(a,ensure_ascii=False)
`));
  postMessage({state:'done',result:{...r,date:new Date().toISOString(),coverage,id:data.id,name:data.name,
    version:'origentis-web-1.2',status:r.percent?'completed_with_limits':'not_completed',
    warnings:[...new Set([...warnings,...(r.warnings||[])])]}});
 }catch(err){
  const msg=String(err.message||err);
  postMessage({state:'error',error:msg.split('\n').filter(Boolean).at(-1)?.slice(0,250)||'Проверку не удалось завершить.'});
 }
};
