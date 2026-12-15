// Extract exactly the same 60 tokens as v4 without using regexes from a
// different language runtime. Local output contains text, do not publish.
const vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto');
vm.runInThisContext(fs.readFileSync(__dirname+'/../ai/features.js','utf8'));
const lines=require('node:readline').createInterface({input:process.stdin});
lines.on('line',line=>{
 const [s,...meta]=JSON.parse(line),a=tokenize(s);
 if(a.length<60)return;
 const w=a.slice(0,60),span=s.slice(w[0].index,w[59].index+w[59][0].length);
 const normalized=w.map(x=>x[0].toLowerCase()).join(' ');
 const key=crypto.createHash('sha256').update(normalized).digest('hex');
 process.stdout.write(JSON.stringify([key,features(span,w),a.length,...meta,normalized])+'\n');
});
