function dot(a,b){return a.reduce((sum,z,i)=>sum+z*b[i],0);}
function decision(v,m){
 const x=v.map((t,i)=>Math.min(5,Math.max(-5,(t-m.mean[i])/m.scale[i])));
 const l=dot(m.linear,x)+m.bias;
 const h=m.hidden.map((w,i)=>Math.max(0,dot(w,x)+m.hbias[i]));
 const z=m.offset+dot([l,dot(h,m.out)+m.obias],m.stack);
 return z>m.high?1:z<m.low?-1:0;
}
function language(s){
 const letters=s.match(/\p{L}/gu)||[], n=letters.length;
 if(!n||/[ўієїґ]/iu.test(s))return null;
 // English failed the generator/domain shift test.
 if((s.match(/[а-яё]/giu)||[]).length>.95*n)return 'ru';
 return null;
}
function analyze(text){
 const words=tokenize(text).length;
 const base={method:'coat-mlp-lr-2',words,regions:[],covered:0,flaggedWords:0,scored:0,total:0,
  status:'Результат неопределён',confidence:'Недостаточно оснований'};
 if(words<150)return {...base,status:'Недостаточно данных',detail:'Для анализа нужно минимум 150 слов.'};
 const filter=root.OrigentisSuitability||loadSuitability();
 const {segments,structural:academic}=filter.analyze(text);
 const runs=[],parts=[];
 const structured=academic||/[ўієїґ]/iu.test(text)||segments.some(x=>x.lang==='en'||x.lang==='be'||x.reason==='references'||x.reason==='formula');
 if(!structured)parts.push({start:0,end:text.length,ru:true});
 let part;
 for(const seg of structured?segments:[]){
  const s=text.slice(seg.start,seg.end);
  // A short ambiguous sentence may accompany a longer Russian passage.
  // Never stitch across excluded text or an identified foreign language.
  if((seg.reason&&!(seg.reason==='quotation'&&tokenize(s).length<7))||seg.lang==='be'||seg.lang==='en'||/[ўієїґ]/iu.test(s)){
   part=null;continue;
  }
  if(!part){part={start:seg.start,ru:false};parts.push(part);}
  part.ru ||= seg.lang==='ru';
  part.end=seg.end;
 }
 let strong=0,weak=0;
 for(const p of parts){
  if(!p.ru)continue;
  const a=tokenize(text.slice(p.start,p.end));
  if(a.length<60)continue;
  let run=null,until=0;
  for(let i=0;;i=Math.min(a.length-60,i+30)){
   const w=a.slice(i,i+60),start=p.start+w[0].index,end=p.start+w[59].index+w[59][0].length;
   const s=text.slice(start,end);
   base.total++;
   if(language(s)){
    base.scored++;
    base.covered+=i+60-Math.max(until,i);until=i+60;
    const value=decision(features(s,w),weights.ru);
    if(value<0)weak++;
    if(value>0){
     strong++;
     if(!run){run={start,first:i};runs.push(run);}
     run.end=end;run.words=i+60-run.first;
    }else run=null;
   }else run=null;
   if(i===a.length-60)break;
  }
 }
 base.academic=academic;
 if(base.covered<150)return {...base,detail:'Пригодно '+base.covered+' из '+words+' слов. Нужно 150 слов русской прозы. Для BE и EN модель не подтверждена.'};
 const majority=base.covered>words/2;
 const positive=majority&&strong>base.total/2&&runs.some(r=>r.words>=90);
 // For isolated signals require a full minimum passage, not a single window.
 // Suppress academic alerts until independent validation on that domain.
 if(!academic)for(const {start,end,words:n} of runs){
  if(n<(positive?90:150))continue;
  base.regions.push({start,end});base.flaggedWords+=n;
 }
 if(positive&&!academic)base.status='Признаки повышены';
 else if(majority&&weak===base.total)base.status='Признаки выражены слабо';
 // Describe the pattern of model decisions, without estimating authorship.
 if(base.status==='Признаки повышены')base.level=strong===base.total?'Сильные признаки':'Выраженные признаки';
 else if(base.status==='Признаки выражены слабо')base.level=base.covered===words?'Минимальные признаки':'Слабые признаки';
 else if(base.regions.length)base.level='Умеренные признаки в отдельных участках';
 if(base.status!=='Результат неопределён')base.confidence='Ограниченная';
 base.detail='CoAT · RU. Охват '+base.covered+' из '+words+' слов. '+
  (academic?'Научный жанр не валидирован. Повышенные сигналы не интерпретируются.':
   'Качество на современных генераторах не подтверждено.')+' Это не доказательство авторства.';
 return base;
}
function loadSuitability(){
 if(typeof require==='function')require('./suitability.js');
 else importScripts('./suitability.js');
 return root.OrigentisSuitability;
}
root.OrigentisModel={analyze};
