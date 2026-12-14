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
 const a=tokenize(text),regions=[];
 if(a.length<150)return {status:'Недостаточно данных',detail:'Для анализа нужно минимум 150 слов.',regions};
 const abstain=detail=>({status:'Результат неопределён',detail,regions:[],covered:0,scored:0,words:a.length});
 if(/[ўієїґ]/iu.test(text))return abstain('Смешанная или неподдерживаемая кириллица. Для белорусского языка модель не проверена.');
 if(/(?:doi\s*[:.]|10\.\d{4,9}\/|удк\s*\d|аннотация|ключевые слова|список литературы|библиографическ|список использованн|научный руководитель|реферат|диссертаци)/iu.test(text))
  return abstain('Обнаружены признаки академического документа. Модель ненадёжна в этом жанре, вывод отключён.');
 let scored=0,total=0,last=null,weak=0,strong=0,covered=0,until=0;

 for(let i=0;;i=Math.min(a.length-60,i+30)){
  const w=a.slice(i,i+60),start=w[0].index,end=w[59].index+w[59][0].length;
  const s=text.slice(start,end),lang=language(s);
  total++;
  if(lang){
   scored++;
   covered+=i+60-Math.max(until,i);until=i+60;

   const v=decision(features(s,w),weights[lang]);
   if(v<0)weak++;
   if(v>0){
    strong++;
    if(last&&last.lang===lang&&i-last.i>=30){
     const prev=regions.at(-1);
     if(prev&&prev.end>=last.start)prev.end=end;
     else regions.push({start:last.start,end});
    }
    last={start,i,lang};
   }else last=null;
  }else last=null;
  if(i===a.length-60)break;
 }
 if(!scored)return abstain('Нет подходящих русских фрагментов. Английская модель не прошла проверку качества.');
 // Local outliers accumulate with document length. Never surface isolated alerts.
 const consensus=strong>total/2&&regions.length>0;
 let status='Результат неопределён';
 if(consensus)status='Признаки повышены';
 else if(weak===total)status='Признаки выражены слабо';
 const detail='Опытная модель CoAT (RU), охват '+covered+' из '+a.length+' слов. Ненадёжна на научных текстах и современных ИИ. Не доказывает авторство.';
 return {status,detail,regions:consensus?regions:[],covered,words:a.length,scored,total,method:'coat-mlp-lr-1'};
}
root.OrigentisModel={analyze};
