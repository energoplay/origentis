from importlib.machinery import SourceFileLoader
from pathlib import Path
import math, json, time, subprocess, tempfile
M=SourceFileLoader('tc_match','match.txt').load_module()
I=SourceFileLoader('tc_insights','core-insights.txt').load_module()
W=SourceFileLoader('tc_windows','windows.txt').load_module()
S="Экспериментальная лаборатория исследовала механические характеристики композитных образцов при циклических нагрузках различной амплитуды. Измерения подтвердили устойчивую зависимость между остаточной деформацией и температурой окружающей среды."
B="Беларуская даследчыца вывучала разнастайнасць раслінных супольнасцяў на тэрыторыі Нацыянальнага парку. Навуковыя назіранні паказалі значную залежнасць ад вільготнасці глебы."
E="The laboratory investigated the mechanical characteristics of composite specimens under cyclic loads of varying amplitudes. Measurements confirmed a consistent relationship between residual deformation and ambient temperature."
sources=[dict(title='RU control',url='https://example.test/ru',text=S),dict(title='BE control',url='https://example.test/be',text=B),dict(title='EN control',url='https://example.test/en',text=E)]
def check(t,src=sources,**kw):
    d={'text':t,**kw}
    r=M.analyze(d,src,mode='deep')
    assert sum(r['counts'].values())==r['eligible']
    assert all(v>=0 for v in r['counts'].values())
    if r['percent']:assert math.isclose(sum(r['percent'].values()),100,abs_tol=1e-8)
    prev=0
    for m in r['matches']:
        assert m['start']>=prev and t[m['start']:m['end']]==m['text']
        assert m['source_url'] in {s['url'] for s in src}
        assert next(s['text'] for s in src if s['url']==m['source_url'])[m['source_start']:m['source_end']]==m['source_text']
        prev=m['end']
    return r
negative="На чердаке стояла деревянная коробка. В ней лежали стеклянные бусины, медная пуговица и несколько пожелтевших открыток. Старый фонарь освещал покрытый пылью шкаф."
assert not check(negative)['matches']
boiler='В результате проведенного исследования были сделаны следующие выводы.'
assert not check(boiler,[dict(title='generic',url='https://example.test/generic',text=boiler)])['matches']
for s in sources:
    r=check(s['text']);assert r['counts']['borrowed']>0 and r['percent']['borrowed']>90
r=check(S,[sources[0],dict(sources[0],url='https://example.test/mirror')])
assert r['counts']['borrowed']==r['eligible'] and r['source_count']==1
altered="Экспериментальные лаборатории исследовали механическую характеристику композитных образцов при регулярных циклических нагрузках разной амплитуды. Измерения также подтвердили устойчивую зависимость между остаточной деформацией и температурой окружающей среды."
assert check(altered)['suspicions'] or check(altered)['matches']
paraphrase="При циклических нагрузках различной амплитуды лаборатория исследовала механические характеристики композитных образцов. Установлена зависимость остаточной деформации от температуры среды."
p=check(paraphrase)
assert p['suspicions'] or p['matches']
quote=check('«'+S+'» [1]\n\nБиблиография\n[1] https://example.test/ru')
assert quote['counts']['quoted']>0
assert check('«'+S+'»')['counts']['quoted']==0
assert check(S,[])['percent'] is None
repeat=I.inspect({'text':S+'\n\n'+S})
assert repeat['repeat_groups']>=1 and repeat['internal_repeats'][0]['occurrences']==2
assert check(S+'\n\n'+S)['counts']['borrowed']>0
assert not check(S+'\n\n'+S,[])['matches']
t=B.replace('разнастайнасць','разна-\\nстайнасць')
assert check(t)['counts']['borrowed']>0
# Long control with known body and real page offsets (40 logical pages, not PDF rendering).
chunks=[f'Раздел {i}. '+negative+' '+B+' '+S+' '+E+' '+(' '.join(f'наблюдение{i}номер{j}' for j in range(120))) for i in range(1,41)]
doc='\f'.join(chunks);blocks=[];pos=0
for i,ch in enumerate(chunks,1):blocks.append(dict(start=pos,end=pos+len(ch),page=i,kind='paragraph'));pos+=len(ch)+1
wins=W.windows(doc,32,blocks)
assert len({x['query'] for x in wins})==len(wins)
assert wins[0]['page']<=5 and wins[-1]['page']>=35,(wins[0],wins[-1])
assert W._language('беларускія даследчыкі і навуковыя працы')=='be'
start=time.perf_counter();long=check(doc,blocks=blocks);seconds=time.perf_counter()-start
assert len({m['page'] for m in long['matches']})==40, 'Long repeated known passage must be detected on every page'
assert long['counts']['borrowed']>0
print('PASS core known RU/BE/EN, negative, altered/paraphrase, quote, repeats, source dedup, offsets, percent invariants, known matches on all 40 pages')
print('CORE_BENCH '+json.dumps({'logical_pages':40,'words':len(doc.split()),'characters':len(doc),'sources':len(sources),'matches':len(long['matches']),'seconds':round(seconds,3),'windows':len(wins)}))
