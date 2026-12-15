const assert=require('node:assert/strict');
const fs=require('node:fs');
require('../suitability.js');
const {analyze}=OrigentisSuitability;
function check(text){
 const result=analyze(text);
 let cursor=0;
 for(const {start,end,lang,reason} of result.segments){
  assert.equal(cursor,start);
  assert.ok(end>start&&end<=text.length);
  assert.ok(['ru','be','en','und'].includes(lang));
  if(reason)assert.equal(lang,'und');
  cursor=end;
 }
 assert.equal(cursor,text.length);
 return result;
}
const ru='Измерения показали снижение уровня воды в реке.';
const be='Гэтая зʼява назіраецца ў красавіку і ў маі.';
const en='The samples were prepared for spectroscopic analysis.';
for(const variant of [be,be.normalize('NFD'),be.replace('ʼ','’'),be.replace('ʼ',"'")]){
 const sample=check('🧪 '+ru+' '+variant+' '+en);
 assert.deepEqual(sample.segments.map(x=>x.lang),['ru','be','en']);
 assert.equal(sample.academic,false);
}
const quoted='«'+be+'\n'+ru+'»';
const paper=['Аннотация',ru,quoted,'[1, с. 14]','a = 3 × b + 5','УДК 001.1','Список литературы','[1] '+ru,'Приложение А',ru].join('\r\n');
const result=check(paper);
assert.ok(result.academic);
for(const [reason,probe] of [['quotation',quoted],['formula','a = 3'],['metadata','УДК'],['references','Список литературы'],['citation','[1, с. 14]']]){
 assert.ok(result.segments.some(s=>s.reason===reason&&paper.slice(s.start,s.end).includes(probe)),reason);
}
assert.equal(result.segments.at(-1).lang,'ru');
for(const text of ['', '!?\n ', 'Дослідження містить єдину відповідь.', 'Працавалі вместе и получили вынікі.']){
 assert.ok(check(text).segments.every(s=>s.lang==='und'));
}
const rows={};
for(const entry of require('../academic/index.json').items){
 const {lang,text}=JSON.parse(fs.readFileSync(__dirname+'/../academic/'+entry.sha256+'.json')).items[0];
 const {academic,segments}=check(text);
 const lengths={ru:0,en:0,be:0};
 for(const {start,end,lang} of segments)if(Object.hasOwn(lengths,lang))lengths[lang]+=end-start;
 const row=rows[lang]??={n:0,matched:0,study:0,prose:0,total:0};
 row.n++;
 row.matched+=Number(lengths[lang]===Math.max(...Object.values(lengths)));
 row.study+=Number(academic);
 row.prose+=lengths[lang];row.total+=text.length;
}
console.log(rows);
for(const row of Object.values(rows))assert.equal(row.n,row.matched);
