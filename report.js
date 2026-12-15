/* Vector PDF: local pinned pdf-lib/fontkit, OFL Noto Sans, one source of result values. */
(function(){
'use strict';
const D=window.OrigentisData, {val,pct,date,labels,colors,status,providerStatus,semanticStatus}=D;
const W=595.28,H=841.89,M=40,R=W-M,ink='#172b40',navy='#18334f',muted='#52647a',line='#dce4ed',soft='#f4f6f9';
let loading=null;const cache=new WeakMap();
const script=path=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=new URL(path,location.href);s.onload=resolve;s.onerror=()=>{s.remove();reject(Error('Не удалось загрузить локальный модуль PDF.'));};document.head.append(s)});
async function assets(){
 if(!loading)loading=(async()=>{if(!window.PDFLib)await script('./vendor/pdf/pdf-lib.min.js');if(!window.fontkit)await script('./vendor/pdf/fontkit.umd.min.js');
 const fetchFont=async n=>{const x=await fetch('./vendor/pdf/'+n,{credentials:'same-origin',signal:AbortSignal.timeout(20000)});if(!x.ok)throw Error('Шрифт PDF недоступен.');return x.arrayBuffer()};
 const fonts=await Promise.all(['NotoSans-Regular.ttf','NotoSans-Bold.ttf'].map(fetchFont));return fonts;})().catch(e=>{loading=null;throw e;});
 return loading;
}
function filename(r,kind='brief'){
 const prefix='Origentis_'+(kind==='extended'?'Подробный_отчёт_':'Отчёт_'),suffix='_'+(Number.isFinite(Date.parse(r.date))?new Date(r.date).toISOString().slice(0,10):'без-даты')+'.pdf',enc=new TextEncoder();
 const raw=String(r.name||'Документ').replace(/\.[^.]{1,6}$/,'').replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').trim();let name='';
 for(const ch of Array.from(raw)){if(enc.encode(prefix+name+ch+suffix).length>220)break;name+=ch;}
 return prefix+(name||'Документ')+suffix;
}
function save(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);}
async function build(r,kind){
 const fonts=await assets(),P=window.PDFLib,{PDFDocument,rgb,PDFName,PDFString}=P,doc=await PDFDocument.create();doc.registerFontkit(window.fontkit);
 const normal=await doc.embedFont(fonts[0],{subset:true}),bold=await doc.embedFont(fonts[1],{subset:true});
 const chars=new Set(normal.getCharacterSet()),supported=s=>Array.from(String(s??'').normalize('NFC').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,' ').replace(/[\u200b\u200c\u200d\u2060\ufeff]/g,'')).map(c=>c==='\n'||chars.has(c.codePointAt(0))?c:'□').join('');
 const col=s=>rgb(...s.replace('#','').match(/../g).map(x=>parseInt(x,16)/255));
 let page,y;
 const measure=(s,size,b=false)=>(b?bold:normal).widthOfTextAtSize(supported(s),size);
 const t=(s,x,top,size=10,color=ink,b=false)=>{const clean=supported(s).replace(/\n/g,' ');page.drawText(clean,{x,y:H-top-size*.82,size,font:b?bold:normal,color:col(color)});};
 const rect=(x,top,w,h,fill=soft)=>{if(w>0&&h>0)page.drawRectangle({x,y:H-top-h,width:w,height:h,color:col(fill)});};
 const rule=(top,x=M,end=R)=>page.drawLine({start:{x,y:H-top},end:{x:end,y:H-top},color:col(line),thickness:.65});
 function lines(s,width,size,b=false){
  const out=[];for(const paragraph of supported(s).split('\n')){let row='';for(const word of paragraph.split(/\s+/).filter(Boolean)){const candidate=row?row+' '+word:word;if(measure(candidate,size,b)<=width){row=candidate;continue;}if(row){out.push(row);row='';}for(const ch of Array.from(word)){if(row&&measure(row+ch,size,b)>width){out.push(row);row='';}row+=ch;}}out.push(row);}return out;
 }
 function block(s,x,top,width,size=10,max=99,color=muted,b=false,lead=size*1.35){const rows=lines(s,width,size,b),shown=rows.slice(0,max);if(rows.length>max){let a=shown[max-1];while(a&&measure(a+'…',size,b)>width)a=a.slice(0,-1);shown[max-1]=a+'…';}shown.forEach((v,i)=>t(v,x,top+i*lead,size,color,b));return top+shown.length*lead;}
 function link(url,x,top,w,h){if(!D.link(url))return;const annot=doc.context.obj({Type:'Annot',Subtype:'Link',Rect:[x,H-top-h,x+w,H-top],Border:[0,0,0],A:{S:'URI',URI:PDFString.of(url)}});page.node.addAnnot(doc.context.register(annot));}
 const logo=(x,top)=>{rect(x,top,29,29,navy);const stroke=(a,b,c,d)=>page.drawLine({start:{x:x+a,y:H-top-b},end:{x:x+c,y:H-top-d},color:col('#ffffff'),thickness:1.55});[[10,7,23,7],[23,7,19,18],[19,18,8,18],[7,12,17,12],[17,12,14,23],[14,23,4,23],[4,23,7,12]].forEach(z=>stroke(...z));t('Origentis',x+39,top+1,19,navy,true);t('АНАЛИЗ ТЕКСТА',x+40,top+22,7.3,muted,true);};
 function qr(url,x,top,size){const code=window.qrcode(0,'M');code.addData(url,'Byte');code.make();const n=code.getModuleCount(),cell=size/(n+8);rect(x,top,size,size,'#ffffff');for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(code.isDark(i,j))rect(x+(j+4)*cell,top+(i+4)*cell,cell+.015,cell+.015,navy);}
 const group=D.sources(r),coverage=r.coverage||{},a=r.ai_style||{};
 const detector=a.detector;
 const scopeFacts=[
  Number.isFinite(coverage.local_indexed)?'В индексах '+val(coverage.local_indexed):'',
  r.match_failed?'':'Совпадений '+val(r.matches?.length),
  coverage.windows_searched>0&&coverage.document_chars>0&&Number.isFinite(coverage.searched_chars)
   ? 'Охват запросов '+pct(100*coverage.searched_chars/coverage.document_chars):''
 ].filter(Boolean).join(' · ');
 const styleNote=a.method==='style-index-lexical'?'Индекс по лексике и повторам. Разметки предложений недостаточно.':'Индекс однообразия стиля не показывает долю машинного текста и не доказывает авторство.';
 function cover(){
  page=doc.addPage([W,H]);rect(0,0,W,4,navy);
  const right=(v,top,size=10,color=ink,b=false)=>t(v,R-measure(v,size,b),top,size,color,b);
  const heading=(n,v,top)=>{t(n,M,top,9,muted,true);t(v,M+26,top,10,navy,true);};
  const vline=(x,top,bottom)=>page.drawLine({start:{x,y:H-top},end:{x,y:H-bottom},color:col(line),thickness:.65});
  logo(M,24);right(r.demonstration?'ДЕМОНСТРАЦИОННЫЙ ПРИМЕР':r.registry_url?'ЗАПИСЬ В РЕЕСТРЕ':'ЛОКАЛЬНЫЙ ОТЧЁТ',29,8.2,muted,true);
  rule(65);t(kind==='extended'?'Расширенный отчёт о проверке':'Отчёт о проверке документа',M,79,22,navy,true);
  t('№ '+(r.id||'—'),M,112,8.8,muted);right(date(r.date),112,8.8,muted);
  t(status(r.status),M,132,9.5,navy,true);
  // Measured wrapping; preserve the filename whenever it fits, otherwise show explicit ellipsis.
  let nameSize=12,name=String(r.name||'Документ').replace(/\s+/g,' '),nameRows=lines(name,R-M-22,nameSize,true);
  while(nameRows.length>3&&nameSize>9){nameSize-=.5;nameRows=lines(name,R-M-22,nameSize,true);}
  const rowCount=Math.min(3,nameRows.length),tableTop=181+rowCount*14,tableBottom=tableTop+45;
  rect(M,153,R-M,tableBottom-153,soft);
  t('ДОКУМЕНТ',M+11,164,8.5,muted,true);
  block(name,M+11,178,R-M-22,nameSize,3,ink,true,14);
  rule(tableTop,M+11,R-11);
  const fields=[['Формат',D.format(r)],['Страниц',Number.isFinite(r.pages)?val(r.pages):'Не определено'],['Слов',val(r.words)],['Символов с пробелами',val(r.chars_with_spaces)],['Без пробелов',val(r.chars_without_spaces)]];
  const widths=[66,106,82,141,R-M-22-395];let fx=M+11;
  fields.forEach(([k,v],i)=>{if(i)vline(fx-6,tableTop+8,tableBottom-7);t(k,fx,tableTop+9,8.1,muted);block(v,fx,tableTop+24,widths[i]-9,11.1,1,ink,true);fx+=widths[i];});
  const top=tableBottom+14;
  heading('01','Результаты сопоставления',top);
  const matched=D.matchedShare(r);
  const main=r.percent?D.share(matched):'Нет оценки';
  t(main,M,top+24,r.percent?41:26,matched>0?colors.borrowed:muted,true);
  t(r.percent?'Найдено совпадений':'Результат сопоставления',M,top+71,10,ink,true);
  const items=[['Заимствования',r.percent?.borrowed,colors.borrowed],['Распознанные цитаты',r.percent?.quoted,colors.quoted]];
  items.forEach(([k,v,c],i)=>{const yy=top+26+i*32;rect(310,yy+3,4,16,c);t(k,322,yy+5,9.2,ink);right(D.share(v),yy,r.percent?17:10,c,true);});
  const barY=top+88;
  if(matched>0){
   let x=M;for(const k of Object.keys(labels)){const w=(R-M)*Math.max(0,Number(r.percent[k])||0)/100;rect(x,barY,w,9,colors[k]);x+=w;}
   // Separators keep adjacent categories discernible in grayscale.
   let split=0;for(const k of Object.keys(labels).slice(0,-1)){split+=Number(r.percent[k])||0;if(split>0&&split<100)rect(M+(R-M)*split/100-.45,barY,.9,9,'#ffffff');}
  }else{
   rect(M,barY,R-M,9,'#e7ebef');
   for(let x=M+5;x<R-4;x+=8)page.drawLine({start:{x,y:H-barY-8},end:{x:x+5,y:H-barY-1},color:col('#c7d0da'),thickness:.5});
  }
  let scope=D.scope(r);
  if(!r.percent&&Number.isFinite(r.observed_borrowed))scope='Общий процент недоступен. Совпадения без цитат: '+pct(r.observed_borrowed)+' обработанного текста. '+scope.replace(/^Процент скрыт:\s*/, '').replace(/^./u,c=>c.toUpperCase());
  const scopeEnd=block(scope,M,barY+17,R-M,9.1,3,muted,false,12.6);
  const aiTop=scopeEnd+7;rule(aiTop);heading('02','Анализ признаков ИИ',aiTop+12);
  if(detector?.confidence)block('Уверенность · '+detector.confidence,245,aiTop+12,R-245,8.8,1,muted);
  const aiText=D.aiValue(r),aiSize=Number.isFinite(a.index)?25:11;
  block(aiText,M,aiTop+32,188,aiSize,1,Number.isFinite(a.index)?colors.ai:muted,true);
  block(styleNote,245,aiTop+29,R-245,9.2,2,ink,false,12);
  const aiCoverage=Number.isFinite(detector?.covered)&&Number.isFinite(detector.words)
   ? ' · '+val(detector.covered)+' из '+val(detector.words)+' слов модели' : '';
  block((detector?.level||detector?.status||'Детектор не запускался')+aiCoverage,245,aiTop+55,R-245,8.8,2,navy,true,11);
  if(Number.isFinite(a.index)){rect(M,aiTop+64,176,5,'#e9e3f0');rect(M,aiTop+64,176*Math.max(0,Math.min(100,a.index))/100,5,colors.ai);}
  const srcTop=aiTop+82;rule(srcTop);heading('03','Источники и охват',srcTop+12);
  if(scopeFacts)block(scopeFacts,205,srcTop+12,R-205,8.8,1,muted);
  const stats=[['Полных текстов',Number.isFinite(r.source_count)?val(r.source_count):'Не проверены'],['С совпадениями',val(group.length)],['Фрагменты поиска',Number.isFinite(coverage.windows_total)?val(coverage.windows_searched)+' / '+val(coverage.windows_total):'Не выполнялся']];
  const sw=(R-M)/3;
  stats.forEach(([k,v],i)=>{const x=M+i*sw+(i?10:0);if(i)vline(x-10,srcTop+34,srcTop+66);t(k,x,srcTop+32,8.8,muted);t(v,x,srcTop+46,15,navy,true);});
  const info=['Самоцитирование не установлено.','Смысловые кандидаты не входят в проценты.',r.incomplete_document?'Документ прочитан не полностью.':'',!Number.isFinite(r.pages)?'Точное число страниц не определено.':''].filter(Boolean).join(' ');
  // The verification area is anchored to the bottom; use remaining space for actual sources.
  const limitTop=650;
  const sourceY=srcTop+72;
  const available=limitTop-sourceY-16;
  const capacity=Math.max(0,Math.min(4,Math.floor(available/24)));
  const visible=group.slice(0,capacity),rowHeight=Math.min(54,available/Math.max(1,visible.length));
  if(group.length){
   visible.forEach((v,i)=>{const yy=sourceY+i*rowHeight;rule(yy-3);t(String(i+1).padStart(2,'0'),M,yy+2,8.5,muted);const end=block(v.title,M+21,yy+1,R-M-96,9.6,rowHeight>=36?2:1,ink,false,12.1);if(rowHeight>=43)block(v.url?v.domain:v.provider,M+21,end+3,R-M-96,8.5,1,muted);right(val(v.count)+' фрагм.',yy+1,9,muted);if(v.url)link(v.url,M+21,yy,R-M-96,Math.min(rowHeight-5,end-yy+3));});
   if(group.length>visible.length)block('Ещё '+val(group.length-visible.length)+' ист. — в расширенном отчёте.',M,sourceY+visible.length*rowHeight+1,R-M,8.8,1,muted);
  }else block('Подтверждённых источников в доступных результатах нет.',M,sourceY,R-M,9.1,1,muted);
  rule(limitTop);t('Примечания',M,limitTop+11,9,navy,true);block(info,M+96,limitTop+11,R-M-96,8.8,3,muted,false,11.5);
  rule(705-4);t(r.registry_url?'Сверка зарегистрированного файла':'Сведения об отчёте',M,713,10,navy,true);
  block(r.registry_url?'QR открывает запись реестра. SHA-256 подтверждает совпадение файла, но не достоверность выводов.':'QR открывает неподписанную сводку. Подлинность не подтверждается.',M,732,365,9.1,3,muted,false,12.5);
  const address=r.registry_url||(r.demonstration?'https://energoplay.github.io/origentis/':new URL('./',location.href).href.split('#')[0]);
  block(address,M,773,365,8,2,navy);link(address,M,771,365,20);
  try{const u=window.OrigentisShare.url(r);qr(r.demonstration&&!r.registry_url?address+new URL(u).hash:u,R-85,705,85);}catch{t('QR недоступен',R-87,741,8,muted);}
  t('Алгоритм: '+(r.version||'—'),M,798,8.5,muted);
 }
 function newDetail(title){page=doc.addPage([W,H]);rect(0,0,W,5,navy);logo(M,24);t(r.demonstration?'ДЕМОНСТРАЦИОННЫЙ ПРИМЕР':'ПОДРОБНЫЙ ЛОКАЛЬНЫЙ ОТЧЁТ',300,31,8,muted,true);rule(68);t(title,M,84,15,navy,true);y=113;}
 function flow(s,{size=10,color=ink,b=false,gap=5,section='Подробные результаты',url=null}={}){for(const l of lines(s,R-M,size,b)){if(y+size*1.4>786)newDetail(section+' / продолжение');t(l,M,y,size,color,b);if(url)link(url,M,y,Math.min(R-M,measure(l,size,b)),size*1.35);y+=size*1.42;}y+=gap;}
 function space(n,title){if(y+n>786)newDetail(title+' / продолжение');}
 function section(title){if(y+110>786){newDetail(title);return;}y+=12;rule(y);y+=15;flow(title,{size:15,b:true,color:navy,gap:12,section:title});}
 cover();
 if(kind==='extended'){
  newDetail('Статистика и интерпретация');
  flow('Документ: '+r.name,{b:true});flow('Отчёт № '+r.id+' · '+date(r.date));D.stat(r).forEach(([k,v])=>flow(k+': '+v));flow('Сопоставление',{size:13,b:true,gap:8});
  for(const [k,l] of Object.entries(labels))if(k!=='original'||r.percent?.original!==100)flow(l+': '+(k==='self'&&!r.counts?.self?'Не установлено':D.share(r.percent?.[k])));if(!r.percent&&Number.isFinite(r.observed_borrowed))flow('Подтверждённые совпадения без цитат в обработанном тексте: '+pct(r.observed_borrowed));
  flow(D.scope(r),{color:muted});flow('Индекс однообразия стиля · '+D.aiValue(r),{b:true,size:12});
  flow(styleNote,{color:muted});
  for(const [k,v] of D.aiMetrics(a).filter(([,v])=>Number.isFinite(v)))flow(k+': '+val(v));
  space(80,'Анализ признаков ИИ');
  flow('Анализ признаков ИИ',{b:true,size:12});
  flow(detector?.status||'Детектор не запускался',{b:true});
  if(detector?.level)flow(detector.level);
  if(detector?.confidence)flow('Уверенность · '+detector.confidence);
  if(Number.isFinite(detector?.flaggedWords)&&detector.covered>0){
   flow('В отмеченных фрагментах '+val(detector.flaggedWords)+' из '+val(detector.covered)+' проверенных слов. Пересечения учтены один раз. Это не доля машинного текста.',{color:muted});
  }
  if(detector?.detail)flow(detector.detail,{color:muted});
  if(detector)flow('Оценка не устанавливает авторство. Для белорусского языка и академических работ качество не подтверждено.',{color:muted});
  if(detector?.regions?.length){
   flow('Фрагменты для ручной проверки. Позиции в извлечённом тексте указаны в единицах UTF-16 с нуля, правая граница не включена.',{color:muted});
   for(const {start,end} of detector.regions){
    const sample=String(r.document_text||'').slice(start,Math.min(end,start+200)).replace(/[\uD800-\uDBFF]$/,'').replace(/\s+/gu,' ').trim();
    flow(val(start)+'–'+val(end)+' · '+sample+(end-start>200?'…':''),{section:'Анализ признаков ИИ'});
   }
  }
  space(70,'Охват и ограничения');
  flow('Охват и ограничения',{b:true,size:12});
  if(scopeFacts)flow(scopeFacts);
  if(coverage.windows_searched>0)flow('Охват запросов учитывает текст фрагментов, по которым получен ответ, включая пустой. Внешний поиск выборочный.',{color:muted});
  for(const p of coverage.providers||[])flow((p.name||'Источник')+': '+providerStatus(p.state??p.status)+(Number.isFinite(p.sources)?' · текстов '+val(p.sources):''),{section:'Охват и ограничения'});
  for(const w of D.warnings(r))flow('• '+w,{size:9,color:muted,section:'Охват и ограничения'});
  if(group.length){section('Подтверждённые источники');for(const [i,s] of group.entries()){space(85,'Подтверждённые источники');flow((i+1)+'. '+s.title,{b:true,size:12,section:'Подтверждённые источники'});flow(s.provider+' · '+s.domain+' · '+s.count+' фрагм. · '+val(s.chars)+' символов · '+pct(s.share),{size:9,color:muted,section:'Подтверждённые источники'});if(s.url){flow(s.url,{size:8.5,color:navy,section:'Подтверждённые источники',url:s.url});}rule(Math.min(y+1,788));y+=10;}}
  const sections=[['Подтверждённые совпадения',r.matches||[]],['Кандидаты, требующие проверки',r.suspicions||[]]];
  for(const [title,rows] of sections){if(!rows.length)continue;section(title);for(const [i,m] of rows.entries()){space(100,title);flow((i+1)+'. '+D.type(m)+' · '+(m.source_title||'Источник'),{size:12,b:true,section:title});flow('Страница: '+val(m.page)+' · позиция: '+val(m.start)+'–'+val(m.end)+' · сходство: '+pct(Number.isFinite(m.similarity)?m.similarity*100:null),{size:9,color:muted,section:title});const u=D.link(m.source_url);if(u){flow(u,{size:8.5,color:navy,section:title,url:u});}flow('Документ',{b:true,size:9,section:title});flow(m.text||m.document_text||'Недоступно',{section:title});flow('Источник',{b:true,size:9,section:title});flow(m.source_text||m.snippet||'Недоступно',{section:title});y+=7;if(y<790)rule(y);y+=12;}}
  if(r.internal_repeats?.length){section('Внутренние повторения');flow('Не считаются внешними заимствованиями.',{color:muted});for(const q of r.internal_repeats)flow(q.occurrences+' × '+q.text,{section:'Внутренние повторения'});}
 }
 const pages=doc.getPages();pages.forEach((p,i)=>{page=p;rule(813);t('Origentis · информационный отчёт, не экспертное заключение',M,822,7.1,muted);const z=(i+1)+' / '+pages.length;t(z,R-measure(z,8,true),821,8,muted,true);});
 doc.setTitle((kind==='extended'?'Расширенный отчёт':'Отчёт')+' Origentis — '+String(r.name||'Документ'));doc.setCreator('Origentis');doc.setProducer('Origentis / pdf-lib');if(Number.isFinite(Date.parse(r.date)))doc.setCreationDate(new Date(r.date));return new Blob([await doc.save({useObjectStreams:false})],{type:'application/pdf'});
}
function generate(r,kind='brief'){if(!r||r.restored_summary)return Promise.reject(Error('Для PDF требуется результат текущей проверки.'));let m=cache.get(r);if(!m){m=new Map();cache.set(r,m);}if(!m.has(kind))m.set(kind,build(r,kind).catch(e=>{m.delete(kind);throw e;}));return m.get(kind);}
async function download(r,kind='brief'){const b=await generate(r,kind);save(b,filename(r,kind));return b;}
window.OrigentisReport={...D,generate,download,downloadExtended:r=>download(r,'extended'),filename,save};
})();