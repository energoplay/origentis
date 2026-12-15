/* Local language and prose suitability. All offsets index the original UTF-16 string. */
(function(root){
'use strict';
const references=/^(?:\d{1,2}[.)]?\s*)?(?:литература|список (?:использованн(?:ой|ых) )?(?:литературы|источников)|библиографи(?:я|ческий список)|літаратура|спіс (?:выкарыстан(?:ай|ых) )?(?:літаратуры|крыніц)|бібліяграфія|references|bibliography|works cited)\s*[:.]?$/iu;
const appendix=/^(?:приложение|дадатак|appendix|заключение|высновы|conclusion)(?:\s+[\p{L}\d])?[.:]?$/iu;
const metadata=/^(?:(?:doi|удк|udc|isbn|issn)\s*[:.\d]|(?:ключевые слова|ключавыя словы|key\s*words)\s*[:.\-–—]|(?:рис\.|мал\.|fig\.|таблица|табліца|table)\s*\d)/iu;
const academic=/аннотация|анатацыя|научный руководитель|навуковы кіраўнік|диссертаци|дысертацы|курсовая работа|дипломная работа|научно-практическ|исследовательская работа|реферат|^abstract\b|10\.\d{4,9}\//imu;
const beLex=/^(?:гэты[мхя]?|гэта|якія|якая|які|паміж|даследаванн[яеі]|таксама|працы|паводле|былі|што|аднак|з'яўляецца|з'ява|каля|падчас|ёсць|вынікі|сваіх|мове|мовы|мова|беларуск\p{L}*)$/u;
const enLex=/\b(?:the|they|an|we|while|of|that|this|there|from|when|were|was|have|with|for|and|are|which|is|these|in)\b/u;
function language(s){
 const t=s.normalize('NFC').toLowerCase().replace(/[ʼ’‘＇]/gu,"'");
 const words=t.match(/\p{L}+(?:'\p{L}+)*/gu)||[];
 let latin=0,cyr=0,be=0,ru=0;
 for(const word of words){
  if(/^[a-z']+$/u.test(word)){latin++;continue;}
  if(/[єґї]/u.test(word))return 'und';
  if(!/[а-яёўі]/u.test(word))continue;
  cyr++;
  if(/[іў]/u.test(word)||beLex.test(word))be++;
  if(/[иъщ]/u.test(word))ru++;
 }
 if(!words.length)return 'und';
 if(latin>=.85*words.length&&enLex.test(t))return 'en';
 if(cyr<.75*words.length)return 'und';
 if(be&&ru)return 'und';
 if(be)return 'be';
 if(ru)return 'ru';
 return 'und';
}
function formula(line){
 const math=line.match(/[=±∫∑≥≤≈≠√×÷∂∏∝∈]/gu);
 return (math&&((line.match(/\p{L}{3,}/gu)||[]).length<5||math.length>=3))||
  (/\d/u.test(line)&&!/[\p{L}]{3}/u.test(line))||
  /^(?:\\begin\{(?:align|equation|matrix)\*?\}|\$\$)/u.test(line);
}
// Bounded inline forms do not consume the rest of the document after a broken quote.
const inline=/«[^«»\f]{1,4096}»|„[^„“”\f]{1,4096}[“”]|“[^“”\f]{1,4096}”|"[^"\f]{1,4096}"|\[\s*\d[^\]\n]{0,80}\]|\([^()\n]{1,90}(?:19|20)\d\d[^()\n]{0,30}\)|\$[^$\n]{1,512}\$|https?:\/\/[^\s]+/giu;
function analyze(text){
 text=String(text||'');
 const segments=[];
 let bibliographic=false,study=academic.test(text),citations=0;
 function add(start,end,reason,lang='und'){
  if(start>=end)return;
  const prev=segments.at(-1);
  if(prev&&prev.reason===reason&&prev.lang===lang)prev.end=end;
  else segments.push({start,end,lang,reason});
 }
 function prose(start,end){
  const part=text.slice(start,end);
  let cursor=start;
  for(const boundary of part.matchAll(/[.!?…]+(?=\s|$)/gu)){
   const finish=start+boundary.index+boundary[0].length;
   add(cursor,finish,null,language(text.slice(cursor,finish)));
   cursor=finish;
  }
  if(cursor<end){
   const tail=text.slice(cursor,end);
   if(!tail.trim()&&segments.length)segments.at(-1).end=end;
   else add(cursor,end,null,language(tail));
  }
 }
 function lines(start,end){
  const part=text.slice(start,end);
  for(const row of part.matchAll(/[^\r\n\f]+[\r\n\f]*|[\r\n\f]+/gu)){
   const a=start+row.index,b=a+row[0].length,line=row[0].trim();
   if(!line&&segments.length){segments.at(-1).end=b;continue;}
   if(references.test(line))bibliographic=study=true;
   if(appendix.test(line))bibliographic=false;
   if(bibliographic)add(a,b,'references');
   else if(metadata.test(line)){study=true;add(a,b,'metadata');}
   else if(formula(line))add(a,b,'formula');
   else prose(a,b);
  }
 }
 let at=0;
 for(const m of text.matchAll(inline)){
  lines(at,m.index);
  at=m.index+m[0].length;
  const kind=/^[[(]/u.test(m[0])?'citation':m[0][0]==='$'?'formula':/^https?:/iu.test(m[0])?'metadata':'quotation';
  if(kind==='citation')citations++;
  add(m.index,at,bibliographic?'references':kind);
 }
 lines(at,text.length);
 return {segments,academic:study||citations>=3,structural:study};
}
root.OrigentisSuitability={analyze};
})(globalThis);
