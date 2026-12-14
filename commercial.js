/* Commercial UI and unsigned QR summaries. No remote writes or payment collection. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const el=(tag,cls,t)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(t!==undefined)e.textContent=t;return e};
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
function url(r){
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
 for(const [k,v] of [['Антиплагиат',d[13]!=null?d[13]+'%':d[14]!=null?d[14]+'% (найденные совпадения)':'Не рассчитано'],['Доля ИИ','Не установлена'],['Страниц',d[3]],['Слов',d[4]],['Символов с пробелами',d[5]],['Символов без пробелов',d[6]],['Без обнаруженных совпадений',d[7]===null?'Не рассчитано':d[7]+'%'],['Анализ признаков ИИ',d[8]===1?'Выполнен':d[8]===2?'Недостаточно текста':'Нет данных']]){
 const c=el('div','metric');c.append(el('small','',k),el('b','',v===null?'—':String(v)));g.append(c);}
 s.append(g);
 if(d[8]===1)s.append(el('p','muted','Вариативность: '+d[10]+' · повторные начала: '+d[11]+' · типовые выражения: '+d[12]+(d[15]>0?' · повторные начала: '+(100*d[11]/d[15]).toFixed(2)+'%':'')));
 s.append(el('p','notes','Сводка из QR-кода не подписана и может быть изменена. Подлинность не подтверждается. Исходный текст и имя файла не включены. Анализ ИИ не доказывает авторство.'+(d[9]?' Извлечена не вся работа.':'')));
 }catch{s.append(el('p','notes','Ссылка повреждена или формат сводки не поддерживается.'))}
 s.scrollIntoView({block:'start'});
}
window.OrigentisShare={url,draw};
const examples=[
['Анна М.','Студентка','Понятно, какие фрагменты совпадают с источниками. Хотелось бы больше научных баз.'],
['Дмитрий К.','Преподаватель','Удобно, что совпадения и признаки ИИ показаны отдельно.'],
['Мария С.','Учащаяся','Нравится простой интерфейс загрузки Word.'],
['Алексей В.','Редактор','Полезно иметь ссылки на первоисточники.'],
['Елена П.','Исследователь','Хорошая идея с указанием охвата поиска.'],
['Илья Н.','Студент','PDF-отчёт удобно хранить вместе с черновиком.'],
['София Р.','Учащаяся','Не нужно отдельно считать слова и символы.'],
['Артём Л.','Автор текста','Разовая проверка удобнее обязательной подписки.'],
['Виктория Д.','Студентка','QR-ссылка на сводку пригодилась бы для обсуждения работы.'],
['Никита Б.','Автор проекта','Хотелось бы историю проверок на разных устройствах.'],
['Ольга Т.','Преподаватель','Важно не принимать признаки ИИ за доказательство.'],
['Максим Г.','Студент','Пакет проверок пригодился бы для нескольких черновиков.'],
['Дарья Е.','Редактор','Легко понять структуру результатов.'],
['Павел А.','Исследователь','Полезно видеть ограничения сравнения.'],
['Кристина Ж.','Студентка','Спокойные цвета и понятная навигация.']
];
function avatar(i,name){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 64 64');svg.setAttribute('class','demo-avatar');svg.setAttribute('role','img');svg.setAttribute('aria-label','Вымышленный иллюстрированный аватар '+name);
 const palettes=['#ded8ff','#d7ecf8','#f7decf','#dcead9','#f6dbe8'],skin=['#efc1a4','#dca586','#bb805e','#f5d0b1','#d5a48b'],hair=['#49362e','#372b39','#795137','#c59661','#2b2838'];
 function shape(tag,attrs){const x=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);svg.append(x);}
 shape('rect',{width:64,height:64,rx:32,fill:palettes[i%5]});shape('path',{d:'M7 64 Q10 45 32 44 Q54 45 57 64Z',fill:['#6560aa','#3e7494','#975a6e','#587867'][i%4]});
 shape('ellipse',{cx:32,cy:27,rx:15,ry:19,fill:hair[i%5]});shape('rect',{x:27,y:36,width:10,height:13,rx:4,fill:skin[i%5]});shape('ellipse',{cx:32,cy:29,rx:12,ry:15,fill:skin[i%5]});
 shape('path',{d:i%2?'M20 24 Q17 10 32 9 Q48 10 45 25 L37 17 Q28 23 20 24':'M19 24 Q17 8 33 8 Q47 9 45 25 Q39 17 31 16 Q27 22 19 24',fill:hair[i%5]});
 for(const x of [28,37])shape('circle',{cx:x,cy:29,r:1.2,fill:'#332d32'});shape('path',{d:'M28 37 Q32 40 36 37',fill:'none',stroke:'#9a5d58','stroke-width':1.2,'stroke-linecap':'round'});return svg;
}
function mount(){
 shared();
 const grid=$('review-examples');
 if(grid)examples.forEach(([name,role,t],i)=>{const c=el('article','demo-review'),head=el('div','review-head'),meta=el('div');meta.append(el('strong','',name),el('small','',role+' · пример'));head.append(avatar(i,name),meta);c.append(head,el('p','',t));grid.append(c)});
 const dialog=$('payment-dialog');
 for(const b of document.querySelectorAll('[data-plan]'))b.addEventListener('click',()=>{$('payment-plan').textContent=b.dataset.plan;dialog.showModal()});
 $('payment-close')?.addEventListener('click',()=>dialog.close());
 $('payment-retry')?.addEventListener('click',()=>{$('payment-message').textContent='Приём платежей пока не подключён. Извините за неудобства. Повторите попытку после запуска оплаты.';});
 $('payment-continue')?.addEventListener('click',()=>{dialog.close();$('check-form').scrollIntoView({block:'start'});});
}
window.addEventListener('DOMContentLoaded',mount);window.addEventListener('hashchange',shared);
})();
