/* Opt-in registration of metadata and exact PDF SHA-256, never document bytes. */
(function(){
'use strict';
const $=id=>document.getElementById(id),api=window.OrigentisRegistryConfig.api.replace(/\/$/,'');
const el=(tag,cls,t)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(t!==undefined)e.textContent=String(t);return e;};
const idOK=/^[a-f0-9]{32}$/,hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join(''),digest=async b=>hex(await crypto.subtle.digest('SHA-256',b));
const number=v=>Number.isFinite(v)?v:null,int=v=>Number.isSafeInteger(v)&&v>=0?v:null,clean=(s,max)=>String(s||'').replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,max);
const cache=new Map();
function verifyURL(id){const u=new URL('./verify.html',location.href);u.searchParams.set('id',id);return u.href}
function metadata(r){const a=r.ai_style||{},c=r.coverage||{};return {name:clean(r.name,220)||'Документ',version:clean(r.version,64)||'не указана',date:new Date(r.date).toISOString(),pages:int(r.pages),words:int(r.words),chars:int(r.chars_with_spaces),chars_no_spaces:int(r.chars_without_spaces),sources:int(r.source_count??c.full_texts),windows:int(c.windows_searched),windows_total:int(c.windows_total),original:number(r.percent?.original),borrowed:number(r.percent?.borrowed),observed:number(r.observed_borrowed),ai_index:number(a.index),ai_state:['indicators','insufficient'].includes(a.state)?a.state:'unavailable',incomplete:!!r.incomplete_document,scope:clean(r.score?.message||'Охват ограничен доступными источниками.',450)}}
async function request(path,opts={}){
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),15000);
 try{const res=await fetch(api+path,{cache:'no-store',credentials:'omit',signal:c.signal,...opts});let data;try{data=await res.json()}catch{throw Error('Реестр вернул некорректный ответ.');}
 if(!res.ok){const e=Error(({404:'Отчёт не найден или ключ неверен.',410:'Отчёт отозван.',409:'Номер уже зарегистрирован. Используйте ранее сохранённый PDF.',429:'Лимит запросов. Повторите позже.',503:'Реестр временно недоступен.'})[res.status]||'Запрос не выполнен.');e.status=res.status;throw e;}return data;}finally{clearTimeout(timer)}
}
function download(blob,name){const u=URL.createObjectURL(blob),a=el('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
async function register(r){
 if(!idOK.test(r.id||''))throw Error('Некорректный номер отчёта.');
 if(r.status==='not_completed')throw Error('Незавершённую проверку нельзя зарегистрировать.');
 if(cache.has(r.id)){const s=cache.get(r.id);download(s.blob,s.name);return s;}
 if(!confirm('Сохранить в реестре имя файла, дату, показатели и SHA-256 отчёта? Эти данные доступны любому, у кого есть номер или QR. Исходный текст и PDF не передаются.'))return null;
 const m=metadata(r),url=verifyURL(r.id),token=hex(crypto.getRandomValues(new Uint8Array(32)));
 const blob=window.OrigentisReport.pdfFromCanvas(window.OrigentisReport.drawBrief({...r,registry_url:url,name:m.name}));
 const sha=await digest(await blob.arrayBuffer()),tokenHash=await digest(new TextEncoder().encode(token));
 await request('/reports',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:r.id,metadata:m,pdf_sha256:sha,delete_sha256:tokenHash})});
 const name='Origentis — '+r.id+'.pdf',s={blob,name,url,token};cache.set(r.id,s);
 try{localStorage.setItem('origentis-delete-'+r.id,token)}catch{}
 download(blob,name);return s;
}
function addActions(r,actions,panel){
 const btn=el('button','button primary','Зарегистрировать и скачать PDF'),notice=el('p','muted');btn.type='button';actions.prepend(btn);panel.append(notice);
 btn.addEventListener('click',async()=>{btn.disabled=true;notice.textContent='Подготовка PDF и регистрация…';try{const s=await register(r);if(!s){notice.textContent='Регистрация отменена.';return;}notice.replaceChildren(el('strong',null,'Отчёт зарегистрирован. '));const l=el('a',null,'Проверить отчёт');l.href=s.url;l.target='_blank';l.rel='noopener';notice.append(l,document.createTextNode(' · '));const k=el('button','button','Скачать ключ отзыва');k.type='button';k.addEventListener('click',()=>download(new Blob(['Origentis — ключ отзыва\nНомер: '+r.id+'\nКлюч: '+s.token+'\nХраните конфиденциально.'],{type:'text/plain;charset=utf-8'}),'Origentis-delete-'+r.id+'.txt'));notice.append(k);btn.textContent='Скачать зарегистрированный PDF';}catch(e){notice.textContent=e.message||'Регистрация не выполнена. Можно скачать локальный PDF.';}finally{btn.disabled=false}});
}
const fmt=v=>v==null?'Не рассчитано':new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(v),pct=v=>v==null?'Не рассчитано':fmt(v)+'%';
let current=null,serial=0;
function status(msg,kind){const s=$('verify-status');s.textContent=msg;s.className='verify-status '+kind;}
function display(row){const m=row.metadata,grid=$('verify-metrics');grid.replaceChildren();
 const pairs=[['Название документа',m.name],['Номер отчёта',row.id],['Дата проверки (клиент)',new Date(m.date).toLocaleString('ru-RU')],['Зарегистрирован сервером',new Date(row.registered_at).toLocaleString('ru-RU')],['Версия алгоритма',m.version],['Страниц',fmt(m.pages)],['Слов',fmt(m.words)],['Символов с пробелами',fmt(m.chars)],['Символов без пробелов',fmt(m.chars_no_spaces)],['Без обнаруженных совпадений',pct(m.original)],['Заимствования',pct(m.borrowed)],['Совпадения в обработанном тексте',pct(m.observed)],['Индекс стилевого однообразия',m.ai_index==null?(m.ai_state==='insufficient'?'Недостаточно текста':'Не рассчитано'):fmt(m.ai_index)+'/100'],['Источников с полным текстом',fmt(m.sources)],['Фрагменты внешнего поиска',fmt(m.windows)+' / '+fmt(m.windows_total)]];
 for(const [k,v] of pairs){const c=el('div','verify-cell');c.append(el('small',null,k),el('strong',null,v));grid.append(c)}
 $('verify-scope').textContent=m.scope+(m.incomplete?' Документ прочитан не полностью.':'');$('verify-hash').textContent=row.pdf_sha256;$('verify-details').hidden=false;$('verify-link').href=verifyURL(row.id);$('verify-link').textContent='Постоянная ссылка на отчёт';$('delete-token').value='';try{$('delete-token').value=localStorage.getItem('origentis-delete-'+row.id)||''}catch{}
}
async function lookup(id){id=id.trim().toLowerCase().replace(/-/g,'');const ticket=++serial;current=null;$('verify-details').hidden=true;$('verify-file').value='';$('pdf-status').textContent='';
 if(!idOK.test(id)){status('Введите полный номер: 32 шестнадцатеричных символа.','warn');return}
 $('verify-id').value=id;status('Ищем запись в реестре…','');history.replaceState(null,'',verifyURL(id));
 try{const row=await request('/reports/'+id);if(ticket!==serial)return;current=row;display(row);status('Запись найдена · PDF ещё не сверён','good');}catch(e){if(ticket===serial)status(e.message||'Реестр недоступен.','warn')}
}
function mount(){if(!$('verify-form'))return;
 $('verify-form').addEventListener('submit',e=>{e.preventDefault();lookup($('verify-id').value)});
 $('verify-file').addEventListener('change',async()=>{const f=$('verify-file').files[0],r=current,t=serial,s=$('pdf-status');if(!r||!f)return;if(f.size<5||f.size>20*1024*1024||!f.name.toLowerCase().endsWith('.pdf')){s.textContent='Выберите PDF до 20 МиБ.';return}try{if(new TextDecoder().decode(await f.slice(0,5).arrayBuffer())!=='%PDF-')throw Error('Файл не является PDF.');const h=await digest(await f.arrayBuffer());if(t!==serial)return;s.textContent=h===r.pdf_sha256?'PDF совпадает с зарегистрированной контрольной суммой.':'PDF не совпадает с зарегистрированной контрольной суммой: изменён или выбран другой файл.';s.className='verify-status '+(h===r.pdf_sha256?'good':'warn');}catch(e){s.textContent=e.message||'Не удалось прочитать PDF.';}});
 $('revoke-report').addEventListener('click',async()=>{if(!current)return;const id=current.id,token=$('delete-token').value.trim();if(!/^[a-f0-9]{64}$/.test(token)){status('Введите ключ отзыва из сохранённого файла.','warn');return}if(!confirm('Отозвать отчёт? Метаданные и контрольная сумма будут удалены из активного реестра.'))return;try{await request('/reports/'+id,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});try{localStorage.removeItem('origentis-delete-'+id)}catch{};lookup(id)}catch(e){status(e.message,'warn')}});
 const id=new URLSearchParams(location.search).get('id');if(id)lookup(id);
}
window.OrigentisRegistry={addActions,verifyURL};window.addEventListener('DOMContentLoaded',mount);
})();