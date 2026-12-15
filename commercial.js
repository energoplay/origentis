/* Commercial UI and unsigned QR summaries. No remote writes or payment collection. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const el=(tag,cls,t)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(t!==undefined)e.textContent=t;return e};
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
function url(r){
 if(r.registry_url)return r.registry_url;
 const a=r.ai_style||{},id=String(r.id||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80),stamp=Date.parse(r.date);
 const data=[1,id,Number.isFinite(stamp)?stamp:null,num(r.pages),num(r.words),num(r.chars_with_spaces),num(r.chars_without_spaces),num(r.percent?.original),a.state==='indicators'?1:a.state==='insufficient'?2:0,a.incomplete?1:0,num(a.variation),num(a.repeated),num(a.templates),num(r.percent?.borrowed),num(r.observed_borrowed),num(a.sentences)];
 const u=new URL('./',location.href);u.hash='report='+btoa(JSON.stringify(data)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');return u.href;
}
function draw(ctx,r,x,y,size){
 const code=window.qrcode(0,'M');code.addData(url(r),'Byte');code.make();const n=code.getModuleCount(),cell=Math.floor(size/(n+8)),off=Math.floor((size-(n+8)*cell)/2)+4*cell;
 if(cell<1)throw Error('QR size');ctx.fillStyle='#fff';ctx.fillRect(x,y,size,size);ctx.fillStyle='#111333';
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(code.isDark(i,j))ctx.fillRect(x+off+j*cell,y+off+i*cell,cell,cell);
}
function shared(){
 const s=$('shared-report');if(!s)return;
 if(!location.hash.startsWith('#report=')){s.hidden=true;return}
 s.hidden=false;s.replaceChildren(el('h2','','Сводка отчёта Origentis'));
 try{
 const p=location.hash.slice(8);if(!/^[A-Za-z0-9_-]{1,2048}$/.test(p))throw Error();
 const d=JSON.parse(atob(p.replace(/-/g,'+').replace(/_/g,'/')));
 if(!Array.isArray(d)||![13,16].includes(d.length)||d[0]!==1||typeof d[1]!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(d[1])||d.slice(2).some(v=>v!==null&&(typeof v!=='number'||!Number.isFinite(v)||v<0))||d[7]>100||d[13]>100||d[14]>100||![0,1,2].includes(d[8])||![0,1].includes(d[9]))throw Error();
 s.append(el('p','muted','Отчёт № '+d[1]+' · '+(d[2]===null?'Дата не указана':new Date(d[2]).toLocaleString('ru-RU'))));
 const g=el('div','metrics');
 for(const [k,v] of [['Антиплагиат',d[13]!=null?d[13]+'%':d[14]!=null?d[14]+'% (найденные совпадения)':'Не рассчитано'],['Доля ИИ','Не установлена'],['Страниц',d[3]],['Слов',d[4]],['Символов с пробелами',d[5]],['Символов без пробелов',d[6]],['Найдено совпадений',d[7]===null?'Не рассчитано':(100-d[7]).toFixed(1).replace('.',',')+' %'],['Анализ признаков ИИ',d[8]===1?'Выполнен':d[8]===2?'Недостаточно текста':'Нет данных']]){
 const c=el('div','metric');c.append(el('small','',k),el('b','',v===null?'—':String(v)));g.append(c);}
 s.append(g);
 if(d[8]===1)s.append(el('p','muted','Вариативность: '+d[10]+' · повторные начала: '+d[11]+' · типовые выражения: '+d[12]+(d[15]>0?' · повторные начала: '+(100*d[11]/d[15]).toFixed(2)+'%':'')));
 s.append(el('p','notes','Сводка из QR-кода не подписана и может быть изменена. Подлинность не подтверждается. Исходный текст и имя файла не включены. Анализ ИИ не доказывает авторство.'+(d[9]?' Извлечена не вся работа.':'')));
 }catch{s.append(el('p','notes','Ссылка повреждена или формат сводки не поддерживается.'))}
 s.scrollIntoView({block:'start'});
}
window.OrigentisShare={url,draw};
window.addEventListener('DOMContentLoaded',shared);window.addEventListener('hashchange',shared);
})();
