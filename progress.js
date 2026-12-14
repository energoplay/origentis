/* Eight actual operation stages; only the elapsed clock and illustrative graphic animate. */
(function(){
'use strict';
const $=id=>document.getElementById(id),names=['Загрузка документа','Извлечение содержимого','Подготовка текста','Поиск совпадений','Сопоставление источников','Анализ признаков ИИ','Расчёт показателей','Подготовка результатов'];
let active=false,terminal=false,phase=0,limited=new Set(),stats={},startAt=0,timer=null;
const format=v=>Number.isFinite(v)?new Intl.NumberFormat('ru-RU').format(v):'—';
function elapsed(){let s=Math.max(0,Math.floor((performance.now()-startAt)/1000));$('scan-stat-elapsed').textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}
function stop(){if(timer!==null){clearInterval(timer);timer=null;}elapsed();}
function data(){const pair=(n,t)=>Number.isFinite(n)?format(n)+(Number.isFinite(t)?' / '+format(t):''):'—';const values={words:format(stats.words),pages:pair(stats.pagesProcessed,stats.pagesTotal),blocks:format(stats.blocks),fragments:pair(stats.fragmentsChecked,stats.fragmentsTotal),tasks:pair(stats.searchTasksDone,stats.searchTasksTotal),sources:format(stats.sources),matches:format(stats.matches)};for(const [k,v] of Object.entries(values))$('scan-stat-'+k).textContent=v;}
function render(detail,kind='running'){
 const done=kind==='done',failed=kind==='error',cancelled=kind==='cancelled';
 const completed=done?8:phase;
 $('scan-fill').style.width=(completed/8*100)+'%';
 $('scan-track').setAttribute('aria-valuenow',String(completed));$('scan-track').setAttribute('aria-valuetext',completed+' из 8 этапов завершено; это не процент времени');
 $('scan-step-label').textContent=done?'8 из 8 этапов обработано':completed+' из 8 этапов завершено';
 $('scan-step-title').textContent=done?'Результаты доступны':failed?'Обработка остановлена':cancelled?'Проверка отменена':names[phase];
 $('scan-steps').querySelectorAll('[data-step]').forEach((el,i)=>{
  let state=done||i<phase?(limited.has(i)?'limited':'done'):i===phase?(failed?'error':cancelled?'cancelled':'current'):'waiting';
  el.className='is-'+state;el.querySelector('span').textContent=state==='done'?'✓':state==='limited'?'!':state==='error'?'×':String(i+1).padStart(2,'0');
  el.querySelector('small').textContent=({done:'Завершён',limited:'С ограничениями',error:'Ошибка',cancelled:'Отменён',current:'Выполняется',waiting:'Ожидает'})[state];
  if(state==='current')el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');
 });$('scan-detail').textContent=detail;data();
}
function start(name){active=true;terminal=false;phase=0;limited=new Set();stats={};startAt=performance.now();const p=$('check-progress');p.hidden=false;p.classList.remove('scan-error','scan-complete','scan-stopped');$('scan-title').textContent='Проверяем документ';$('scan-name').textContent=name;$('scan-live').textContent='В работе';$('scan-summary').textContent='Не закрывайте вкладку во время обработки. Индикатор показывает завершённые этапы, не оставшееся время.';$('scan-cancel').hidden=false;$('scan-cancel').disabled=false;$('scan-open-results').hidden=true;render('Проверяем файл перед чтением…');elapsed();if(timer!==null)clearInterval(timer);timer=setInterval(elapsed,1000);p.scrollIntoView({block:'start'});}
function update(job){if(!active||terminal)return;if(Number.isInteger(job.step))phase=Math.max(phase,Math.min(7,job.step));Object.assign(stats,job.stats||{});for(const n of job.limitedSteps||[])limited.add(n);render(job.stage||names[phase]);}
function notice(s,error){if(!active||terminal||!s)return;if(error||/отменена/i.test(s)){terminal=true;const cancelled=!error;stop();$('check-progress').classList.add(cancelled?'scan-stopped':'scan-error');$('scan-live').textContent=cancelled?'Отменено':'Ошибка';$('scan-title').textContent=cancelled?'Проверка отменена':'Проверка не завершена';$('scan-summary').textContent='Выбранный файл сохранён в текущей вкладке. Можно начать проверку снова.';$('scan-cancel').hidden=true;render(s,cancelled?'cancelled':'error');}else $('scan-detail').textContent=s;}
function finish(r,job={}){if(!active)return;update(job);terminal=true;stop();if(r.incomplete_document)limited.add(1);if(r.match_failed)limited.add(4);if(r.ai_style?.state!=='indicators')limited.add(5);if(!r.percent)limited.add(6);if(r.coverage?.semantic_state==='unavailable')limited.add(4);Object.assign(stats,{words:r.words,pagesTotal:r.pages,pagesProcessed:Number.isFinite(r.pages)?r.pages:stats.pagesProcessed,sources:r.coverage?.full_texts,matches:r.match_failed?null:r.matches?.length,fragmentsChecked:r.coverage?.windows_searched,fragmentsTotal:r.coverage?.windows_total});phase=7;$('check-progress').classList.add('scan-complete');$('scan-live').textContent=limited.size?'С ограничениями':'Готово';$('scan-title').textContent='Обработка завершена';$('scan-summary').textContent=(r.match_failed?'Сопоставление не выполнено. ':Number.isFinite(r.observed_borrowed)||r.percent?'Данные о совпадениях доступны. ':'Общий процент заимствований недоступен. ')+(r.ai_style?.state==='indicators'?'Стилевой анализ выполнен.':'Стилевой анализ ограничен или недоступен.');$('scan-cancel').hidden=true;$('scan-open-results').hidden=false;render('Можно открыть результаты и скачать существующий PDF-отчёт.','done');}
function end(){if(active&&!terminal)stop();active=false;}
window.OrigentisProgress={start,update,notice,finish,end};
})();