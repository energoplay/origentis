// Download RFCs from https://www.rfc-editor.org/rfc/rfc{number}.txt
// into the specified directory as rfc{number}. Do not redistribute text.
const fs=require('node:fs');
require('../ai-model.js');
for(const id of [791,1034,2616,3986,5322]){
 const text=fs.readFileSync(process.argv[2]+'/rfc'+id,'utf8');
 const {status,covered,total,regions}=OrigentisModel.analyze(text);
 console.log(id,status,covered,total,regions.length,regions.reduce((n,r)=>n+r.end-r.start,0),text.length);
}
