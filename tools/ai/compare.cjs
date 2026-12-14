// node tools/ai/compare.cjs /absolute/path/to/old.js < samples.jsonl
global.self=global;
require(process.argv[2]);
require('../../ai-model.js');
const hits={};
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 const [label,text]=JSON.parse(line);
 const key=[label,OrigentisAI.analyze(text).state,OrigentisModel.analyze(text).status].join(' ');
 hits[key]=(hits[key]||0)+1;
}).on('close',()=>console.log(hits));
