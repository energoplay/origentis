"""Evaluate the deployed UI decision including abstentions on longer CoAT records."""
import hashlib, json, subprocess, sys
from pathlib import Path
import pandas as pd
from sklearn.metrics import roc_auc_score

root = Path(sys.argv[1])
train = pd.read_parquet(root/'train.parquet')
test = pd.read_parquet(root/'validation.parquet')
def key(text):
    return hashlib.sha256(' '.join(text.lower().split()[:60]).encode()).digest()
known = set(train.text.map(key))
keys = test.text.map(key)
test = test[(test.text.str.split().str.len()>=150)&~keys.isin(known)&~keys.duplicated(keep=False)&test.label.isin(['Human','ruGPT3-Large'])]
js = """
global.self=global;
require('./ai-model.js');require('./ai-style.js');
for(const t of JSON.parse(require('node:fs').readFileSync(0,'utf8'))){
 const d=OrigentisModel.analyze(t);
 console.log(JSON.stringify({status:d.status,index:OrigentisAI.analyze(t).index}));
}
"""
result = subprocess.check_output(['node','-e',js], input=json.dumps(test.text.tolist()).encode())
out = pd.DataFrame([json.loads(r) for r in result.splitlines()])
out['label'] = test.label.tolist()
print(pd.crosstab(out.label,out.status).to_string())
y = out.label!='Human'
p = out.status=='Признаки повышены'
tp,fp,tn,fn = [int(x.sum()) for x in (p&y,p&~y,~p&~y,~p&y)]
print(dict(tp=tp,fp=fp,tn=tn,fn=fn,accuracy=(tp+tn)/len(out),precision=tp/(tp+fp) if tp+fp else None,recall=tp/(tp+fn),f1=2*tp/(2*tp+fp+fn),fpr=fp/(tn+fp),fnr=fn/(tp+fn)))
idx=out['index'].notna()
print('Descriptive index (unchanged formula), evaluable records and AUC',idx.sum(),roc_auc_score(y[idx],out.loc[idx,'index']))
