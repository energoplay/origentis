"""Validate the research summary and reproduction of v4 test decisions."""
from pathlib import Path
import json

scores=json.loads(Path('tools/v5-model/scores.json').read_text())
baseline=json.loads(Path('tools/ai/metrics.json').read_text())
for lang,run in scores.items():
    expected=baseline[lang]['test']
    m=run['models']['lr_mlp_v4']['test']
    for k in ('n','tp','fp','tn','fn'):
        assert m[k]==expected[k], (lang,k,m[k],expected[k])
    assert abs(m['roc_auc']-expected['auc'])<1e-7
    for name,row in run['models'].items():
        assert row['test']['n']==run['sizes'][2]
        coverage=0
        for r in row['curve'].values():
            assert sum(r[k] for k in ('tp','fp','tn','fn'))==r['n']
            assert r['coverage']>=coverage
            coverage=r['coverage']
            assert r['uncertain_machine']<=r['uncertain']<=r['n']
            assert abs(coverage+r['uncertain']/r['n']-1)<1e-8
        print(lang,name,*(round(row['test'][k],4) for k in ('roc_auc','pr_auc','brier','f1','fpr','coverage')))
