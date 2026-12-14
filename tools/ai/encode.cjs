const vm=require('node:vm'),fs=require('node:fs');
vm.runInThisContext(fs.readFileSync(__dirname+'/features.js','utf8'));
const lines=require('node:readline').createInterface({input:process.stdin});
lines.on('line',line=>{
 const [s,...meta]=JSON.parse(line),a=tokenize(s);
 if(a.length<60)return;
 const w=a.slice(0,60),span=s.slice(w[0].index,w[59].index+w[59][0].length);
 const key=require('node:crypto').createHash('sha256').update(w.map(x=>x[0].toLowerCase()).join(' ')).digest('hex');
 process.stdout.write(JSON.stringify([key,features(span,w),a.length,...meta])+'\n');
});
