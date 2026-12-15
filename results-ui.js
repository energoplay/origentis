/* Result workspace, built from real analyzer output. */
(function(){
'use strict';
const D=window.OrigentisData,{val,pct,colors}=D,$=id=>document.getElementById(id);
const el=(tag,c,t)=>{const e=document.createElement(tag);if(c)e.className=c;if(t!==undefined)e.textContent=String(t);return e;};
const btn=(t,fn,c='button')=>{const b=el('button',c,t);b.type='button';b.addEventListener('click',fn);return b;};
const anchor=(text,url)=>{const a=el('a',null,text);if(D.link(url)){a.href=url;a.target='_blank';a.rel='noopener noreferrer';}return a;};
const subtitle=(p,t)=>p.append(el('h4','res-heading',t));
const metric=(label,value,detail,accent)=>{const m=el('div','res-stat');m.append(el('small',null,label),el('strong',null,value));if(accent)m.style.setProperty('--metric-color',accent);if(detail)m.append(el('small','muted',detail));return m;};
function tabs(panel,names){const bar=el('div','res-tabs');bar.setAttribute('role','tablist');bar.setAttribute('aria-label','Разделы результатов');const pages=el('div','res-pages'),sections=[],buttons=[];
 function select(i,focus=false){buttons.forEach((b,j)=>{b.setAttribute('aria-selected',String(i===j));b.tabIndex=i===j?0:-1;sections[j].hidden=i!==j;});if(focus)buttons[i].focus();}
 names.forEach((n,i)=>{const id='result-tab-'+i,s=el('section','res-tab-panel');s.id=id+'-panel';s.setAttribute('role','tabpanel');s.setAttribute('aria-labelledby',id);const b=btn(n,()=>select(i),'res-tab');b.id=id;b.setAttribute('role','tab');b.setAttribute('aria-controls',s.id);b.addEventListener('keydown',e=>{let k;if(e.key==='ArrowRight')k=(i+1)%names.length;else if(e.key==='ArrowLeft')k=(i+names.length-1)%names.length;else if(e.key==='Home')k=0;else if(e.key==='End')k=names.length-1;else return;e.preventDefault();select(k,true);});buttons.push(b);sections.push(s);bar.append(b);pages.append(s);});panel.append(bar,pages);select(0);return {sections,select};
}
function evidence(parent,m){parent.replaceChildren();if(!m){parent.append(el('p','muted','Выберите выделенный фрагмент или строку списка.'));return;}
 parent.append(el('span','res-kind',D.type(m)),el('h4',null,m.source_title||'Источник'));
 if(D.link(m.source_url))parent.append(anchor(m.source_url,m.source_url));
 parent.append(el('p','muted','Страница: '+val(m.page)+' · позиция: '+val(m.start)+'–'+val(m.end)+' · сходство: '+pct(Number.isFinite(m.similarity)?100*m.similarity:null)));
 if(m.confidence==='candidate'||!['borrowed','quoted'].includes(m.kind))parent.append(el('p','notes','Кандидат для проверки, не доказанное заимствование.'));
 const pair=el('div','res-pair');for(const [k,v] of [['Документ',m.text||m.document_text],['Источник',m.source_text||m.snippet]]){const box=el('div');box.append(el('strong',null,k),el('p',null,v||'Не предоставлено'));pair.append(box);}parent.append(pair);
}
function detectorPanel(panel,a,text){
 const d=a.detector;
 if(d){
  subtitle(panel,'Признаки машинной генерации');
  panel.append(metric('Локальная оценка',d.status,d.detail,colors.ai));
  if(d.level)panel.append(el('p','muted',d.level+' · '+(d.covered??0)+' из '+(d.words??0)+' слов модели'));
  else if(Number.isFinite(d.covered))panel.append(el('p','muted','Проанализировано '+val(d.covered)+' из '+val(d.words)+' слов модели'));
  if(d.confidence)panel.append(el('p','muted','Уверенность модели · '+d.confidence+(d.flaggedWords?' · слов в выделенных участках '+val(d.flaggedWords):'')));
  panel.append(el('p','notes','Слова подсчитываются токенизатором модели. Оценка не устанавливает авторство. Для белорусского языка и академических работ качество не подтверждено.'));
 }
 if(!text)return;
 function excerpts(title,rows,label,highlight){
  if(!rows?.length)return;
  subtitle(panel,title);
  const list=el('div','res-evidence-list');
  let i=0;
  const more=btn('Показать ещё',append);
  function append(){
   const stop=Math.min(i+12,rows.length);
   for(;i<stop;i++){
    const row=rows[i],item=el('details','res-evidence-row');
    item.append(el('summary',null,label(row,i)));
    item.addEventListener('toggle',()=>{
     if(item.open&&item.children.length===1)item.append(el(highlight?'mark':'p',null,text.slice(row.start,row.end)));
    });
    list.append(item);
   }
   more.hidden=i>=rows.length;
  }
  append();panel.append(list,more);
 }
 excerpts('Участки для ручной проверки',d?.regions,(_,i)=>'Фрагмент '+(i+1)+' · раскрыть текст',true);
 if(a.local?.length){
  panel.append(el('p','notes','Раскройте участок для просмотра текста. Разнообразие — доля разных слов в окне до 240 слов. Сдвиг показывает различие словарных частот соседних участков от 0 до 1. Язык определён приблизительно.'));
  const names={ru:'RU',be:'BE',en:'EN',mixed:'смешанный',und:'язык не определён'};
  excerpts('Стиль по участкам',a.local,(x,i)=>'№ '+(i+1)+' · '+names[x.language]+' · слов '+val(x.words)+' · разнообразие '+pct(100*x.diversity)+' · знаков на 100 слов '+val(x.punctuation)+' · сдвиг '+val(x.shift));
 }
}
function textViewer(p,r){const chars=typeof r.document_text==='string'?Array.from(r.document_text):[],rows=[...(r.matches||[]).map(m=>({m,cat:m.kind==='quoted'?'quote':'exact'})),...(r.suspicions||[]).map(m=>({m,cat:m.kind==='lexical_candidate'?'lexical':'semantic'}))].filter(x=>Number.isInteger(x.m.start)&&Number.isInteger(x.m.end)&&x.m.start>=0&&x.m.end>x.m.start&&x.m.end<=chars.length);
 const per=16000,total=Math.max(1,Math.ceil(chars.length/per)),controls=el('div','res-controls'),filter=el('select','res-select'),position=el('span','muted'),text=el('div','res-document'),inspect=el('aside','res-inspector'),list=el('div','res-evidence-list');let at=0,source=null,chosen=null,shown=0;
 for(const [k,t] of [['all','Все категории'],['exact','Точные совпадения'],['quote','Цитаты'],['lexical','Изменённые фрагменты'],['semantic','Смысловые кандидаты']]){const opt=el('option',null,t);opt.value=k;filter.append(opt);}filter.setAttribute('aria-label','Фильтр совпадений');const previous=btn('Назад',()=>{at--;draw()}),next=btn('Далее',()=>{at++;draw()}),clear=btn('Все источники',()=>{source=null;chosen=null;refresh()});controls.append(filter,previous,position,next,clear);clear.hidden=true;
 const layout=el('div','res-reader');layout.append(text,inspect);p.append(controls,layout);subtitle(p,'Список фрагментов');p.append(list);const more=btn('Показать ещё',()=>drawList(false));p.append(more);
 function active(){return rows.filter(x=>(filter.value==='all'||x.cat===filter.value)&&(!source||D.key(x.m)===source));}
 function draw(){at=Math.max(0,Math.min(total-1,at));previous.disabled=at===0;next.disabled=at>=total-1;position.textContent=(at+1)+' / '+total+' · часть текста';const start=at*per,end=Math.min(chars.length,start+per);text.replaceChildren();if(!chars.length){text.append(el('p','muted','Извлечённый текст недоступен.'));return;}
 const candidates=active().filter(x=>x.m.start<end&&x.m.end>start),boundaries=new Set([start,end]);for(const x of candidates){boundaries.add(Math.max(start,x.m.start));boundaries.add(Math.min(end,x.m.end));}
 const points=[...boundaries].sort((a,b)=>a-b);for(let i=0;i<points.length-1;i++){const a=points[i],b=points[i+1],s=chars.slice(a,b).join('');const hits=candidates.filter(x=>x.m.start<=a&&x.m.end>=b).sort((a,b)=>['quote','exact','lexical','semantic'].indexOf(a.cat)-['quote','exact','lexical','semantic'].indexOf(b.cat));if(!hits.length)text.append(document.createTextNode(s));else{const mark=el('button','res-mark '+hits[0].cat,s);mark.type='button';mark.setAttribute('aria-label',D.type(hits[0].m)+': '+s);mark.addEventListener('click',()=>{chosen=hits[0].m;evidence(inspect,chosen);if(hits.length>1){const group=el('div','res-controls');for(const h of hits)group.append(btn(D.type(h.m),()=>evidence(inspect,h.m)));inspect.append(group);}});text.append(mark);}}
 }
 function drawList(reset){if(reset){list.replaceChildren();shown=0;}const a=active(),end=Math.min(shown+30,a.length);for(;shown<end;shown++){const x=a[shown],b=btn(D.type(x.m)+' · '+(x.m.source_title||'Источник')+' · '+pct(Number.isFinite(x.m.similarity)?100*x.m.similarity:null),()=>{chosen=x.m;at=Math.floor(x.m.start/per);draw();evidence(inspect,chosen);text.scrollIntoView({block:'nearest'});},'res-evidence-row');list.append(b);}more.hidden=shown>=a.length;if(!a.length&&reset)list.append(el('p','muted','Нет доступных фрагментов в этой категории.'));}
 function refresh(){clear.hidden=!source;draw();drawList(true);evidence(inspect,chosen);}
 filter.addEventListener('change',()=>{chosen=null;refresh()});refresh();return {showSource(k){source=k;filter.value='all';const first=active()[0];at=first?Math.floor(first.m.start/per):0;chosen=first?.m||null;refresh();}};
}
async function preview(r,initial='brief'){
 const dialog=el('dialog','res-preview'),head=el('div','res-preview-head'),body=el('div','res-preview-body'),canvas=el('canvas'),info=el('p','muted','Подготовка PDF…'),kind=el('select','res-select');for(const [k,l] of [['brief','Краткий PDF'],['extended','Подробный PDF']]){const o=el('option',null,l);o.value=k;kind.append(o);}kind.value=initial;kind.setAttribute('aria-label','Вид отчёта');
 let blob=null,pdf=null,page=1,zoom=1,serial=0,task=null,closed=false,renderTask=null;
 const pageLabel=el('span','muted'),zoomLabel=el('span','muted','100 %');
 const redraw=async()=>{if(!pdf||closed)return;const id=++serial;if(renderTask){try{renderTask.cancel();await renderTask.promise}catch{}renderTask=null;}const p=await pdf.getPage(page);if(id!==serial||closed)return;const base=p.getViewport({scale:1}),scale=Math.min(2.5,Math.max(.35,(body.clientWidth-24)/base.width))*zoom,v=p.getViewport({scale:scale*Math.min(devicePixelRatio||1,2)});canvas.width=Math.ceil(v.width);canvas.height=Math.ceil(v.height);canvas.style.width=Math.ceil(v.width/Math.min(devicePixelRatio||1,2))+'px';canvas.style.height='auto';pageLabel.textContent=page+' / '+pdf.numPages;zoomLabel.textContent=Math.round(zoom*100)+' %';try{renderTask=p.render({canvasContext:canvas.getContext('2d'),viewport:v});await renderTask.promise;if(id===serial)info.textContent='Предпросмотр фактически созданного PDF.';}catch(e){if(id===serial&&!closed)info.textContent='Не удалось отобразить страницу. PDF можно скачать.';}};
 const prev=btn('‹',()=>{if(pdf&&page>1){page--;redraw().catch(()=>{});}}),next=btn('›',()=>{if(pdf&&page<pdf.numPages){page++;redraw().catch(()=>{});}});prev.setAttribute('aria-label','Предыдущая страница');next.setAttribute('aria-label','Следующая страница');
 const save=btn('Скачать PDF',()=>{if(blob)window.OrigentisReport.save(blob,window.OrigentisReport.filename(r,kind.value));},'button primary'),print=btn('Открыть / печать',()=>{if(!blob)return;const url=URL.createObjectURL(blob);const a=el('a');a.href=url;a.target='_blank';a.rel='noopener';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000);});
 const close=btn('Закрыть',()=>dialog.close()),tools=el('div','res-preview-tools');head.append(el('strong',null,'Предпросмотр отчёта'),close);tools.append(kind,prev,pageLabel,next,btn('−',()=>{zoom=Math.max(.5,zoom-.25);redraw().catch(()=>{});}),zoomLabel,btn('+',()=>{zoom=Math.min(2,zoom+.25);redraw().catch(()=>{});}),save,print);
 if(document.fullscreenEnabled)tools.append(btn('Полный экран',()=>{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else dialog.requestFullscreen().catch(()=>{});}));
 body.append(canvas);dialog.append(head,tools,info,body);document.body.append(dialog);dialog.showModal();
 async function load(){const id=++serial;save.disabled=print.disabled=true;info.textContent='Подготовка PDF…';blob=null;canvas.width=1;canvas.height=1;if(renderTask)try{renderTask.cancel();await renderTask.promise}catch{}renderTask=null;if(task)await task.destroy().catch(()=>{});pdf=null;
  try{const b=await window.OrigentisReport.generate(r,kind.value);if(id!==serial||closed)return;blob=b;save.disabled=print.disabled=false;const api=await import('./pdf.mjs');api.GlobalWorkerOptions.workerSrc=new URL('./pdf.worker.mjs',location.href).href;task=api.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false});const parsed=await task.promise;if(id!==serial||closed){await parsed.destroy();return;}pdf=parsed;page=1;zoom=1;await redraw();}catch(e){if(id===serial&&!closed)info.textContent=e.message||'PDF не удалось подготовить.';}}
 kind.addEventListener('change',load);dialog.addEventListener('close',()=>{closed=true;serial++;if(renderTask)renderTask.cancel();if(task)task.destroy().catch(()=>{});dialog.remove();});await load();
}
function render(panel,r,actions){
 const group=D.sources(r),a=r.ai_style||{},c=r.coverage||{},usable=!r.restored_summary;
 if(usable){actions.append(btn('Предпросмотр',()=>preview(r).catch(e=>alert(e.message))),btn('Расширенный PDF',()=>window.OrigentisReport.download(r,'extended').catch(e=>alert(e.message))));}
 const t=tabs(panel,['Общие результаты','Заимствования','Источники','Анализ ИИ','Документ']),[overview,borrow,source,ai,doc]=t.sections;
 const notice=el('aside','res-scope');notice.id='score-scope';notice.append(el('strong',null,r.percent?'Показатели по доступным материалам':'Общий процент не рассчитан'),el('p',null,D.scope(r)));if(D.searchLabel(r))notice.append(el('small','muted',D.searchLabel(r)));
 if(r.score?.search?.state==='local'&&!r.restored_summary){
  notice.append(btn('Настроить поиск в интернете',()=>{
   const option=$('external');
   option.scrollIntoView({block:'center'});
   option.focus({preventScroll:true});
  }));
 }overview.append(notice);
 const summary=el('div','res-summary'),ring=el('div','res-ring'),chart=el('div','res-ring-chart');const matched=D.matchedShare(r);let grad=[],angle=0;if(matched>0)for(const k of Object.keys(D.labels)){const x=Number(r.percent[k])||0;grad.push(colors[k]+' '+angle+'% '+(angle+x)+'%');angle+=x;}chart.style.background=matched>0?'conic-gradient('+grad.join(',')+')':'#e6edf2';const centre=el('div','res-ring-center');centre.append(el('strong',null,D.share(matched)),el('small',null,r.percent?'Найдено совпадений':'Сопоставление'));chart.append(centre);ring.append(chart);const desc=el('p','muted',r.percent?'Совпадения в материалах, с которыми выполнено сравнение.':'Причина указана в сводке.');ring.append(desc);
 const categories=el('div','res-categories');for(const [k,l] of Object.entries(D.labels)){if(k==='self'&&!r.counts?.self||k==='original'&&r.percent?.original===100)continue;const line=btn('',()=>{desc.textContent=({original:'Без найденных совпадений: не доказательство авторства.',borrowed:'Подтверждённые совпадения без распознанных цитат.',quoted:'Совпадения с подтверждённой ссылкой на источник.',self:'Авторство не установлено.'})[k];},'res-category');line.style.setProperty('--category',colors[k]);line.append(el('i'),el('span',null,k==='quoted'?'Цитаты':l),el('strong',null,D.share(r.percent?.[k])));categories.append(line);}
 if(!r.percent&&Number.isFinite(r.observed_borrowed))categories.append(metric('Подтверждённые совпадения без цитат',pct(r.observed_borrowed),'Только обработанный текст',colors.borrowed));
 const bar=el('div','res-bar');if(r.percent)for(const k of Object.keys(D.labels)){const s=el('i');s.style.width=(Number(r.percent[k])||0)+'%';s.style.background=colors[k];bar.append(s);}if(matched>0)categories.append(bar);categories.append(el('small','muted','Самоцитирование не установлено.'));
 summary.append(ring,categories,metric('Индекс стилевого однообразия',D.aiValue(r),'Не вероятность ИИ и не доля машинного текста',colors.ai));overview.append(summary);
 const stats=el('div','res-stats');for(const [k,v] of D.stat(r).slice(1))stats.append(metric(k,v));stats.append(metric('Источники с совпадениями',r.restored_summary?'—':val(group.length)),metric('Полные тексты',val(r.source_count??c.full_texts)));overview.append(stats);
 const warnings=D.warnings(r);if(warnings.length){const d=el('details','res-details');d.append(el('summary',null,'Ограничения и примечания · '+warnings.length));const list=el('ul');warnings.forEach(w=>list.append(el('li',null,w)));d.append(list);overview.append(d);}
 if(!r.restored_summary){const a=anchor('Открыть незарегистрированную сводку',window.OrigentisShare.url(r));a.className='report-share-link';overview.append(a);}
 subtitle(borrow,'Совпадения в тексте');borrow.append(el('p','muted','Точные совпадения и цитаты учитываются раздельно. Изменённые и смысловые кандидаты требуют ручной оценки.'));const viewer=textViewer(borrow,r);
 subtitle(source,'Подтверждённые источники · '+(r.restored_summary?'—':group.length));source.append(el('p','muted','Доля — часть символов в расчёте, подтверждённая соответствующим источником. Кандидаты не включены.'));const sort=el('select','res-select');for(const [k,l] of [['chars','По объёму совпадений'],['type','По типу источника']]){const o=el('option',null,l);o.value=k;sort.append(o);}sort.setAttribute('aria-label','Сортировка источников');source.append(sort);const list=el('div','res-source-list');source.append(list);
 const showSources=()=>{list.replaceChildren();const sorted=group.slice().sort((a,b)=>sort.value==='type'?a.provider.localeCompare(b.provider,'ru')||b.chars-a.chars:b.chars-a.chars);if(!sorted.length)list.append(el('p','muted',r.restored_summary?'Источники не сохранены.':'Подтверждённых источников в доступных результатах нет.'));for(const [i,s] of sorted.entries()){const row=el('div','res-source-row');row.append(el('span','res-source-no',String(i+1).padStart(2,'0')));const b=el('div');b.append(s.url?anchor(s.title,s.url):el('strong',null,s.title),el('small','muted',s.domain+' · '+s.provider));row.append(b,metric('Фрагменты',val(s.count)),metric('Доля текста',pct(s.share)),btn('Фрагменты',()=>{t.select(1);viewer.showSource(s.key);}));list.append(row);}};sort.addEventListener('change',showSources);showSources();
 subtitle(source,'Области поиска и фактический охват');source.append(el('p','muted','Поисковых фрагментов: '+val(c.windows_searched)+' / '+val(c.windows_total)+' · полных текстов: '+val(c.full_texts)));
 if(Number.isFinite(c.local_indexed))source.append(el('p','muted','Документов в опрошенных индексах · '+val(c.local_indexed)+' · подтверждённых фрагментов · '+val(r.matches.length)));
 if(c.semantic_sampling){const s=c.semantic_sampling;source.append(el('p','muted','Смысловая проверка · фрагменты документа '+val(s.documents_checked)+' / '+val(s.documents_total)+' · фрагменты источников '+val(s.sources_checked)+' / '+val(s.sources_total)));}
 if(c.document_chars>0&&Number.isFinite(c.searched_chars))source.append(el('p','muted','Фрагменты с ответами поисковых сервисов охватывают '+pct(100*c.searched_chars/c.document_chars)+' текста. Ответ может быть пустым. Полные тексты сравниваются локально.'));
 for(const p of c.providers||[]){const row=el('div','res-provider');row.append(el('strong',null,p.name||'Источник'),el('span','muted',D.providerStatus(p.state??p.status)+(Number.isFinite(p.queries)?' · запросов '+val(p.queries):'')+(Number.isFinite(p.sources)?' · текстов '+val(p.sources):'')));source.append(row);}
 if(c.bibliography?.length){subtitle(source,'Crossref · библиографические сведения');source.append(el('p','muted','Метаданные не считаются полнотекстовыми совпадениями.'));for(const m of c.bibliography)source.append(anchor(m.title||'Запись DOI',m.url));}
 detectorPanel(ai,a,r.document_text);
 if(a.method==='style-index-lexical')ai.append(el('p','notes','Стилевой индекс рассчитан по лексике и повторам. Для оценки длины и начал предложений нужно восемь предложений.'));
 subtitle(ai,'Стилевой анализ');const ac=metric('Индекс стилевого однообразия',D.aiValue(r),'Не вероятность генерации и не доказательство авторства.',colors.ai);ai.append(ac);if(Number.isFinite(a.index)){const bar=el('div','res-bar'),i=el('i');i.style.width=Math.min(100,Math.max(0,a.index))+'%';i.style.background=colors.ai;bar.append(i);ai.append(bar);}const ag=el('div','res-stats');for(const [k,v] of D.aiMetrics(a))if(Number.isFinite(v))ag.append(metric(k,val(v)));ai.append(ag,el('p','notes','Методика измеряет языковые характеристики. Научный стиль и грамотность не доказывают использование ИИ.'+(a.state==='insufficient'?' Требуется минимум 150 слов.':'')));
 subtitle(doc,'Информация о документе');const dl=el('dl','res-meta');for(const [k,v] of [['Название',r.name],...D.stat(r),['Дата проверки',D.date(r.date)],['Номер',r.id],['Версия алгоритма',r.version],['Символов в расчёте',val(r.eligible)],['Смысловой анализ',D.semanticStatus(c.semantic_state)]]){dl.append(el('dt',null,k),el('dd',null,v??'—'));}doc.append(dl);if(!Number.isFinite(r.pages))doc.append(el('p','muted','Точная пагинация не определена для данного формата.'));if(r.internal_repeats?.length){subtitle(doc,'Внутренние повторения');doc.append(el('p','muted','Не считаются внешними заимствованиями.'));for(const x of r.internal_repeats)doc.append(el('p',null,x.occurrences+' × '+x.text));}if(r.repeated_page_edges?.length){subtitle(doc,'Возможные повторяющиеся колонтитулы');for(const x of r.repeated_page_edges)doc.append(el('p',null,x.pages+' стр. · '+x.text));}
}
window.OrigentisResults={render,preview};
})();