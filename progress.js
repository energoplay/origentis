/* Actual stages only for real jobs; isolated illustrative sample. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
let active=false,mode=null,phase=0,terminal=false,timer=null;
const panel=()=>$('check-progress');
function render(n,detail,done=false){
 phase=Math.max(phase,n);
 $('scan-fill').style.width=(done?100:phase*25)+'%';
 $('scan-track').setAttribute('aria-valuenow',String(done?4:phase));
 $('scan-track').setAttribute('aria-valuetext',done?'Готово':'Этап '+(phase+1)+' из 4');
 $('scan-steps').querySelectorAll('[data-step]').forEach((el,i)=>{el.classList.toggle('is-done',done||i<phase);el.classList.toggle('is-current',!done&&i===phase);if(!done&&i===phase)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');el.querySelector('span').textContent=done||i<phase?'✓':String(i+1).padStart(2,'0');});
 $('scan-detail').textContent=detail;
}
function stopSample(){if(timer!==null){clearTimeout(timer);timer=null;}if(mode==='sample'){mode=null;active=false;panel().hidden=true;$('sample-run').disabled=false;}}
function start(name,sample=false){
 stopSample();$('sample-result').hidden=true;active=true;terminal=false;mode=sample?'sample':'real';phase=0;
 panel().hidden=false;panel().classList.remove('scan-error','scan-complete');$('scan-mode').textContent=sample?'ПРИМЕР · УСЛОВНЫЕ ДАННЫЕ':'АНАЛИЗ ДОКУМЕНТА';$('scan-title').textContent=sample?'Пример процесса проверки':'Проверяем документ';$('scan-name').textContent=name;$('scan-live').textContent=sample?'Пример':'В работе';$('sample-run').disabled=true;render(0,sample?'Иллюстрация этапов, без анализа файла.':'Подготовка документа…');
 panel().scrollIntoView({block:'nearest'});
}
function notice(s,error){
 if(!active||mode!=='real'||terminal||!s)return;
 if(error||/отменена/i.test(s)){terminal=true;panel().classList.add('scan-error');$('scan-live').textContent=error?'Ошибка':'Отменено';$('scan-title').textContent=error?'Проверка не завершена':'Проверка отменена';$('scan-detail').textContent=s;return;}
 let n=phase;
 if(/смыслов|модел|признак.*ии|формируем отч/i.test(s))n=2;
 else if(/источник|совпаден|сопостав|ищем/i.test(s))n=1;
 render(n,s);
}
function finish(){
 if(!active)return;terminal=true;panel().classList.add('scan-complete');$('scan-live').textContent=mode==='sample'?'Пример готов':'Готово';$('scan-title').textContent=mode==='sample'?'Пример отчёта готов':'Обработка завершена';render(3,'Результаты доступны ниже.',true);
}
function end(){if(mode!=='real')return;active=false;mode=null;$('sample-run').disabled=false;}
function sample(){
 if(active)return;start('Условный документ',true);
 const steps=['Подготовка — пример','Сопоставление — пример','Анализ ИИ — пример','Формирование отчёта — пример'];
 let i=0;function next(){if(mode!=='sample')return;if(i<4){render(i,steps[i]);i++;timer=setTimeout(next,700);}else{timer=null;finish();active=false;mode=null;$('sample-run').disabled=false;$('sample-result').hidden=false;$('sample-result').scrollIntoView({block:'nearest'});}}next();
}
function samplePdf(){
 const c=document.createElement('canvas');c.width=1240;c.height=1754;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
 const t=(s,x,y,size,color='#171431',weight=400)=>{g.fillStyle=color;g.font=weight+' '+size+'px Arial, sans-serif';g.fillText(s,x,y);};
 g.fillStyle='#eee9ff';g.fillRect(0,0,1240,260);t('Origentis',80,105,56,'#4936ba',700);t('ПРИМЕР ОТЧЁТА — НЕ РЕЗУЛЬТАТ ПРОВЕРКИ',80,185,31,'#4936ba',700);t('Условный документ · данные придуманы для макета',80,325,27);
 [['Заимствования (пример)','12,40%','#bc8542'],['ИИ (пример)','18,60%','#7458de'],['Без совпадений (пример)','87,60%','#268b78']].forEach(([name,value,color],i)=>{const y=390+i*215;g.fillStyle='#f8f6ff';g.fillRect(80,y,1080,180);t(name,110,y+52,30);t(value,110,y+126,60,color,700);});
 t('Файл не анализировался. Значения не измерены.',80,1130,30,'#4936ba',700);t('Не использовать как подтверждение оригинальности или авторства.',80,1180,27);g.save();g.translate(620,1400);g.rotate(-.16);g.textAlign='center';t('ОБРАЗЕЦ',0,0,118,'#e1dafb',800);g.restore();t('Origentis · пример интерфейса',80,1650,26);
 const blob=window.OrigentisReport.pdfFromCanvas(c),u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='Origentis-образец.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);
}
window.OrigentisProgress={start,notice,finish,end};
window.addEventListener('DOMContentLoaded',()=>{$('sample-run').addEventListener('click',sample);$('sample-pdf').addEventListener('click',samplePdf);$('sample-close').addEventListener('click',()=>{$('sample-result').hidden=true;if(!active)panel().hidden=true;});});
})();