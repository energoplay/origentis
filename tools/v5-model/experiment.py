"""Offline v4 comparison, no inference module or published weights are modified."""
import json,sys
from pathlib import Path
import numpy as np
import pandas as pd
from scipy.special import expit
from scipy.stats import binomtest
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, average_precision_score, auc, precision_recall_curve
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.svm import LinearSVC

SEED = 407
def load(path):
    frame=pd.DataFrame([json.loads(l) for l in open(path)],columns='key x n lang split y generator domain text'.split())
    return frame.drop_duplicates('key',keep=False)

def split(data,lang):
    parts=[]
    for i in range(3):
        part=data[(data.lang==lang)&(data.split==i)]
        n=part.y.value_counts().min()
        parts.append(part.groupby('y').sample(n=n,random_state=SEED).sample(frac=1,random_state=SEED))
    return parts

def ratio(a,b):
    return float(a/b) if b else None

def interval(a,b):
    if not b:return None
    return list(binomtest(int(a),int(b)).proportion_ci(method='wilson'))

def report(y,z,low,high):
    y=np.asarray(y,dtype=bool)
    pos,neg=z>high,z<low
    tp,fp,tn,fn=map(int,[(y&pos).sum(),(~y&pos).sum(),(~y&~pos).sum(),(y&~pos).sum()])
    decisions=int((pos|neg).sum())
    correct=int((y&pos).sum()+(~y&neg).sum())
    return dict(n=len(y),tp=tp,fp=fp,tn=tn,fn=fn,uncertain=len(y)-decisions,
        uncertain_machine=int((y&~pos&~neg).sum()),accuracy=ratio(tp+tn,len(y)),precision=ratio(tp,tp+fp),
        recall=ratio(tp,tp+fn),f1=ratio(2*tp,2*tp+fp+fn),fpr=ratio(fp,tn+fp),fnr=ratio(fn,tp+fn),
        coverage=ratio(decisions,len(y)),accuracy_decided=ratio(correct,decisions))

def details(y,z,low,high):
    r=report(y,z,low,high)
    p=expit(z)
    r['fpr95']=interval(r['fp'],r['fp']+r['tn'])
    r['recall95']=interval(r['tp'],r['tp']+r['fn'])
    if len(set(y))==2:
        precision,recall,_=precision_recall_curve(y,p)
        r.update(roc_auc=roc_auc_score(y,p),pr_auc=auc(recall,precision),ap=average_precision_score(y,p),
            brier=float(np.mean((p-y)**2)))
    return r

def run(lang,data,extra):
    tr,v,t=split(data,lang)
    ext=extra[extra.lang==lang]
    if len(ext):t=pd.concat([t,ext],ignore_index=True)
    train=np.asarray(tr.x.tolist())
    mu=train[tr.y.values==1].mean(axis=0)
    human=train[tr.y.values==0].mean(axis=0)
    print(lang,'mean train features (human/machine) at distinct, LF, repeated bigram',human[[17,31,40]],mu[[17,31,40]],flush=True)
    scale=StandardScaler().fit(train)
    x,w,u=[np.clip(scale.transform(p.x.tolist()),-5,5) for p in (tr,v,t)]
    # Same split, hyperparameters and stacking as the historical classifier.
    lr=LogisticRegression(max_iter=500).fit(x,tr.y)
    mlp=MLPClassifier((16,),random_state=SEED,max_iter=30,early_stopping=True,n_iter_no_change=4).fit(x,tr.y)
    def logits(a):
        return np.column_stack([lr.decision_function(a),(np.maximum(0,a@mlp.coefs_[0]+mlp.intercepts_[0])@mlp.coefs_[1]).ravel()+mlp.intercepts_[1][0]])
    a,b=np.array_split(np.arange(len(v)),2)
    result={}
    test_len=len(t)-len(ext)
    def evaluate(name,validation,test):
        cal=LogisticRegression().fit(validation[a],v.y.iloc[a])
        scores=cal.decision_function(validation[b])
        truth=v.y.values[b]
        z=cal.decision_function(test)
        curve={}
        for q in [0,.001,.005,.01,.025,.05,.1]:
            high=max(0.,np.quantile(scores[truth==0],1-q,method='higher'))
            low=min(0.,np.quantile(scores[truth==1],q,method='lower'))
            curve[str(q)]=report(t.y.values[:test_len],z[:test_len],low,high)
            if q==.01:
                base=details(t.y.values[:test_len],z[:test_len],low,high)
                external=details(ext.y.values,z[test_len:],low,high) if len(ext) else None
                groups={f'{col}:{k}':report(g.y.values,g.z.values,low,high)
                    for col in ['generator','domain'] for k,g in t.assign(z=z).groupby(col)}
        print(lang,name,base,external,flush=True)
        result[name]=dict(test=base,curve=curve,external=external,groups=groups)
    vs,ts=logits(w),logits(u)
    evaluate('lr_mlp_v4',vs,ts)
    evaluate('lr',vs[:,:1],ts[:,:1])
    # Suppress the direct newline feature and word hash bins to reduce dependency on formatting and topics.
    mask=np.r_[0:31,32:42]
    svm=LinearSVC(C=.1,random_state=SEED).fit(x[:,mask],tr.y)
    evaluate('svm42minusLF',*[svm.decision_function(p[:,mask])[:,None] for p in (w,u)])
    small=MLPClassifier((8,),random_state=SEED,max_iter=50,early_stopping=True,n_iter_no_change=4).fit(x[:,mask],tr.y)
    evaluate('mlp8',*[small.predict_log_proba(p[:,mask])[:,1:2]-small.predict_log_proba(p[:,mask])[:,:1] for p in (w,u)])
    tf=TfidfVectorizer(analyzer='char',ngram_range=(3,4),max_features=4096,sublinear_tf=True,min_df=20)
    model=LogisticRegression(max_iter=500).fit(tf.fit_transform(tr.text),tr.y)
    tv,tt=[model.decision_function(tf.transform(p.text))[:,None] for p in (v,t)]
    evaluate('tfidf',tv,tt)
    evaluate('stack_tfidf',np.column_stack([vs,tv]),np.column_stack([ts,tt]))
    return dict(sizes=[len(tr),len(v),test_len,len(ext)],models=result)

if __name__=='__main__':
    data=load(sys.argv[1])
    extra=load(sys.argv[2]) if len(sys.argv)>2 else data.iloc[0:0]
    extra=extra[~extra.key.isin(data.key)]
    out={lang:run(lang,data,extra) for lang in ['ru','en']}
    Path('tools/v5-model/scores.json').write_text(json.dumps(out,ensure_ascii=False,allow_nan=False,indent=1)+'\n')
