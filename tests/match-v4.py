"""Reproducible matcher comparison. Does not benchmark source discovery."""
from importlib.machinery import SourceFileLoader
from pathlib import Path
import json, re, subprocess, tempfile, time, sys, resource

M = SourceFileLoader('tc_match','match.txt').load_module()
I = SourceFileLoader('tc_insights','core-insights.txt').load_module()
W = SourceFileLoader('tc_windows','windows.txt').load_module()
if '--baseline' in sys.argv:
    with tempfile.TemporaryDirectory() as d:
        path=Path(d)/'before.py'
        path.write_bytes(subprocess.check_output(['git','show','80bb11c2420c8e69f289dcf4a0c84a6cb325a53c:match.txt']))
        M=SourceFileLoader('before',str(path)).load_module()
else:
    for s,target in [('Падʼезд','пад\'езд'), ('у\u0306здым','ўздым'),('зна́ние','знание'),
                     ('deve- \r\nlopment','development'),('дасле\xad\nдаванне','даследаванне')]:
        assert M._norm(s)==[(target,0,len(s))],s
    assert W._language('ЗʼЯЎЛЯЕЦЦА')=='be'
    assert W._language('ДОКЛАД О МЕТОДАХ ПРОВЕРКИ')=='ru'
    assert W._language('A laboratory report')=='en'
    pages=[f'{i} Зборнік матэрыялаў\nРозныя вынікі {i}' for i in range(3)]
    p=len(pages[0])
    d=dict(text=''.join(pages),blocks=[dict(start=p*i,end=p*(i+1),page=i+1) for i in range(3)])
    assert I.inspect(d)['repeated_page_edges'][0]['pages']==3

langs=['ru','be','en']
catalog=json.loads(Path('public-corpus.json').read_text())['items']
sources=[s for lang in langs for s in [x for x in catalog if x['lang']==lang][:6]]
# Two to three excerpts per source, spaced across the body. Single document,
# one tagged page per excerpt. Some excerpts split quotations.
pages=[]; blocks=[]; pos=0; gold={}; labels={}; refs=[]
for i in range(50):
    src=sources[i%len(sources)]
    lang=src['lang']
    words=src['text'].split()
    a=len(words)*(i//len(sources)+1)//5
    snippet=' '.join(words[a:a+45])
    if i%3==0:
        snippet=snippet.replace(' ', ',  ', 2)
    if i%4==0:
        snippet=re.sub(r'([a-zа-яіўё]{4})([a-zа-яіўё]{4})',r'\1-\r\n\2',snippet,count=2,flags=re.I)
    before=' '.join(f'В карточке {i}.{k} читатель пояснил свой выбор и перечислил спорные замечания рецензента.' for k in range(9))+'\n\n'
    after='\n\n'+' '.join(f'Запись {i}.{k} подлежит проверке на общем собрании рабочей группы во вторник.' for k in range(9))
    kind='borrowed'
    if i%2:
        kind='quoted'
        refs.append(f'[{len(refs)+1}] '+src['url'])
        marker={'ru':'с.','be':'стар.','en':'pp.'}[lang]
        before+='«'
        after='» ['+str(len(refs))+(f', {marker} 18–20' if i%4==1 else '')+']'+after
    page=before+snippet+after
    start=pos+len(before)
    gold.update({start+j:(src['url'],kind) for j,c in enumerate(snippet) if not c.isspace()})
    labels[i+1]=lang
    pages.append(page)
    blocks.append(dict(start=pos,end=pos+len(page),page=i+1,kind='paragraph'))
    pos+=len(page)+1
tail='References\n'+'\n'.join(refs)
blocks.append(dict(start=pos,end=pos+len(tail),kind='references'))
doc=dict(text='\f'.join(pages+[tail]),blocks=blocks)
start=time.perf_counter()
out=M.analyze(doc,sources,mode='deep')
print('pages=50 words=',len(doc['text'].split()),'seconds=',round(time.perf_counter()-start,3),'peakProcessKiB=',resource.getrusage(resource.RUSAGE_SELF).ru_maxrss)
found={}
for m in out['matches']:
    assert doc['text'][m['start']:m['end']]==m['text']
    for i in range(m['start'],m['end']):
        assert i not in found
        if not doc['text'][i].isspace():
            found[i]=(m['source_url'],m['kind'])
assert len(found)==out['counts']['borrowed']+out['counts']['quoted']
for lang in langs+['all']:
    loc={i for b in blocks[:-1] if lang=='all' or labels[b['page']]==lang for i in range(b['start'],b['end'])}
    pred=found.keys()&loc
    expected=gold.keys()&loc
    for criterion in ['position','source+kind']:
        tp=sum(criterion=='position' or gold[i]==found[i] for i in expected&pred)
        print(lang,criterion,'TP/pred/gold',tp,len(pred),len(expected),'P/R/F1',*(round(x,4) for x in (tp/len(pred),tp/len(expected),2*tp/(len(pred)+len(expected)))))
        if '--baseline' not in sys.argv and lang=='all' and criterion=='position':
            assert tp/len(expected)>.95
rows=[
    ('Исследователи измерили среднюю температуру нижнего слоя торфяного болота после затяжных весенних дождей.',
     'Исследователи измерили ночью среднюю температуру\nсамого нижнего слоя торфяного болота после сильных весенних дождей.',
     'В середине весеннего сезона на болоте специалисты оценивали температуру дождевой воды.'),
    ('Навукоўцы праверылі хімічны склад рачной вады пасля сакавіцкага разліву каля старога млына.',
     'Навукоўцы праверылі паўторна хімічны склад\nузораў рачной вады пасля доўгага сакавіцкага разліву каля старога млына.',
     'Змены хімічнага складу вады ў рацэ каля млына адсочвалі штогод на працягу вясны.'),
    ('Laboratory researchers measured residual moisture inside sealed chambers during prolonged winter storage.',
     'Laboratory researchers repeatedly measured residual\nmoisture inside tightly sealed chambers during extended winter storage.',
     'Humidity readings in the laboratory changed during winter when the storage chambers were opened.')]
for lang,(original,edited,other) in zip(langs,rows):
    for text,name in [(edited,'edited'),(other,'same topic')]:
        r=M.analyze(dict(text=text),[dict(text=original,url='https://example.test/a')],mode='deep')
        print(lang,name,len(r['matches']),'confirmed',len(r['suspicions']),'review')
        assert not r['matches']
        if name=='same topic':
            assert not r['suspicions']
if '--baseline' not in sys.argv:
    # Pairwise anchors with no contiguous three-word run.
    source=dict(text='Spectral filters prevent interference between channels measuring scattered solar radiation.',
                url='https://example.test/optics')
    edited='Spectral filters can prevent interference therein between adjacent channels measuring weak scattered solar diffuse radiation.'
    r=M.analyze(dict(text=edited),[source],mode='deep')
    assert r['suspicions'] and not r['matches']
    for marker,want in [('[1, с. 12–14]','quoted'),('[1, стар. 4]','quoted'),('[1, pp. 5-6]','quoted'),('[1, 2]','borrowed')]:
        text='«'+source['text']+'» '+marker+'\n\nReferences\n[1] '+source['url']
        assert M.analyze(dict(text=text),[source])['matches'][0]['kind']==want
    # No rare words, but many different measurement values in order.
    def log(values):
        return ' '.join(f'Coastal stations recorded measurements of sediment transport near the northern shore during season {v}.' for v in values)
    log_source = dict(text=log(range(25)),url='https://example.test/records')
    assert M.analyze(dict(text=log(range(25))),[log_source])['matches']
    assert not M.analyze(dict(text=log(range(30,55))),[log_source])['matches']
    identical = log([1]*25)
    assert not M.analyze(dict(text=identical),[dict(log_source,text=identical)])['matches']
