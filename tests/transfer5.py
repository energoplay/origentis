"""Out-of-domain stress test. See RELEASE5.md for inputs and attribution."""
import json,re,sys,subprocess,hashlib,tempfile
import pandas as pd
from pathlib import Path
src=Path(sys.argv[1])
seen=set()
def select(rows):
    out=[]
    for t in rows:
        if not isinstance(t,str): continue
        words=re.findall(r'[^\W_]+',t.lower())
        key=hashlib.sha256(' '.join(words[:60]).encode()).hexdigest()
        if len(words)<150 or key in seen or len(re.findall('[а-яё]',t.lower()))<len(t)*.5: continue
        seen.add(key)
        out.append(t)
        if len(out)==1500:break
    return out
news=pd.read_parquet(src/'train-00000-of-00001.parquet')
human=select(news[news.date<'2018'].text)
generated=select(json.loads(line)['output'] for line in open(src/'ru_instruct_gpt4.jsonl'))
full=select(json.loads(line)['full_output'] for line in open(src/'ru_instruct_gpt4.jsonl'))
pairs=list(zip(human[:200],full))
groups={'OpenNet':human,'GPT4-card':generated,'full_output':full,'edited':[b.replace('ё','е').replace('—','-').replace('«','').replace('»','') for a,b in pairs],'mixed':[a+'\n\n'+b for a,b in pairs],'shortened':[' '.join(b.split()[:150]) for a,b in pairs]}
js="""
require(process.argv[1]);
for(const [k,texts] of Object.entries(JSON.parse(require('fs').readFileSync(0,'utf8')))){
 const counts={n:texts.length,signals:0,weak:0,local:0};
 for(const t of texts){
  const r=OrigentisModel.analyze(t);
  counts.signals+=Number(r.status==='Признаки повышены');
  counts.weak+=Number(r.status==='Признаки выражены слабо');
  counts.local+=Number(r.regions.length>0);
 }
 console.log(k,counts);
}
"""
with tempfile.TemporaryDirectory() as d:
    p=Path(d)/'before.cjs'
    p.write_bytes(subprocess.check_output(['git','show','192af8b:ai-model.js']))
    for file in [str(p),'./ai-model.js']:
        subprocess.run(['node','-e',js,file],input=json.dumps(groups,ensure_ascii=False).encode(),check=True)
