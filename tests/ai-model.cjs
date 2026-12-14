const assert=require('node:assert/strict');
require('../ai-model.js');
const {analyze}=OrigentisModel;
assert.equal(analyze('текст '.repeat(149)).status,'Недостаточно данных');
for(const s of ['The session starts here. ','Мы вывучаем беларускую мову ў школе. ','Аннотация к исследованию климата. ']){
 const r=analyze(s.repeat(80));
 assert.equal(r.covered,0);assert.equal(r.regions.length,0);
}
const sample='😀 Каждый участник наблюдал за полётом птиц на протяжении нескольких прохладных весенних дней. '.repeat(45);
const result=analyze(sample);
assert.deepEqual(analyze(sample),result);
assert.equal(result.words,result.covered);
let prev=0;
for(const r of result.regions){
 assert(r.start>=prev&&r.end<=sample.length&&r.start<r.end);
 prev=r.end;
}
console.log('Classifier smoke OK');
