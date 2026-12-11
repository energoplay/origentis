"""Small public-source boundary regression, not a population-wide accuracy claim."""
from importlib.machinery import SourceFileLoader
from pathlib import Path
from statistics import mean
import json,re
matcher=SourceFileLoader('origmatcher','match.txt').load_module()
sources=json.loads(Path('academic-corpus.json').read_text())['items']
truth=[]; predicted=[]; errors=[]; sources_found=set()
introduction='Мы составили небольшой контрольный набор для независимой проверки. Следующий фрагмент входит в выборку.\n\n'
ending='\n\nОставшаяся часть специально написана для теста и ничего не заимствует из статьи.'
for i,s in enumerate(sources):
    # Pick a mid-body paragraph with two sentences and no embedded quote marks or link.
    paras=[p for p in s['text'].splitlines()[4:] if 180<len(p)<620 and len(re.findall(r'[.!?]\s',p))>0 and not re.search('[“”«»"]|https?://',p)]
    assert paras,s['url']
    excerpt=paras[len(paras)//2]
    is_quote=i%2==1
    before=introduction+('«' if is_quote else '')
    after=('» '+s['url'] if is_quote else '')+ending
    doc=before+excerpt+after
    result=matcher.analyze({'text':doc},sources,mode='deep')
    expected_kind='quoted' if is_quote else 'borrowed'
    gold={p for p in range(len(before),len(before)+len(excerpt)) if not doc[p].isspace()}
    exact=set()
    for m in result['matches']:
        if m['kind']==expected_kind and m['source_url']==s['url']:
            sources_found.add(s['url'])
            exact.update(p for p in range(m['start'],m['end']) if not doc[p].isspace())
    assert result['percent'] is not None
    truth.append(len(gold))
    predicted.append((len(gold&exact),sum(m['characters'] for m in result['matches'])))
    errors.append(abs(result['percent'][expected_kind]-100*len(gold)/result['eligible']))
tp=sum(p[0] for p in predicted); count=sum(p[1] for p in predicted)
precision=tp/count; recall=tp/sum(truth); f1=2*precision*recall/(precision+recall)
print(f'open-academic-fixtures={len(sources)} sources-found={len(sources_found)} precision={precision:.4f} recall={recall:.4f} f1={f1:.4f} mean-error-pp={mean(errors):.3f} max-error-pp={max(errors):.3f}')
assert len(sources_found)==len(sources) and precision>=.98 and recall>=.95
