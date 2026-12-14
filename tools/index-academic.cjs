'use strict';
const fs=require('node:fs'),crypto=require('node:crypto');
global.self=global;
require('../retrieval.js');
require('../academic-corpus.js');
const input=JSON.parse(fs.readFileSync(0,'utf8'));
const papers=OrigentisAcademic.getItems(input);
if(!papers.length||papers.length!==input.items.length)throw Error('Invalid or unlicensed document');
function encode(set){
 const data=Buffer.alloc(set.size*4);
 let i=0;
 for(const n of set)data.writeUInt32BE(n,4*i++);
 return data.toString('base64');
}
function update(path,data){
 const json=JSON.stringify(data)+'\n';
 if(!fs.existsSync(path)||fs.readFileSync(path,'utf8')!==json)fs.writeFileSync(path,json);
}
const seen=new Set(),items=[];
fs.mkdirSync('academic',{recursive:true});
for(const paper of papers){
 const {provider,sha256,doi,text,lang}=paper;
 if(crypto.createHash('sha256').update(text).digest('hex')!==sha256)throw Error(doi);
 if(seen.has(sha256)||seen.has(doi.toLowerCase()))continue;
 seen.add(sha256);seen.add(doi.toLowerCase());
 const [exact,fuzzy]=OrigentisAcademic.fingerprints(text).map(encode);
 items.push({provider,sha256,lang,exact,fuzzy});
 update('academic/'+sha256+'.json',{schema:1,items:[paper]});
}
update('academic/index.json',{schema:2,items});
console.log('Indexed:',items.length);
