/* Actual operation stages; no timer-driven progress. */
(function(){
'use strict';
const $=id=>document.getElementById(id);let active=false,phase=0,terminal=false;
function render(n,detail,done=false){phase=Math.max(phase,n);$('scan-fill').style.width=(done?100:phase*100/7)+'%';$('scan-track').setAttribute('aria-valuenow',String(done?7:phase));$('scan-track').setAttribute('aria-valuetext',done?'Готово':'Этап '+(phase+1)+' из 7');$('scan-steps').querySelectorAll('[data-step]').forEach((el,i)=>{el.classList.toggle('is-done',done||i<phase);el.classList.toggle('is-current',!done&&i===phase);if(!done&&i===phase)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');el.querySelector('span').textContent=done||i<phase?'✓':String(i+1).padStart(2,'0')});$('scan-detail').textContent=detail;}
function start(name){active=true;terminal=false;phase=0;$('check-progress').hidden=false;$('check-progress').classList.remove('scan-error','scan-complete');$('scan-mode').textContent='АНАЛИЗ ДОКУМЕНТА';$('scan-title').textContent='Проверяем документ';$('scan-name').textContent=name;$('scan-live').textContent='В работе';render(0,'Подготовка загрузки…');}
function notice(s,error){if(!active||terminal||!s)return;if(error||/отменена/i.test(s)){terminal=true;$('check-progress').classList.add('scan-error');$('scan-live').textContent=error?'Ошибка':'Отменено';$('scan-title').textContent='Проверка не завершена';$('scan-detail').textContent=s;return;}let n=phase;if(/подготовка данных отчёта|формируем отч/i.test(s))n=6;else if(/анализируем стилев|признак.*ии/i.test(s))n=5;else if(/сопостав|совпаден|смыслов|модел/i.test(s))n=4;else if(/подготовка текста|нормализ/i.test(s))n=2;else if(/ищем|источник/i.test(s))n=3;else if(/извлекаем|читаем|распозна|ocr/i.test(s))n=1;render(n,s);}
function finish(){if(!active)return;terminal=true;$('check-progress').classList.add('scan-complete');$('scan-live').textContent='Готово';$('scan-title').textContent='Обработка завершена';render(6,'Результаты доступны ниже. PDF формируется при скачивании.',true);}
function end(){active=false;}
window.OrigentisProgress={start,notice,finish,end};
})();
