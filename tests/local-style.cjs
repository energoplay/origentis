const assert=require('node:assert/strict');
global.self=global;require('../ai-style.js');
for(const [lang,line] of Object.entries({
 be:'Ўзор аб’екта ўваходзіць у гэты спіс і выкарыстоўваецца ў працы. ',
 ru:'Изучение истории и науки требует внимания при обработке данных. ',
 en:'We observed a clear difference between the two independent samples. '
})){
 const text='📖  '+line.repeat(55)+'\n\nФінал!';
 const {local}=OrigentisAI.analyze(text);
 assert.equal(local.map(r=>text.slice(r.start,r.end)).join(''),text);
 assert.ok(local.every(r=>r.context===240&&r.language===lang));
 assert.equal(local.reduce((n,r)=>n+r.words,0),55*line.trim().split(' ').length+1);
 assert.ok(local.every(x=>x.shift===null||x.shift<=1&&x.shift>=0));
}
console.log('Local style RU/BE/EN, Unicode and disjoint cores OK');
