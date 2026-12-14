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
const filename=(r,kind='brief')=>'Origentis_'+(kind==='extended'?'Подробный_отчёт_':'Отчёт_')+String(r.name||'Документ').replace(/\.[^.]{1,6}$/,'').replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').slice(0,90)+'_'+(Number.isFinite(Date.parse(r.date))?new Date(r.date).toISOString().slice(0,10):'без-даты')+'.pdf';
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
 function cover(){
  page=doc.addPage([W,H]);rect(0,0,W,5,navy);logo(M,25);t(r.demonstration?'ДЕМОНСТРАЦИОННЫЙ ПРИМЕР':r.registry_url?'РЕЕСТР / СВЕРКА SHA-256':'ЛОКАЛЬНЫЙ / НЕ ЗАРЕГИСТРИРОВАН',300,30,7.7,muted,true);
  rule(68);t(kind==='extended'?'Расширенный отчёт о проверке':'Отчёт о проверке документа',M,84,21,navy,true);
  t('№ '+(r.id||'—'),M,116,8.8,muted);t(date(r.date),340,116,8.8,muted);
  t(status(r.status),M,136,9.5,navy,true);
  rect(M,157,R-M,115,soft);
  t('ДОКУМЕНТ',M+12,168,8,muted,true);
  block(r.name||'Документ',M+12,184,R-M-24,12,3,ink,true,14);
  const fields=[['Формат',D.format(r)],['Страниц',Number.isFinite(r.pages)?val(r.pages):'Не определено'],['Слов',val(r.words)],['С пробелами',val(r.chars_with_spaces)],['Без пробелов',val(r.chars_without_spaces)]];
  const cw=(R-M-24)/5;
  fields.forEach(([k,v],i)=>{const x=M+12+i*cw;t(k,x,231,7.5,muted);block(v,x,246,cw-5,10,1,ink,true);});
  t('01 / РЕЗУЛЬТАТЫ СОПОСТАВЛЕНИЯ',M,291,8.5,muted,true);
  t(r.percent?pct(r.percent.original):'—',M,310,40,colors.original,true);
  t('Без найденных совпадений',M,356,9,muted);
  const items=[['Заимствования',r.percent?.borrowed,colors.borrowed],['Распознанные цитаты',r.percent?.quoted,colors.quoted]];
  items.forEach(([k,v,c],i)=>{const x=315+i*0;rect(x,313+i*29,6,6,c);t(k,x+13,311+i*29,9,muted);const z=pct(v);t(z,R-measure(z,13,true),307+i*29,13,c,true);});
  rect(M,379,R-M,9,'#e7edf3');if(r.percent){let x=M;for(const k of Object.keys(labels)){const w=(R-M)*Math.max(0,Number(r.percent[k])||0)/100;rect(x,379,w,9,colors[k]);x+=w;}}
  const note=!r.percent&&Number.isFinite(r.observed_borrowed)?'Общий процент недоступен. Подтверждённые совпадения без цитат: '+pct(r.observed_borrowed)+' обработанного текста.':D.scope(r);
  block(note,M,399,R-M,8.7,3,muted,false,11.8);
  rule(440);t('02 / АНАЛИЗ ПРИЗНАКОВ ИИ',M,454,8.5,muted,true);
  t(D.aiValue(r),M,472,Number.isFinite(a.index)?25:14,colors.ai,true);
  block('Индекс стилевого однообразия. Не вероятность ИИ и не доказательство авторства.',245,475,R-245,9,3,muted);
  if(Number.isFinite(a.index)){rect(M,510,176,5,'#e9e3f0');rect(M,510,176*Math.max(0,Math.min(100,a.index))/100,5,colors.ai);}
  rule(531);t('03 / ИСТОЧНИКИ И ОХВАТ',M,545,8.5,muted,true);
  t('Полных текстов: '+val(r.source_count??coverage.full_texts)+'   ·   С совпадениями: '+val(group.length)+'   ·   Фрагментов поиска: '+val(coverage.windows_searched)+' / '+val(coverage.windows_total),M,561,9,ink,true);
  if(group.length){group.slice(0,2).forEach((s,i)=>{const top=582+i*20;block((i+1)+'. '+s.title,M,top,390,9,1,ink);t(val(s.count)+' фрагм.',R-65,top,8.3,muted);if(s.url)link(s.url,M,top,390,12);});}else t('Подтверждённых источников в доступных результатах нет.',M,583,9,muted);
  rule(624);t('04 / ОГРАНИЧЕНИЯ',M,638,8.5,muted,true);
  const important=[r.incomplete_document?'Документ прочитан не полностью.':'',!Number.isFinite(r.pages)?'Точное число страниц зависит от формата и пагинации.':'',r.percent?'Оригинальность относится только к доступным материалам.':'Общий процент не рассчитан.', 'Самоцитирование не установлено.','Смысловые кандидаты не входят в проценты.'].filter(Boolean).join(' ');
  block(important,M,655,R-M,8.7,3,muted);
  rule(699);t('СВЕРКА ОТЧЁТА',M,711,8.5,muted,true);
  block(r.registry_url?'QR ведёт к зарегистрированной записи. Сверка SHA-256 подтверждает файл, а не научную достоверность выводов.':'QR открывает неподписанную сводку. Подлинность не подтверждается.',M,728,360,8.6,3,muted);
  const address=r.registry_url||(r.demonstration?'https://energoplay.github.io/origentis/':new URL('./',location.href).href.split('#')[0]);block(address,M,770,360,7.4,2,navy);link(address,M,768,360,20);
  try{const u=window.OrigentisShare.url(r);qr(r.demonstration&&!r.registry_url?address+new URL(u).hash:u,R-85,705,85);}catch{t('QR недоступен',R-87,741,8,muted);}
  t('Алгоритм: '+(r.version||'—'),M,798,8,muted);
 }
 function newDetail(title){page=doc.addPage([W,H]);rect(0,0,W,5,navy);logo(M,24);t(r.demonstration?'ДЕМОНСТРАЦИОННЫЙ ПРИМЕР':'ПОДРОБНЫЙ ЛОКАЛЬНЫЙ ОТЧЁТ',300,31,8,muted,true);rule(68);t(title,M,84,15,navy,true);y=113;}
 function flow(s,{size=10,color=ink,b=false,gap=5,section='Подробные результаты',url=null}={}){for(const l of lines(s,R-M,size,b)){if(y+size*1.4>786)newDetail(section+' / продолжение');t(l,M,y,size,color,b);if(url)link(url,M,y,Math.min(R-M,measure(l,size,b)),size*1.35);y+=size*1.42;}y+=gap;}
 function space(n,title){if(y+n>786)newDetail(title+' / продолжение');}
 function section(title){if(y+110>786){newDetail(title);return;}y+=12;rule(y);y+=15;flow(title,{size:15,b:true,color:navy,gap:12,section:title});}
 cover();
 if(kind==='extended'){
  newDetail('Статистика и интерпретация');
  flow('Документ: '+r.name,{b:true});flow('Отчёт № '+r.id+' · '+date(r.date));D.stat(r).forEach(([k,v])=>flow(k+': '+v));flow('Сопоставление',{size:13,b:true,gap:8});
  for(const [k,l] of Object.entries(labels))flow(l+': '+(k==='self'&&!r.counts?.self?'Не установлено':pct(r.percent?.[k])));if(!r.percent)flow('Подтверждённые совпадения без цитат в обработанном тексте: '+pct(r.observed_borrowed));
  flow(D.scope(r),{color:muted});flow('Анализ признаков ИИ: '+D.aiValue(r),{b:true,size:12});for(const [k,v] of D.aiMetrics(a))flow(k+': '+val(v));flow('Индекс не является вероятностью машинной генерации. Локализация ИИ по абзацам не рассчитывается.',{color:muted});flow('Охват и ограничения',{b:true,size:12});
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
function generate(r,kind='brief'){if(!r||r.restored_summary||r.match_failed)return Promise.reject(Error('Для полного PDF требуется завершённое сопоставление.'));let m=cache.get(r);if(!m){m=new Map();cache.set(r,m);}if(!m.has(kind))m.set(kind,build(r,kind).catch(e=>{m.delete(kind);throw e;}));return m.get(kind);}
async function download(r,kind='brief'){const b=await generate(r,kind);save(b,filename(r,kind));return b;}
window.OrigentisReport={...D,generate,download,downloadExtended:r=>download(r,'extended'),filename,save};
})();