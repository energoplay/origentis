/* Shared presentation of existing result fields. Never calculates a new score. */
(function(root){
'use strict';
const val=n=>Number.isFinite(n)?new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(n):'—';
const pct=n=>Number.isFinite(n)?val(n)+' %':'—';
const share=n=>Number.isFinite(n)?new Intl.NumberFormat('ru-RU',{minimumFractionDigits:1,maximumFractionDigits:1}).format(n)+' %':'Нет оценки';
const matchedShare=r=>r.percent?Math.round(10*((r.percent.borrowed||0)+(r.percent.quoted||0)+(r.percent.self||0)))/10:null;
const searchLabel=r=>({local:'Локальная проверка',sampled:'Выборочный веб-поиск',limited:'Ограниченный веб-поиск'})[r.score?.search?.state];
const date=d=>{const x=new Date(d);return Number.isFinite(x.getTime())?new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Minsk'}).format(x)+' (Минск)':'—'};
const labels={original:'Без найденных совпадений',borrowed:'Заимствования',quoted:'Распознанные цитаты',self:'Самоцитирование'},colors={original:'#176950',borrowed:'#b44f42',quoted:'#356eaa',self:'#8393a5',ai:'#7351a3'};
const status=s=>({completed:'Проверка завершена',completed_with_limits:'Завершена с ограничениями',not_completed:'Проверка не завершена',limited:'Завершена с ограничениями'})[s]||'Статус не подтверждён';
const providerStatus=s=>({active:'Активен',available:'Доступен',limited:'Ограничен',unavailable:'Недоступен',disabled:'Отключён',not_configured:'Не настроен',not_enabled:'Не разрешён',not_applicable:'Не применялся',ok:'Активен',partial:'Ограничен',error:'Недоступен'})[s]||s||'Не указан';
const semanticStatus=s=>({active:'выполнен',limited:'выполнен по выборке',unavailable:'недоступен',not_configured:'не настроен',not_run:'не запускался',disabled:'отключён'})[s]||'не указан';
const link=s=>{try{const u=new URL(s);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null}catch{return null}};
const type=m=>m.kind==='quoted'?'Цитирование':m.kind==='possible_translation'?'Возможный перевод':m.kind==='semantic_candidate'?'Смысловой кандидат':m.kind==='lexical_candidate'?'Изменённый фрагмент':m.kind==='borrowed'?'Точное совпадение':'Кандидат';
const key=m=>{const u=link(m.source_url);if(u){const p=new URL(u);p.hash='';return p.href;}return m.source_url||m.source_title||'local'};
function sources(r){const map=new Map();for(const m of r.matches||[]){const k=key(m);let s=map.get(k);if(!s){const u=link(m.source_url);s={key:k,title:m.source_title||'Локальный источник',url:u,domain:u?new URL(u).hostname:'Локальный материал',provider:m.provider||'Не указан',count:0,chars:0,rows:[]};map.set(k,s);}s.count++;s.chars+=Number.isFinite(m.characters)?m.characters:0;s.rows.push(m);}
return [...map.values()].sort((a,b)=>b.chars-a.chars||b.count-a.count).map(s=>({...s,share:Number.isFinite(r.eligible)&&r.eligible>0?100*s.chars/r.eligible:null}));}
const aiMetrics=a=>[['Предложения',a?.sentences],['Вариативность длины',a?.variation],['Повторные начала',a?.repeated],['Шаблонные обороты',a?.templates],['Лексическое разнообразие MATTR',a?.mattr],['Повтор триграмм, %',Number.isFinite(a?.trigram_repeat)?100*a.trigram_repeat:null],['Энтропия слов, бит',a?.entropy],['Шаблоны / 1000 слов',a?.template_density],['Вариативность абзацев',a?.paragraph_variation],['Локальный лексический сдвиг',a?.lexical_shift]];
const format=r=>String(r.name||'').match(/\.([a-z0-9]{1,6})$/i)?.[1]?.toUpperCase()||'Не указан';
const stat=r=>[['Формат',format(r)],['Страниц',Number.isFinite(r.pages)?val(r.pages):'Не определено'],['Слов',val(r.words)],['Символов с пробелами',val(r.chars_with_spaces)],['Символов без пробелов',val(r.chars_without_spaces)]];
const scope=r=>r.score?.message||'Сравнение ограничено доступными источниками.';
const warnings=r=>[...new Set([...(r.warnings||[]),...(r.coverage?.warnings||[])].filter(x=>typeof x==='string'&&x.trim()))];
const aiValue=r=>Number.isFinite(r.ai_style?.index)?val(r.ai_style.index)+' / 100':r.ai_style?.state==='insufficient'?'Недостаточно текста':'Не рассчитано';
root.OrigentisData={val,pct,share,matchedShare,searchLabel,date,labels,colors,status,providerStatus,semanticStatus,link,type,key,sources,aiMetrics,format,stat,scope,warnings,aiValue};
})(window);