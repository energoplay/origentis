"use strict";
(() => {
 const nf=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
 const val=n=>typeof n==='number'&&Number.isFinite(n)?nf.format(n):'—';
 const pct=n=>typeof n==='number'&&Number.isFinite(n)?nf.format(n)+' %':'—';
 const date=d=>{const parsed=new Date(d);return isNaN(parsed.getTime())?'—':new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Minsk'}).format(parsed)+' (Минск)'};
 const labels={original:'Без найденных совпадений',borrowed:'Заимствования',quoted:'Цитирования',self:'Самоцитирования'};
 const colors={original:'#7864ef',borrowed:'#bcacfe',quoted:'#4fc2ae',self:'#f2ad5d'};
 const status=s=>({completed:'Проверка завершена',completed_with_limits:'Завершена с ограничениями',not_completed:'Проверка не завершена',limited:'Завершена с ограничениями'})[s]||'Статус не подтверждён';
 const semanticStatus=s=>({active:'выполнен по доступным текстам',limited:'выполнен по выборке',unavailable:'недоступен',not_configured:'не настроен',not_run:'не запускался',disabled:'отключён'})[s]||'статус не определён';
 const providerStatus=s=>({active:'Активен',available:'Доступен',limited:'Ограничен',unavailable:'Недоступен',disabled:'Отключён',not_configured:'Не настроен',not_enabled:'Не разрешён',not_applicable:'Не применялся',ok:'Активен',partial:'Ограничен',error:'Недоступен'})[s]||s||'Не указан';
 function pdfFromCanvas(c){
   const image=Uint8Array.from(atob(c.toDataURL('image/jpeg',.94).split(',')[1]),x=>x.charCodeAt(0));
   const enc=new TextEncoder(), chunks=[], offsets=[0];let size=0;
   const add=v=>{const b=typeof v==='string'?enc.encode(v):v;chunks.push(b);size+=b.length};
   const obj=(n,body)=>{offsets[n]=size;add(n+' 0 obj\n');add(body);add('\nendobj\n')};
   add('%PDF-1.4\n%\u00b5\u00b5\u00b5\u00b5\n');
   obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
   obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
   obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
   offsets[4]=size;add('4 0 obj\n<< /Type /XObject /Subtype /Image /Width '+c.width+' /Height '+c.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+image.length+' >>\nstream\n');
   add(image);add('\nendstream\nendobj\n');
   const draw='q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n';obj(5,'<< /Length '+enc.encode(draw).length+' >>\nstream\n'+draw+'endstream');
   const p=size;add('xref\n0 6\n0000000000 65535 f \n');
   for(let i=1;i<=5;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
   add('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+p+'\n%%EOF\n');
   return new Blob(chunks,{type:'application/pdf'});
 }
 function drawReport(r){
   const c=document.createElement('canvas');c.width=1240;c.height=1754;
   const g=c.getContext('2d');const ink='#111333',mute='#525879',accent='#654fea',line='#e2def5';
   const txt=(content,x,y,sz=23,color=ink,weight=400)=>{g.font=weight+' '+sz+'px "Segoe UI", Arial, sans-serif';g.fillStyle=color;g.fillText(String(content??''),x,y)};
   function fit(content,x,y,w,sz=23,color=ink,weight=400){g.font=weight+' '+sz+'px "Segoe UI", Arial, sans-serif';let s=Array.from(String(content??''));const ell=g.measureText(s.join('')).width>w;if(ell){while(s.length&&g.measureText(s.join('')+'…').width>w)s.pop();s.push('…')}txt(s.join(''),x,y,sz,color,weight)}
   function wrap(content,x,y,w,sz=21,max=4,color=mute){g.font='400 '+sz+'px "Segoe UI", Arial, sans-serif';const words=String(content??'').trim().split(/\s+/);let rows=[];let row='';for(const word of words){if(row&&g.measureText(row+' '+word).width>w){rows.push(row);row=word}else row+=(row?' ':'')+word;}if(row)rows.push(row);for(let i=0;i<Math.min(rows.length,max);i++)fit(rows[i]+(i===max-1&&rows.length>max?'…':''),x,y+i*(sz+7),w,sz,color);}
   function box(x,y,w,h,fill='#f8f6ff',border=line){g.fillStyle=fill;g.strokeStyle=border;g.lineWidth=2;g.beginPath();g.roundRect(x,y,w,h,14);g.fill();g.stroke();}
   function divider(x,y,w){g.fillStyle=line;g.fillRect(x,y,w,2)}
   function vr(x,y,h){g.fillStyle=line;g.fillRect(x,y,2,h)}
   function curve(sx,sy,ex,ey,c1x,c1y,c2x,c2y,color){g.beginPath();g.moveTo(sx,sy);g.bezierCurveTo(c1x,c1y,c2x,c2y,ex,ey);g.lineTo(ex,sy<200?0:1754);g.lineTo(sx,sy<200?0:1754);g.closePath();g.fillStyle=color;g.fill()}
   function logo(x,y){g.save();g.translate(x,y);g.scale(1.38,1.38);g.lineWidth=3.5;g.strokeStyle='#654cf6';g.lineCap='round';g.lineJoin='round';g.stroke(new Path2D('M17 7h24a2 2 0 0 1 1.9 2.6l-7 21a2 2 0 0 1-1.9 1.4H10m2-14h22a2 2 0 0 1 1.9 2.7l-6 18a2 2 0 0 1-1.9 1.3H5a2 2 0 0 1-1.9-2.7l5.4-16.5A3 3 0 0 1 11.4 18m4-8L13 17m3 8h13m-16 7h11'));g.restore()}
   const full=c.width;g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
   curve(651,0,1240,177,882,62,972,285,'#f3edfe');curve(772,0,1240,126,934,0,979,202,'#e9dfff');curve(887,0,1240,69,1016,76,1080,6,'#ddceff');
   curve(0,1647,full,1634,420,1880,652,1550,'#f3edfe');curve(0,1700,full,1675,420,1586,810,1822,'#e8ddff');
   logo(63,47);txt('Origentis',140,84,38,ink,800);fit('Антиплагиат и анализ ИИ',141,114,295,17,mute);
   vr(445,50,73);txt('ОТЧЁТ О ПРОВЕРКЕ',475,80,23,ink,750);txt('ЗАИМСТВОВАНИЯ И ИИ',475,111,21,ink,750);
   box(910,51,255,36,'#eee8ff','#e9e3fc');fit('№ '+(r.id||'—'),923,76,230,18,accent,720);fit(date(r.date),931,112,250,17,mute);
   divider(65,148,1110);
   box(67,175,82,82,'#f3eeff','#f0e9ff');txt('▤',89,223,31,accent,700);txt('ФАЙЛ',84,246,14,accent,700);
   fit(r.name||'Документ',172,206,993,32,ink,750);fit('Статус: '+status(r.status)+'   ·   Версия алгоритма: '+(r.version||'—'),174,239,970,20,mute);
   txt('Результат проверки',67,306,30,ink,750);
   if(!r.percent&&Number.isFinite(r.observed_borrowed))fit('Найденные совпадения без цитат: '+pct(r.observed_borrowed)+' (только обработанный текст)',67,335,1108,18,mute);
   const cx=218,cy=459,radius=116;
   g.lineWidth=20;g.strokeStyle='#eeeafa';g.beginPath();g.arc(cx,cy,radius,0,Math.PI*2);g.stroke();
   if(r.percent){
    let angle=-Math.PI/2;
    for(const k of Object.keys(labels)){const amount=Math.max(0,Math.min(100,Number(r.percent[k])||0))*Math.PI/50;if(amount>0){g.strokeStyle=colors[k];g.beginPath();g.arc(cx,cy,radius,angle+.009,angle+Math.max(.009,amount-.009));g.stroke();}angle+=amount}
   }
   g.textAlign='center';txt(r.percent?pct(r.percent.original):'—',cx,cy+4,43,ink,770);txt('Без совпадений',cx,cy+37,19,mute,620);g.textAlign='left';
   Object.keys(labels).forEach((k,i)=>{const y=377+i*51;box(391,y-17,20,20,colors[k],colors[k]);fit(labels[k],427,y,280,18,ink,630);if(k==='self'&&!r.counts?.self){fit('Авторство не проверялось',709,y,173,16,mute);}else{fit(pct(r.percent?.[k]),709,y,105,22,ink,750);fit(val(r.counts?.[k]),819,y,75,18,mute);}if(i<3)divider(390,y+13,482)});
   box(899,355,276,197,'#f4f0fe','#eee8fb');fit(r.percent?'Как читать результат':'Процент скрыт',915,396,239,20,accent,740);
   wrap(r.score?.message||(r.percent?'Доля текста без найденных совпадений только в проверенных источниках.':'Процент не вычислен: не хватило данных для сравнения.'),915,430,238,17,5);
   txt('Информация о документе',67,627,30,ink,750);box(67,649,1108,105);
   const metrics=[['Страниц',r.pages],['Слов',r.words],['Символов с пробелами',r.chars_with_spaces],['Символов без пробелов',r.chars_without_spaces]];
   metrics.forEach(([k,v],i)=>{if(i)vr(67+i*277,668,62);fit(k,87+i*277,687,242,19,mute);fit(val(v),87+i*277,725,238,28,ink,750)});
   txt('Охват проверки',67,801,30,ink,750);
   box(67,822,1108,128);
   const coverage=r.coverage||{};
   const distinct=new Set((r.matches||[]).map(m=>m.source_url||m.source_title||m.source_id).filter(Boolean));
   const columns=[['Поиск по фрагментам',val(coverage.windows_searched)+' / '+val(coverage.windows_total)],['Источники с совпадениями',val(distinct.size)],['Символов в расчёте',val(r.eligible)],['Подозрения',val((r.suspicions||[]).length)]];
   columns.forEach(([k,v],i)=>{if(i)vr(67+i*277,839,56);fit(k,87+i*277,852,248,18,mute);fit(v,87+i*277,886,238,23,ink,750)});
   divider(83,906,1075);
   if(coverage.sample_limit)fit('Фразам соответствуют полные тексты: '+val(coverage.windows_relevant)+' из '+val(coverage.windows_total)+' · разных подходящих веб-текстов: '+val(coverage.web_distinct_relevant),87,934,1060,17,mute);
   else fit((coverage.providers||[]).map(p=>String(p.name||p.label||p.id||p.provider||'Источник')+': '+providerStatus(p.state??p.status)).join('  ·  ')||'Активные источники не указаны',87,934,1060,17,mute);
   const ms=r.matches||[];
   txt('Обнаруженные совпадения',67,998,30,ink,750);
   box(67,1020,1108,285,'#fbf9ff','#e6e0f6');
   txt('№',87,1060,18,mute,700);txt('Источник / подтверждённый фрагмент',146,1060,19,mute,700);txt('Страница',907,1060,18,mute,700);txt('Тип',1023,1060,18,mute,700);
   divider(83,1074,1074);
   if(!ms.length)fit('Подтверждённых совпадений нет в обработанных материалах.',86,1114,1052,22,mute);
   ms.slice(0,4).forEach((m,i)=>{
     const y=1106+51*i;txt(i+1,87,y,20,mute);fit(m.source_title||m.source_url||'Локальный источник',146,y,728,20,ink,700);
     fit(m.source_url||m.source_text||m.text,146,y+23,726,16,mute);fit(val(m.page),907,y,75,20,ink,700);
     fit(({borrowed:'Совпадение',quoted:'Цитирование',self:'Самоцит.',exact:'Точное',fuzzy:'Нечёткое'})[m.kind]||'Совпадение',1023,y,130,16,accent,700);
     if(i<3)divider(84,y+32,1072);
   });
   if(ms.length>4)txt('Показаны 4 совпадения из '+val(ms.length)+'. Полный список в интерфейсе проверки.',68,1338,17,mute);
   txt('Признаки использования ИИ · экспериментальный анализ',67,1378,23,ink,740);
 const ai=r.ai_style;
 fit(ai?.state==='indicators'?'Предложений: '+val(ai.sentences)+' · вариативность: '+val(ai.variation)+' · повторные начала: '+val(ai.repeated)+' · типовые выражения: '+val(ai.templates):ai?.state==='insufficient'?'Недостаточно текста для анализа признаков ИИ.':'Анализ признаков ИИ не выполнен.',67,1406,1108,18,mute);
 fit((ai?.state==='indicators'&&ai.sentences>0?'Повторные начала: '+pct(100*ai.repeated/ai.sentences)+' · ':'')+'Доля ИИ не установлена.'+(ai?.incomplete?' Извлечена не вся работа.':''),67,1431,1108,17,mute);
 txt('Ограничения и примечания',67,1464,23,ink,740);
   const notes=[...(r.warnings||[]),...(coverage.warnings||[])].filter(x=>typeof x==='string'&&x.trim());
   if(coverage.semantic_state)notes.unshift('Смысловой и переводной анализ: '+semanticStatus(coverage.semantic_state)+'.');
   const warnings=Array.from(new Set(notes));box(67,1480,1108,90,'#f8f5fe','#e8e1f8');
   wrap((warnings.length?warnings.slice(0,3).join(' · ')+' ':'')+'Отсутствие найденных совпадений не доказывает авторство или оригинальность во всём интернете.',87,1510,1071,17,3);
   divider(67,1587,900);logo(70,1610);txt('Отчёт сформирован системой Origentis',151,1639,23,ink,720);
   fit('Результат зависит от источников и извлечённого текста.',151,1668,815,18,mute);
 try{window.OrigentisShare.draw(g,r,995,1575,176);fit('QR: сводка, не подтверждение подлинности',151,1697,815,17,mute);}catch{fit('QR-код недоступен.',151,1697,815,17,mute);}
 txt('1 / 1',915,1730,16,mute,700);
   return c;
 }
 function drawBrief(r){
 const c=document.createElement('canvas');c.width=1240;c.height=1754;const g=c.getContext('2d'),navy='#142d50',muted='#4e6178',blue='#244d83';
 function t(s,x,y,size=25,color=navy,weight=400){g.font=weight+' '+size+'px Arial, sans-serif';g.fillStyle=color;g.fillText(String(s??''),x,y);}
 function fit(s,x,y,w,size=25,color=navy,weight=400){g.font=weight+' '+size+'px Arial, sans-serif';const chars=Array.from(String(s??''));if(g.measureText(chars.join('')).width>w){while(chars.length&&g.measureText(chars.join('')+'…').width>w)chars.pop();chars.push('…');}t(chars.join(''),x,y,size,color,weight);}
 function wrap(s,x,y,w,size=24,max=4,color=muted){g.font='400 '+size+'px Arial, sans-serif';let line='',lines=[];for(const word of String(s??'').split(/\s+/)){if(line&&g.measureText(line+' '+word).width>w){lines.push(line);line=word}else line+=(line?' ':'')+word;}if(line)lines.push(line);lines.slice(0,max).forEach((l,i)=>fit(l+(i===max-1&&lines.length>max?'…':''),x,y+i*(size+9),w,size,color));}
 function rect(x,y,w,h,fill='#f2f5f9'){g.fillStyle=fill;g.fillRect(x,y,w,h)}
 const reg=!!r.registry_url,a=r.ai_style||{},cvr=r.coverage||{};
 rect(0,0,c.width,c.height,'#fff');rect(0,0,1240,14,navy);
 g.save();g.translate(73,51);g.scale(1.2,1.2);g.strokeStyle=navy;g.lineWidth=3.5;g.stroke(new Path2D('M17 7h24l-7 21H10m2-14h22l-6 18H5l5-16m5-6l-2 7m3 8h13m-16 7h11'));g.restore();
 t('Origentis',140,92,42,navy,750);t('АНАЛИЗ ТЕКСТА',142,122,18,muted,700);
 fit(reg?'РЕЕСТР · СВЕРКА SHA-256':'ЛОКАЛЬНЫЙ ОТЧЁТ · НЕ ЗАРЕГИСТРИРОВАН',650,87,520,20,blue,700);
 rect(72,152,1096,2,'#dbe2eb');t('Отчёт о проверке документа',72,224,43,navy,750);
 fit('№ '+(r.id||'—'),72,271,1096,24,muted);t(date(r.date),72,308,22,muted);wrap(r.name||'Документ',72,362,1096,32,2,navy);
 t('ПОКАЗАТЕЛИ',72,468,20,blue,700);
 const items=[['Без найденных совпадений',r.percent?pct(r.percent.original):'Не рассчитано'],['Заимствования',r.percent?pct(r.percent.borrowed):Number.isFinite(r.observed_borrowed)?pct(r.observed_borrowed)+'*':'Не рассчитано'],['Стилевое однообразие / 100',Number.isFinite(a.index)?val(a.index):'Не рассчитано']];
 items.forEach(([label,value],i)=>{const x=72+i*370;rect(x,490,356,158);fit(label,x+15,529,326,20,muted,700);fit(value,x+15,607,326,43,navy,750)});
 wrap('* При отсутствии общего процента показана доля подтверждённых совпадений без цитат только в обработанном тексте. Индекс однообразия — не вероятность ИИ и не доля машинного текста.',72,691,1096,21,3);
 t('Сведения о документе',72,824,30,navy,700);
 const stats=[['Страниц',r.pages],['Слов',r.words],['Символов с пробелами',r.chars_with_spaces],['Без пробелов',r.chars_without_spaces]];
 stats.forEach(([label,value],i)=>{const x=72+(i%2)*555,y=855+Math.floor(i/2)*83;rect(x,y,541,72);fit(label,x+12,y+27,515,20,muted);fit(val(value),x+12,y+58,515,28,navy,750)});
 t('Охват и ограничения',72,1063,30,navy,700);wrap('Полных текстов: '+val(r.source_count??cvr.full_texts)+' · Фрагменты внешнего поиска: '+val(cvr.windows_searched)+' / '+val(cvr.windows_total)+' · Подтверждённых совпадений: '+val((r.matches||[]).length),72,1107,1096,23,2);
 wrap((r.score?.message||'Сравнение ограничено доступными источниками.')+(r.incomplete_document?' Документ прочитан не полностью.':''),72,1180,1096,23,3);
 wrap('Анализ ИИ: '+(a.state==='indicators'?'лингвистические измерения, не доказательство авторства':a.state==='insufficient'?'недостаточно текста':'нет данных')+'. Версия: '+(r.version||'—'),72,1295,1096,23,2);
 rect(72,1384,1096,2,'#dbe2eb');t('Проверка отчёта',72,1432,30,navy,750);
 wrap(reg?'QR открывает запись реестра. Для сверки оригинала загрузите PDF на странице проверки. Метаданные переданы клиентом; сервер не удостоверяет выводы анализа.':'Отчёт не зарегистрирован. QR открывает неподписанную сводку, не подтверждение подлинности.',72,1480,820,22,3);
 if(reg){g.font='400 18px Arial, sans-serif';let line='';const lines=[];for(const ch of r.registry_url){if(line&&g.measureText(line+ch).width>820){lines.push(line);line=ch}else line+=ch;}if(line)lines.push(line);lines.slice(0,2).forEach((l,i)=>t(l,72,1585+i*25,18,blue));}
 try{window.OrigentisShare.draw(g,r,945,1412,218);}catch{t('QR недоступен',950,1635,18,muted);}
 t('Origentis · информационный отчёт, не экспертное заключение',72,1705,19,muted);t('1 / 1',1105,1705,19,muted);return c;
 }
 function downloadExtended(r){
 const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const link=m=>{try{const u=new URL(m.source_url);return ['http:','https:'].includes(u.protocol)?'<a href="'+esc(u.href)+'" rel="noopener noreferrer">'+esc(u.href)+'</a>':esc(m.source_title||'Локальный источник')}catch{return esc(m.source_title||'Локальный источник')}};
 const rows=(list,title)=>'<h2>'+esc(title)+' ('+list.length+')</h2>'+list.map((m,i)=>'<article><h3>'+esc(i+1)+'. '+esc(m.source_title||'Источник')+'</h3><p>'+link(m)+' · Страница: '+esc(val(m.page))+' · Сходство: '+esc(pct(Number.isFinite(m.similarity)?100*m.similarity:null))+'</p><div><blockquote><b>Документ</b><br>'+esc(m.text||m.document_text)+'</blockquote><blockquote><b>Источник</b><br>'+esc(m.source_text||m.snippet)+'</blockquote></div></article>').join('');
 const html='<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src \x27none\x27; style-src \x27unsafe-inline\x27"><title>Расширенный отчёт Origentis</title><style>body{font:16px Arial;color:#142d50;max-width:1000px;margin:36px auto;padding:16px}article{border-top:1px solid #ccd5e2;break-inside:avoid}article div{display:grid;grid-template-columns:1fr 1fr;gap:12px}blockquote{margin:0 0 16px;padding:12px;background:#f2f5f9;white-space:pre-wrap;overflow-wrap:anywhere}a{overflow-wrap:anywhere}@media(max-width:600px){article div{grid-template-columns:1fr}}</style><h1>Origentis — расширенный отчёт</h1><p>'+esc(r.name)+' · '+esc(r.id)+' · '+esc(date(r.date))+'</p><p>Смысловые кандидаты не являются подтверждёнными совпадениями. Этот файл не зарегистрирован в реестре; содержит фрагменты исходного текста. Для PDF используйте печать браузера.</p>'+rows(r.matches||[],'Подтверждённые совпадения')+rows(r.suspicions||[],'Кандидаты, требующие оценки')+'</html>';
 const u=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'})),a=document.createElement('a');a.href=u;a.download='Origentis-расширенный-'+String(r.id||'report').replace(/[^a-zA-Z0-9_-]/g,'')+'.html';a.click();setTimeout(()=>URL.revokeObjectURL(u),4000);
 }
 window.OrigentisReport={pdfFromCanvas,drawReport,drawBrief,downloadExtended,val,pct,date,labels,colors,status,providerStatus,semanticStatus};
})();
