'use strict';
importScripts('./pyodide.js');
const readComponent = async path=>{
 const r=await fetch(path,{credentials:'same-origin'}); if(!r.ok)throw Error('Не удалось загрузить компоненты анализа.'); return r.text();
};
const stages=s=>postMessage({state:'running',stage:s});
const hosts = {wiki:'wikipedia.org',library:'wikisource.org'};
async function getWiki(window,type){
 const lang=['ru','be','en','uk','pl'].includes(window.lang)?window.lang:'ru';
 const domain=lang+'.'+hosts[type];
 const u=new URL('https://'+domain+'/w/api.php');
 const params=new URLSearchParams({action:'query',format:'json',formatversion:'2',origin:'*',
   generator:'search',gsrsearch:type==='wiki'?'"'+window.query+'"':window.query,gsrnamespace:'0',
   gsrlimit:type==='wiki'?'2':'1',prop:'extracts|info',explaintext:'1',exsectionformat:'plain',inprop:'url',redirects:'1',maxlag:'5'});
 u.search=params;
 const response=await fetch(u,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(10500)});
 if(!response.ok)throw Error('Источник временно недоступен');
 const body=await response.json();if(body.error)throw Error('Ошибка источника');
 return (body?.query?.pages||[]).flatMap(article=>{
   if(typeof article.extract!=='string'||article.extract.length<120||typeof article.fullurl!=='string')return [];
   let url;try{url=new URL(article.fullurl);}catch{return [];}
   if(url.host!==domain||url.protocol!=='https:')return [];
   return [{title:article.title||domain,url:url.href,text:article.extract.slice(0,280000),provider:type==='wiki'?'Википедия':'Викитека'}];
 });
}
async function discover(windows, online, mode){
 const labels={wiki:'Википедия',library:'Викитека'}, states={}, sources=[], worked=new Set();
 const candidateCap={quick:8,standard:16,deep:28}[mode];
 const entries=Object.keys(labels); const calls=[];
 for(const type of entries){
  states[type]={name:labels[type],state:online?'limited':'disabled',sources:0,queries:0,failed:0};
  if(online) for(let i=0;i<windows.length;i++) if(type==='wiki'||mode==='deep'||i%2===0) calls.push([type,i]);
 }
 let cursor=0;
 const results=new Array(calls.length);
 await Promise.all(Array.from({length:Math.min(4,calls.length)},async ()=>{
  for(let n=cursor++;n<calls.length;n=cursor++){
   const [type,i]=calls[n];
   try{const values=await getWiki(windows[i],type);states[type].queries++;worked.add(i);results[n]=values;}
   catch{states[type].failed++;}
  }
 }));
 const seen=new Set();
 for(const group of results)for(const article of group||[]){
  if(sources.length>=candidateCap)break;
  if(seen.has(article.url))continue;
  seen.add(article.url);sources.push(article);
 }
 for(const type of entries){
  const row=states[type];
  if(online&&windows.length)row.state=row.queries?(row.failed?'limited':'active'):'unavailable';
  row.sources=sources.filter(s=>s.provider===row.name).length;
 }
 const warnings=[];
 if(!online)warnings.push('Фразы не отправлялись: поиск по внешним источникам выключен.');
 else if(!windows.length)warnings.push('Не удалось выбрать безопасные короткие фрагменты для внешнего поиска.');
 else if(worked.size<windows.length||Object.values(states).some(s=>s.failed))warnings.push('Часть внешних запросов недоступна.');
 return [sources,{providers:Object.values(states),warnings,windows_total:windows.length,windows_searched:worked.size,semantic_state:'not_configured'}];
}
self.onmessage=async({data})=>{
 try{
  stages('Запускаем локальное ядро анализа');
  const [py,matcher,extractor,positioner]=await Promise.all([
    loadPyodide({indexURL:new URL('./',self.location.href).href}), readComponent('match.txt'),readComponent('extract.txt'),readComponent('windows.txt')
  ]);
  py.FS.writeFile('/tc_match.py',matcher);
  py.FS.writeFile('/tc_extract.py',extractor);
  py.FS.writeFile('/tc_windows.py',positioner);
  py.runPython("import sys, json, re, hashlib\nsys.path.insert(0,'/')\nfrom tc_extract import extract\nfrom tc_match import analyze\nfrom tc_windows import windows");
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
  if(data.online)stages('Ищем доступные тексты в Википедии и Викитеке');
  const [remote,coverage]=await discover(fragments,data.online,mode);
  coverage.providers.unshift({name:'Локальные TXT',state:local.length?'active':'not_configured',sources:local.length});
  const all=[...new Map([...remote,...local].map(x=>[x.url,x])).values()];
  coverage.full_texts=all.length;
  warnings.push(...coverage.warnings);
  warnings.push('Веб-версия: общий веб-поиск, OCR и локальная модель перевода не подключены.');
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
    version:'origentis-web-1.0',status:r.percent?'completed_with_limits':'not_completed',
    warnings:[...new Set([...warnings,...(r.warnings||[])])]}});
 }catch(err){
  const msg=String(err.message||err);
  postMessage({state:'error',error:msg.split('\n').filter(Boolean).at(-1)?.slice(0,250)||'Проверку не удалось завершить.'});
 }
};
