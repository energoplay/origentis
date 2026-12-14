"use strict";
(() => {
 const $=id=>document.getElementById(id);
 const {pdfFromCanvas,drawReport,val,pct,date,labels,colors,status,providerStatus,semanticStatus}=window.OrigentisReport;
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
 async function fileSelect(f){
  if(busy)return;const token=++selectionToken;file=null;validating=!!f;
  $('run').disabled=true;$('file-actions').hidden=true;$('selection').textContent=f?'Проверяем формат файла…':'';
  if(!f){$('document').value='';notice('');return}
  try{const format=await window.OrigentisFileCheck.validate(f);if(token!==selectionToken)return;file=f;notice('');$('selection').textContent=f.name+' · '+format+' · '+(f.size>=1048576?val(f.size/1048576)+' МБ':val(Math.max(1,Math.round(f.size/1024)))+' КБ');$('file-actions').hidden=false;}
  catch(e){if(token!==selectionToken)return;$('document').value='';$('selection').textContent='';notice(e.message||'Не удалось прочитать файл.',true);}
  finally{if(token===selectionToken){validating=false;$('run').disabled=!file||busy;}}
 }
 $('document').addEventListener('change',()=>fileSelect($('document').files[0]));
 $('remove-file').addEventListener('click',()=>fileSelect(null));
 $('sources').addEventListener('change',()=>{
   const inputs=Array.from($('sources').files);
   if(inputs.length>5||inputs.some(x=>!/\.txt$/i.test(x.name)||!x.size||x.size>2*1024*1024)){$('sources').value='';notice('Можно добавить не более пяти непустых файлов TXT до 2 МБ каждый.',true);}
   else notice('');
 });
 for(const n of ['dragenter','dragover'])$('drop').addEventListener(n,e=>{e.preventDefault();if(!busy)$('drop').classList.add('active')});
 $('drop').addEventListener('dragleave',e=>{if(!$('drop').contains(e.relatedTarget))$('drop').classList.remove('active')});
 $('drop').addEventListener('drop',e=>{e.preventDefault();$('drop').classList.remove('active');if(!busy){$('document').value='';fileSelect(e.dataTransfer?.files?.[0])}});
 document.querySelectorAll('nav a').forEach(a=>a.addEventListener('click',()=>{document.querySelectorAll('nav a').forEach(x=>x.classList.toggle('active',x===a))}));
 function busyState(flag){
  busy=flag;
  $('run').disabled=flag||!file||validating;$('remove-file').disabled=flag;$('file-actions').classList.toggle('is-busy',flag);$('remember-checks').disabled=flag;$('clear-history').disabled=flag;$('document').disabled=flag;$('sources').disabled=flag;$('mode').disabled=flag;$('external').disabled=flag;
  $('check-form').setAttribute('aria-busy',String(flag));
  for(const id of ['scan-ocr','local-semantic','local-corpus'])$(id).disabled=flag;
  $('run').textContent=flag?'Проверяем…':'Начать проверку';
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
 function download(result){
  let a=node('a');const blob=pdfFromCanvas(window.OrigentisReport.drawBrief(result));const url=URL.createObjectURL(blob);
  a.href=url;
  a.download='Origentis — '+String(result.name||'Отчёт').replace(/\.[^.]{1,5}$/,'').replace(/[<>:"/\\|?*\x00-\x1F]/g,'-').slice(0,100)+'.pdf';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
 }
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
  const panel=node('article','result-panel');target.append(panel);
  const top=node('div','result-heading');const meta=node('div');
  meta.append(node('span','badge',status(r.status)),node('h3',null,r.name||'Документ'),node('small',null,'Отчёт '+(r.id||'—')+' · '+date(r.date)+' · версия '+(r.version||'—')));
  const actions=node('div','result-actions');const save=node('button','button primary','Скачать локальный PDF'),forget=node('button','button','Удалить результат');save.type=forget.type='button';
  save.addEventListener('click',()=>{try{download(r);}catch{notice('Не удалось сформировать PDF. Результат сохранён; попробуйте скачать снова.',true);}});
  forget.addEventListener('click',async()=>{
   if(!r.id)return;
   forget.disabled=true;
   try{const response=await window.OrigentisBrowserApi('/api/jobs/'+encodeURIComponent(r.id),{method:'DELETE',cache:'no-store'});if(!response.ok&&response.status!==404)throw new Error('Не удалось удалить результат.');
     history.delete(r.id);updateHistory();if(latest?.id===r.id){latest=null;target.hidden=true;target.replaceChildren();$('empty-report').hidden=false;}notice('Локальный результат удалён. Зарегистрированный отчёт отзывается отдельно по ключу на странице проверки.');
   }catch(error){notice(error.message||'Не удалось удалить результат.',true);forget.disabled=false;}
  });
  actions.append(save,forget);top.append(meta,actions);panel.append(top);
  if(!r.restored_summary&&!r.match_failed)window.OrigentisRegistry.addActions(r,actions,panel);else if(r.restored_summary){save.hidden=true;panel.append(node('p','notes','Восстановлена только статистика. Для PDF и доказательств выполните новую проверку или откройте ранее скачанный файл. Эта сводка не регистрируется.'));}
  if(r.match_failed){save.hidden=true;panel.append(node('p','notes','Сопоставление прервано. PDF недоступен для этого частичного результата; повторите проверку.'));}
  const extReport=node('button','button','Расширенный отчёт (HTML)');extReport.type='button';extReport.addEventListener('click',()=>window.OrigentisReport.downloadExtended(r));if(!r.restored_summary&&!r.match_failed)actions.append(extReport);
  if(r.score){
   const scope=node('aside',r.score.state==='hidden'?'notes':'muted');
   scope.id='score-scope';
   scope.append(node('strong',null,r.score.state==='hidden'?'Общий процент не показан':r.score.state==='manual'?'Локальное сравнение':'Ограниченный поиск'),node('p',null,r.score.message));
   panel.append(scope);
  }
  if(r.percent){
   const grid=node('div','metrics');
   for(const [k,l] of Object.entries(labels)){const div=node('div','metric');const unknownSelf=k==='self'&&!r.counts?.self;div.append(node('small',null,k==='original'?'Без найденных совпадений':l),node('b',null,unknownSelf?'—':pct(r.percent[k])),node('small',null,unknownSelf?'Авторство не проверялось':val(r.counts?.[k])+' символов'));grid.append(div);}
   const bar=node('div','meter');bar.setAttribute('aria-hidden','true');
   for(const k in labels){const i=node('i');i.style.width=Math.max(0,Math.min(100,Number(r.percent[k])||0))+'%';i.style.background=colors[k];bar.append(i);}
   panel.append(grid,bar);
   const legend=node('div','chart-legend'),detail=node('p','muted','Выберите категорию диаграммы для пояснения.');
   const descriptions={original:'Доля символов без обнаруженных совпадений в доступном корпусе.',borrowed:'Подтверждённые нецитированные совпадения, без двойного подсчёта.',quoted:'Совпадения, распознанные как цитирование.',self:'Авторство и самоцитирование не подтверждались.'};
   for(const k of Object.keys(labels)){const b=node('button','button',labels[k]);b.type='button';b.addEventListener('click',()=>{detail.textContent=descriptions[k]+' '+(k==='self'&&!r.counts?.self?'Не определено.':pct(r.percent[k]));legend.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});b.setAttribute('aria-pressed','false');legend.append(b);}
   panel.append(legend,detail);
  }else if(!r.score)panel.append(node('p','notes',r.incomplete_document?'Процент скрыт: не все страницы PDF прочитаны.':'Недостаточно данных для процента'));
  const summary=node('div','sample-grid');
  const observed=r.observed_borrowed, hasScore=Number.isFinite(r.percent?.borrowed);
  const aStyle=r.ai_style, measured=aStyle?.state==='indicators';
  const repeatedShare=measured&&aStyle.sentences>0?100*aStyle.repeated/aStyle.sentences:null;
  for(const [label,value,detail] of [
   ['Антиплагиат',hasScore?pct(r.percent.borrowed):Number.isFinite(observed)?pct(observed):'Недостаточно данных',hasScore?'Заимствования в доступных источниках':Number.isFinite(observed)?'Доля подтверждённых совпадений без цитат в обработанном тексте. Общий процент не рассчитан.':'Нет пригодных источников или текста для расчёта.'],
   ['Анализ ИИ',measured?val(aStyle.index)+' / 100':aStyle?.state==='insufficient'?'Недостаточно текста':'Нет данных',measured?'Индекс стилевого однообразия, не вероятность ИИ. Повторяющиеся начала: '+pct(repeatedShare)+'.':'Доля ИИ не установлена.']
  ]){const card=node('div','sample-metric');card.append(node('small',null,label),node('b',null,value),node('small',null,detail));summary.append(card);}panel.append(summary);
  const ai=node('section','ai-panel');ai.append(node('h4',null,'Признаки использования ИИ · экспериментальный анализ'));const as=r.ai_style;
 if(as?.state==='indicators')ai.append(node('p',null,'Предложений: '+val(as.sentences)+' · вариативность длины: '+val(as.variation)+' · повторные начала: '+val(as.repeated)+' · типовые выражения: '+val(as.templates)+' · лексическое разнообразие MATTR: '+val(as.mattr)+' · повтор триграмм: '+pct(as.trigram_repeat*100)));
 else ai.append(node('p',null,as?.state==='insufficient'?'Недостаточно текста: нужно минимум 150 слов и 8 предложений.':'Анализ признаков ИИ недоступен.'));
 if(as?.method==='style-index-2')ai.append(node('p','muted','Энтропия слов: '+val(as.entropy)+' бит · шаблоны на 1000 слов: '+val(as.template_density)+' · вариативность абзацев: '+val(as.paragraph_variation)+' · изменение лексического разнообразия: '+val(as.lexical_shift)+'. Эти измерения не подтверждают авторство.'));
 if(Number.isFinite(as?.index)){const meter=node('div','sample-meter');meter.setAttribute('role','meter');meter.setAttribute('aria-label','Индекс стилевого однообразия');meter.setAttribute('aria-valuemin','0');meter.setAttribute('aria-valuemax','100');meter.setAttribute('aria-valuenow',String(as.index));const fill=node('i');fill.style.width=as.index+'%';fill.style.background='#244d83';meter.append(fill);ai.append(meter);}
 ai.append(node('p','muted','Не является вероятностью генерации или доказательством авторства.'+(as?.incomplete?' Извлечена не вся работа.':'')));panel.append(ai);
 if(!r.restored_summary){const share=node('a','report-share-link','Открыть незарегистрированную сводку');share.href=window.OrigentisShare.url(r);share.target='_blank';share.rel='noopener noreferrer';panel.append(share);}
 panel.append(node('h4',null,'Информация о документе'));
  const grid=node('div','metrics');
  [['Страниц',r.pages],['Слов',r.words],['Символов с пробелами',r.chars_with_spaces],['Символов без пробелов',r.chars_without_spaces]].forEach(([l,v])=>{const div=node('div','metric');div.append(node('small',null,l),node('b',null,val(v)));grid.append(div);});
  panel.append(grid,node('h4',null,'Охват проверки'));
  const coverage=r.coverage||{};
  panel.append(node('p','muted','Фрагментов поиска: '+val(coverage.windows_searched)+' из '+val(coverage.windows_total)+' · полных текстов: '+val(coverage.full_texts)+' · символов в расчёте: '+val(r.eligible)));
  if(coverage.sample_limit)panel.append(node('p','muted','Фрагментов с подходящими полными текстами: '+val(coverage.windows_relevant)+' из '+val(coverage.windows_total)+' · разных подходящих веб-текстов: '+val(coverage.web_distinct_relevant)+(Number.isFinite(coverage.pages_relevant)&&coverage.pages_selected?' · страниц с такими текстами: '+val(coverage.pages_relevant):'')));
  if(Number.isFinite(coverage.extracted_pages))panel.append(node('p','muted','Страницы с извлечённым текстом: '+val(coverage.extracted_pages)+' из '+val(r.pages)+(coverage.sample_limit?' · поиск по фразам: '+val(coverage.sampled_pages)+' из '+val(coverage.pages_selected)+' выбранных страниц':'')));
  const sources=node('div','sources');for(const p of coverage.providers||[]){sources.append(node('span',null,(p.name||p.label||p.id||p.provider||'Источник')+' — '+providerStatus(p.state??p.status)+(Number.isFinite(p.sources)?' · '+val(p.sources)+' текстов':'')+(Number.isFinite(p.candidates)?' · '+val(p.candidates)+' кандидатов':'')));}panel.append(sources);
  if(coverage.bibliography?.length){panel.append(node('h4',null,'Библиографические записи Crossref'),node('p','muted','Метаданные DOI, не подтверждённые полнотекстовые совпадения.'));const list=node('ul','bibliographic-list');for(const m of coverage.bibliography){const li=node('li'),link=node('a',null,m.title+(m.year?' ('+m.year+')':''));const u=ensureURL(m.url);if(u){link.href=u;link.target='_blank';link.rel='noopener noreferrer';}li.append(link);list.append(li);}panel.append(list);}
  const sem=coverage.semantic_sampling;
  if(sem?.documents_checked&&sem?.sources_checked)panel.append(node('p','muted','Смысловая выборка: фрагментов документа '+val(sem.documents_checked)+' из '+val(sem.documents_total)+' · фрагментов источников '+val(sem.sources_checked)+' из '+val(sem.sources_total)));
  if(coverage.semantic_state)panel.append(node('p','muted','Смысловой и переводной анализ: '+semanticStatus(coverage.semantic_state)+(Number.isFinite(coverage.semantic_candidates)?' · кандидатов: '+val(coverage.semantic_candidates):'')));
  const warning=Array.from(new Set([...(r.warnings||[]),...(coverage.warnings||[])].filter(x=>typeof x==='string'&&x.trim())));
  if(warning.length){const notes=node('ul','notes');warning.forEach(w=>notes.append(node('li',null,w)));panel.append(notes);}
  if(typeof r.document_text==='string'){
   const d=node('details','document-preview');d.append(node('summary',null,'Просмотреть извлечённый текст с подсветкой'));const content=node('pre','document-text');d.append(content);panel.append(d);
   let populated=false;d.addEventListener('toggle',()=>{if(!d.open||populated)return;populated=true;const chars=Array.from(r.document_text);let at=0;const matches=(r.matches||[]).filter(m=>Number.isSafeInteger(m.start)&&Number.isSafeInteger(m.end)&&m.start>=0&&m.end>m.start&&m.end<=chars.length).slice().sort((a,b)=>a.start-b.start);
    for(const m of matches){if(m.end<=at)continue;const start=Math.max(at,m.start);if(start>at)content.append(document.createTextNode(chars.slice(at,start).join('')));const mark=node('mark',m.kind==='quoted'?'quote-match':'borrowed-match',chars.slice(start,m.end).join(''));mark.title=m.source_title||'Совпадение';content.append(mark);at=m.end;}if(at<chars.length)content.append(document.createTextNode(chars.slice(at).join('')));
   });
  }
  const groups=new Map();for(const m of r.matches||[]){const key=m.source_url||m.source_title||'Локальный источник';const old=groups.get(key)||{title:m.source_title||key,url:m.source_url,count:0,chars:0};old.count++;old.chars+=Number.isFinite(m.characters)?m.characters:0;groups.set(key,old);}
  if(groups.size){panel.append(node('h4',null,'Источники совпадений · '+groups.size));const ul=node('ul','bibliographic-list');for(const s of groups.values()){const li=node('li'),u=ensureURL(s.url);if(u){const a=node('a',null,s.title);a.href=u;a.target='_blank';a.rel='noopener noreferrer';li.append(a);}else li.append(node('strong',null,s.title));li.append(document.createTextNode(' · '+s.count+' фрагм. · '+val(s.chars)+' символов'));ul.append(li);}panel.append(ul);}
  if(!r.restored_summary&&Number.isFinite(r.repeat_groups)){const d=node('details','document-preview');d.append(node('summary',null,'Внутренние повторы · '+val(r.repeat_groups)),node('p','muted','Повторения внутри документа не увеличивают процент внешних заимствований. Показаны до 100 групп и до 30 позиций в группе.'));for(const x of (r.internal_repeats||[]).slice(0,30)){d.append(node('p',null,x.occurrences+' × '+x.text));}if(r.repeated_page_edges?.length){d.append(node('h4',null,'Возможные повторяющиеся колонтитулы'),node('p','muted','Строки на краях страниц требуют проверки и автоматически не исключаются.'));for(const x of r.repeated_page_edges)d.append(node('p',null,x.pages+' стр. · '+x.text));}panel.append(d);}
  panel.append(node('h4',null,r.restored_summary?'Совпадения не сохранены в локальной сводке':r.match_failed?'Сопоставление не завершено':'Подтверждённые совпадения · '+val((r.matches||[]).length)));
  if(r.matches?.length)renderEvidence(panel,r.matches);else if(!r.restored_summary&&!r.match_failed)panel.append(node('p','muted','Подтверждённых совпадений нет в обработанных материалах.'));
  if(r.suspicions?.length){panel.append(node('h4',null,'Требуют проверки · '+val(r.suspicions.length)),node('p','muted','Эти фрагменты не считаются подтверждёнными совпадениями и не меняют процент.'));renderEvidence(panel,r.suspicions,true);}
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
