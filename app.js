"use strict";
(() => {
 const $=id=>document.getElementById(id);
 const {val,pct,date,labels,colors,status,providerStatus,semanticStatus}=window.OrigentisReport;
 const ext=/\.(?:pdf|docx|txt|odt|png|jpe?g|webp)$/i;
 const limit=20*1024*1024;
 const history=new Map();
 let file=null,busy=false,validating=false,selectionToken=0,latest=null,activeCheck=null;
 const storage=window.OrigentisHistory;
 const stages={
   uploaded:'Файл загружен',queued:'Ожидание обработки',extracting:'Извлекаем текст из документа',extract:'Извлекаем текст из документа',
   preparing:'Готовим фрагменты по всему документу',prepare:'Готовим фрагменты по всему документу',
   searching:'Ищем и загружаем доступные источники',discover:'Ищем и загружаем доступные источники',
   fetching:'Загружаем доступные источники',matching:'Сопоставляем текст и проверяем совпадения',analyzing:'Сопоставляем текст и проверяем совпадения',analyze:'Сопоставляем текст и проверяем совпадения',
   calculating:'Считаем результат по подтверждённым фрагментам',reporting:'Формируем отчёт',report:'Формируем отчёт'
 };
 const apiError={
  bad_file:'Не удалось читать этот файл или его тип не поддерживается.',bad_request:'Проверьте выбранный документ и параметры.',
  not_found:'Результат устарел или был удалён.',limit:'Превышен лимит обработки.'
 };
 const stage=s=>stages[s]||(typeof s==='string'&&/[а-яё]/i.test(s)?s:'Документ обрабатывается');
 const node=(name, cls, content)=>{
  const e=document.createElement(name);if(cls)e.className=cls;if(content!==undefined&&content!==null)e.textContent=String(content);return e;
 };
 function notice(s,error=false){const e=$('status');e.hidden=!s;e.textContent=s;e.classList.toggle('error',error);window.OrigentisProgress?.notice(s,error)}
 let selectedFormat=null;
 function renderSelection(){
  const ready=!!file;
  $('drop').classList.toggle('has-file',ready);$('drop').classList.toggle('is-validating',validating);
  $('upload-empty').hidden=ready;$('file-card').hidden=!ready;$('file-validating').hidden=!validating;
  $('file-name').textContent=ready?file.name:'';$('file-format').textContent=ready?selectedFormat:'';
  const size=ready?(file.size>=1048576?val(file.size/1048576)+' МиБ':file.size>=1024?val(file.size/1024)+' КиБ':val(file.size)+' Б'):'';
  $('file-size').textContent=ready?selectedFormat+' · '+size:'';
  $('selection').textContent=validating?'Проверяем формат файла…':ready?file.name+' · '+selectedFormat+' · '+size:'';
  $('run').disabled=busy||validating||!ready;$('remove-file').disabled=busy;$('replace-file').disabled=busy||validating;$('choose-file').disabled=busy||validating;
 }
 async function fileSelect(f){
  if(busy)return;const token=++selectionToken;
  if(!f){file=null;selectedFormat=null;validating=false;$('document').value='';notice('');renderSelection();$('choose-file').focus();return;}
  validating=true;renderSelection();notice('');
  try{const format=await window.OrigentisFileCheck.validate(f);if(token!==selectionToken)return;file=f;selectedFormat=format;}
  catch(e){if(token!==selectionToken)return;notice((e.message||'Не удалось прочитать файл.')+(file?' Предыдущий файл сохранён.':''),true);}
  finally{if(token===selectionToken){validating=false;renderSelection();}}
 }
 function chooseFile(){if(!busy&&!validating){$('document').value='';$('document').click();}}
 $('choose-file').addEventListener('click',chooseFile);$('replace-file').addEventListener('click',chooseFile);
 $('document').addEventListener('change',()=>{const f=$('document').files[0];if(f)fileSelect(f);});
 $('remove-file').addEventListener('click',()=>fileSelect(null));
 function updateSettings(){
  const mode={quick:'Быстрая',standard:'Стандартная',deep:'Глубокая'}[$('mode').value]||'Стандартная';
  $('settings-summary').textContent=mode+' проверка';
  $('upload-privacy-note').textContent=$('external').checked?'Разрешён поиск по коротким фрагментам в интернете.':'Локальная проверка. Внешний поиск — по согласию.';
 }
 $('mode').addEventListener('change',updateSettings);$('external').addEventListener('change',updateSettings);updateSettings();renderSelection();
 $('sources').addEventListener('change',()=>{
   const inputs=Array.from($('sources').files);
   if(inputs.length>5||inputs.some(x=>!/\.txt$/i.test(x.name)||!x.size||x.size>2*1024*1024)){$('sources').value='';notice('Можно добавить не более пяти непустых файлов TXT до 2 МБ каждый.',true);}
   else notice('');
 });
 for(const n of ['dragenter','dragover'])$('drop').addEventListener(n,e=>{e.preventDefault();if(!busy)$('drop').classList.add('active')});
 $('drop').addEventListener('dragleave',e=>{if(!$('drop').contains(e.relatedTarget))$('drop').classList.remove('active')});
 $('drop').addEventListener('drop',e=>{e.preventDefault();$('drop').classList.remove('active');if(!busy){const files=e.dataTransfer?.files;if(files?.length!==1){notice('Перетащите один документ за раз.',true);return;}$('document').value='';fileSelect(files[0]);}});
 document.querySelectorAll('nav a').forEach(a=>a.addEventListener('click',()=>{document.querySelectorAll('nav a').forEach(x=>x.classList.toggle('active',x===a))}));
 function busyState(flag){
  busy=flag;
  $('run').disabled=flag||!file||validating;$('remove-file').disabled=flag;$('file-actions').classList.toggle('is-busy',flag);$('remember-checks').disabled=flag;$('clear-history').disabled=flag;$('document').disabled=flag;$('sources').disabled=flag;$('mode').disabled=flag;$('external').disabled=flag;
  $('check-form').setAttribute('aria-busy',String(flag));
  for(const id of ['scan-ocr','local-semantic','local-corpus'])$(id).disabled=flag;
  $('run').textContent=flag?'Проверяем…':'Проверить документ';renderSelection();$('drop').classList.toggle('is-busy',flag);
  $('cancel').hidden=!flag;$('cancel').disabled=!flag;$('scan-cancel').disabled=!flag;
 }
 function ensureURL(v){
  if(typeof v!=='string')return null;
  try {const u=new URL(v);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null;} catch {return null;}
 }
 function pair(container,title,excerpt){const b=node('blockquote');b.append(node('b',null,title),node('div',null,excerpt||'Фрагмент не сохранён'));container.append(b);}
 function matchCard(m,i,weak=false){
  const card=node('details','evidence');if(i===0&&!weak)card.open=true;
  const mode=({borrowed:'Совпадение',quoted:'Цитирование',self:'Самоцитирование',exact:'Точное',fuzzy:'Нечёткое',lexical:'Текстовое',lexical_candidate:'Лексический кандидат',semantic:'Смысловое',semantic_candidate:'Смысловой кандидат',possible_translation:'Возможный перевод'})[m.kind]||'Совпадение';
  const lines=[m.source_title||m.source_url||m.title||'Локальный источник'];if(m.page!=null)lines.push('стр. '+m.page);
  if(!weak||mode!=='Совпадение')lines.push(mode);
  card.append(node('summary',null,lines.join(' · ')));
  const u=ensureURL(m.source_url);
  if(u){const a=node('a',null,'Открыть источник');a.href=u;a.target='_blank';a.rel='noopener noreferrer';card.append(a);}
  if(Number.isFinite(m.start)&&Number.isFinite(m.end))card.append(node('div','muted','Символы документа: '+val(m.start)+'–'+val(m.end)+' (конец не включён)'));
  if(Number.isFinite(m.source_start)&&Number.isFinite(m.source_end))card.append(node('div','muted','Символы источника: '+val(m.source_start)+'–'+val(m.source_end))); 
  if(Number.isFinite(m.similarity))card.append(node('div','muted','Сходство фрагментов: '+pct(100*m.similarity)));
  if(Number.isFinite(m.document_share)&&!weak)card.append(node('div','muted','Доля проверяемого текста: '+pct(m.document_share)));
  if(m.published)card.append(node('div','muted','Дата источника: '+String(m.published)));
  const p=node('div','pair');
  pair(p,'Проверяемый документ',m.text||m.document_text);
  pair(p,'Источник',m.source_text||m.snippet);
  card.append(p);
  return card;
 }
 async function download(result){return window.OrigentisReport.download(result);}
 function updateHistory(){
  $('clear-history').hidden=!history.size;
  if(!storage.save([...history.values()]))$('history-message').textContent='Не удалось сохранить историю: хранилище браузера недоступно.';
  const target=$('recent');target.replaceChildren();let all=[...history.values()].reverse();
  if(!all.length){target.className='empty';target.textContent='Сохранённых проверок пока нет.';return;}
  target.className='history';
  for(const r of all){const b=node('button','history-item');b.type='button';const l=node('span',null,r.name||'Документ');l.append(node('small',null,date(r.date)+(r.restored_summary?' · краткая сводка':'')));b.append(l,node('span','badge',r.percent?pct(r.percent.original):'Без процента'));b.addEventListener('click',()=>{show(r);$('reports').scrollIntoView();});target.append(b);}
 }
 function renderEvidence(target,list,weak=false){
  const items=Array.isArray(list)?list:[];
  let shown=0;const section=node('div');target.append(section);
  const more=node('button','button');more.type='button';target.append(more);
  const expand=()=>{const max=Math.min(items.length,shown+30);for(;shown<max;shown++)section.append(matchCard(items[shown],shown,weak));more.hidden=shown>=items.length;more.textContent='Показать ещё '+val(Math.min(items.length-shown,30));};
  more.addEventListener('click',expand);expand();
 }
 function show(r){
  latest=r;
  const target=$('result');target.hidden=false;target.replaceChildren();$('empty-report').hidden=true;
  const panel=node('article','result-panel results-workspace');target.append(panel);
  const top=node('header','result-heading');const meta=node('div','res-title');
  meta.append(node('span','res-status',status(r.status)),node('h3',null,r.name||'Документ'),node('small',null,'Отчёт '+(r.id||'—')+' · '+date(r.date)+' · версия '+(r.version||'—')));
  const actions=node('div','result-actions'),save=node('button','button primary','Скачать PDF-отчёт'),forget=node('button','button','Удалить результат');save.type=forget.type='button';
  const reportStatus=node('p','res-report-status');reportStatus.setAttribute('role','status');
  save.addEventListener('click',async()=>{save.disabled=true;reportStatus.textContent='Формируем PDF…';try{await download(r);reportStatus.textContent='PDF готов.';}catch(e){reportStatus.textContent=e.message||'PDF не удалось сформировать. Результат сохранён.';}finally{save.disabled=false;}});
  forget.addEventListener('click',async()=>{if(!r.id)return;forget.disabled=true;try{const response=await window.OrigentisBrowserApi('/api/jobs/'+encodeURIComponent(r.id),{method:'DELETE',cache:'no-store'});if(!response.ok&&response.status!==404)throw Error('Не удалось удалить результат.');history.delete(r.id);updateHistory();if(latest?.id===r.id){latest=null;target.hidden=true;target.replaceChildren();$('empty-report').hidden=false;}notice('Локальный результат удалён. Зарегистрированный отчёт отзывается отдельно по ключу на странице проверки.');}catch(e){reportStatus.textContent=e.message;forget.disabled=false;}});
  actions.append(save);top.append(meta,actions);panel.append(top,reportStatus);
  if(r.restored_summary){save.hidden=true;panel.append(node('p','notes','Восстановлена только статистика. Для PDF и доказательств выполните новую проверку или откройте ранее скачанный файл. Эта сводка не регистрируется.'));}
  if(r.match_failed){save.hidden=true;panel.append(node('p','notes','Сопоставление прервано. PDF недоступен для этого частичного результата; повторите проверку.'));}
  if(!r.restored_summary&&!r.match_failed&&r.status!=='not_completed')window.OrigentisRegistry.addActions(r,actions,panel);
  window.OrigentisResults.render(panel,r,actions);
  const bottom=node('div','res-bottom');bottom.append(forget);panel.append(bottom);
 }
 async function request(url,opts){
  const res=await window.OrigentisBrowserApi(url,{cache:'no-store',...opts});
  let value;try{value=await res.json();}catch{throw new Error('Не удалось получить ответ от сервера.');}
  if(!res.ok){
   const message=value?.error?.message||value?.error||value?.detail;
   throw new Error(apiError[message]||(typeof message==='string'?message:'Сервер не смог завершить запрос.'));
  }
  return value;
 }
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 const removeCheck=id=>request('/api/jobs/'+encodeURIComponent(id),{method:'DELETE'});
 function cancelCheck(){
  if(!activeCheck||activeCheck.cancelled)return;
  activeCheck.cancelled=true;$('cancel').disabled=true;
  if(activeCheck.id)activeCheck.deleting=removeCheck(activeCheck.id).catch(()=>{});
  notice('Проверка отменена.');$('scan-cancel').disabled=true;
 }
 $('cancel').addEventListener('click',cancelCheck);$('scan-cancel').addEventListener('click',cancelCheck);
 $('check-form').addEventListener('submit',async e=>{
  e.preventDefault();if(busy||validating||!file)return;
  const data=new FormData();
  data.append('document',file,file.name);data.append('mode',$('mode').value);
  if($('external').checked)data.append('allow_external','1');
  if($('local-semantic').checked)data.append('local_semantic','1');
  if($('scan-ocr').checked)data.append('scan_ocr','1');
  if($('local-corpus').checked)data.append('local_corpus','1');
  for(const f of Array.from($('sources').files).slice(0,5))data.append('sources',f,f.name);
  latest=null;$('result').hidden=true;$('result').replaceChildren();$('empty-report').hidden=false;
  busyState(true);storage.markRunning(true);window.OrigentisProgress?.start(file.name);notice('Читаем документ на устройстве…');
  const current={id:null,cancelled:false,deleting:null};
  activeCheck=current;
  try{
   const {id}=await request('/api/check',{method:'POST',body:data});if(typeof id!=='string'||!id)throw new Error('Проверка не была запущена.');
   current.id=id;
   if(current.cancelled){await removeCheck(id).catch(()=>{});return;}
   const end=Date.now()+16*60*1000;
   let failures=0;
   while(!current.cancelled&&Date.now()<end){
    let job;
    try{job=await request('/api/jobs/'+encodeURIComponent(id));failures=0;}catch(err){if(current.cancelled)return;if(++failures>=3)throw err;notice('Связь прервалась. Уточняем статус…');await pause(failures*1000);continue;}
    if(current.cancelled)return;
    if(job.state==='error'){window.OrigentisProgress?.update(job);throw new Error(typeof job.error==='string'?job.error:'Документ не удалось обработать.');}
    if(job.state==='done'){
     if(!job.result)throw new Error('Проверка не вернула результата.');
     const r={...job.result,id:job.result.id||id};
     history.set(r.id,r);while(history.size>10){const oldest=history.keys().next().value;history.delete(oldest);await removeCheck(oldest).catch(()=>{});}updateHistory();window.OrigentisProgress?.finish(r,job);show(r);notice(status(r.status)+'.');$('reports').scrollIntoView({block:'start'});return;
    }
    window.OrigentisProgress?.update(job);notice(stage(job.stage)+'…');await pause(600);
   }
   if(!current.cancelled){
    await removeCheck(id).catch(()=>{});
    throw new Error('Проверка заняла больше ожидаемого времени. Процент не рассчитан.');
   }
  }catch(err){
   if(!current.cancelled){if(current.id&&!history.has(current.id))await removeCheck(current.id).catch(()=>{});notice(err?.message||'Проверку завершить не удалось.',true);}
  }finally{await current.deleting;activeCheck=null;busyState(false);storage.markRunning(false);window.OrigentisProgress?.end();}
 });
 $('remember-checks').checked=storage.enabled();
 for(const r of storage.load())history.set(r.id,r);
 updateHistory();
 if(storage.interrupted()){const msg='Предыдущая проверка была прервана перезагрузкой. Выберите документ заново.';$('history-message').textContent=msg;notice(msg);}
 $('remember-checks').addEventListener('change',()=>{if(!storage.setEnabled($('remember-checks').checked)){$('remember-checks').checked=false;notice('Браузер не разрешил сохранить историю.',true);}updateHistory();});
 $('clear-history').addEventListener('click',async()=>{if(busy||!confirm('Очистить локальную историю и результаты? Зарегистрированные отчёты не будут отозваны.'))return;for(const id of history.keys())await removeCheck(id).catch(()=>{});history.clear();storage.clear();latest=null;$('result').hidden=true;$('result').replaceChildren();$('empty-report').hidden=false;updateHistory();$('history-message').textContent='Локальная история очищена.';});
 window.addEventListener('beforeunload',e=>{if(busy){e.preventDefault();e.returnValue='';}});
})();
