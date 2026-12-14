/* Candidate retrieval only. Stemmed shingles do not contribute to any percentage. */
(function(root){
'use strict';
const common=new Set('на по из и или для этот это такое также была были что как его она они при над под без между после перед after that with from about house their this were have which these there through and the was are into been study research paper results гэты гэта гэтых яна яны сваё былі часам што калі які якая для паміж пры яго ў над пад'.split(' '));
const ending=/(?:иями|ямі|амі|ями|ыми|ими|ога|аму|ому|ого|его|ая|ае|ія|ые|ыя|ие|іі|ымі|ое|ее|ий|ій|ый|эй|ых|іх|ой|ей|аў|оў|ям|ах|ам|ем|ия|ье|ів|ов|ей|ом|ую|юю|ся|цца|ы|і|е|а|у|ю|я|о|и|ь)$/u;
const en=/(?:ingly|edly|ing|ied|ed|es|s)$/u;
function keys(text){
 const words=(String(text).normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/\u0301/gu,'').replace(/(\p{L})-\r?\n(?=\p{Ll})/gu,'$1').replace(/[\u00ad\u200b\u200c\u200d\u2060\ufeff]/g,'').match(/[\p{L}\p{N}]+/gu)||[]);
 return shingles(words).triples;
}
function shingles(words,includePairs=false){
 const triples=new Set(),pairs=includePairs?new Set():null;
 let a,b;
 for(const raw of words){
  if(raw.length<4||common.has(raw)||!/^\p{L}+$/u.test(raw))continue;
  const stem=raw.length>=6?raw.replace(/\p{Script=Cyrillic}/u.test(raw)?ending:en,''):raw;
  const w=stem.length>=4?stem:raw;
  if(pairs&&b&&b!==w)pairs.add(b+' '+w);
  if(a&&a!==b&&a!==w&&b!==w)triples.add(a+' '+b+' '+w);
  a=b;b=w;
 }
 return {triples,pairs};
}
function count(wanted,text){if(!wanted.size)return 0;let hits=0;for(const k of keys(text)){if(wanted.has(k))hits++;}return hits;}
root.OrigentisRetrieval={keys,count,shingles};
})(self);
