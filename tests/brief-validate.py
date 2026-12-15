import fitz, json, re, base64, itertools
from pathlib import Path
from PIL import Image
from io import BytesIO
out=Path('examples/brief-v2')
def norm(s):return re.sub(r'\s+','',s).casefold().replace(',', '.')
def n(v):return norm(format(v,'.12g'))
for name in ['ordinary','many-sources','partial']:
    r=json.loads(Path('/tmp/brief-'+name+'.json').read_text())
    d=fitz.open(out/(name+'.pdf'))
    assert len(d)==1
    p=d[0]
    assert abs(p.rect.width-595.28)<.1 and abs(p.rect.height-841.89)<.1
    assert not p.get_images() and any('NotoSans' in str(x) for x in p.get_fonts())
    text=p.get_text()
    assert 'ДЕМОНСТРАЦИОННЫЙ ПРИМЕР' in text and 'Отчёт о проверке документа' in text
    assert r['id'] in text
    for k in ('words','chars_with_spaces','chars_without_spaces'):
        assert n(r[k]) in norm(text),(name,k)
    if r['percent']:
        for k in ('original','borrowed','quoted'):
            assert f"{r['percent'][k]:.1f}%" in norm(text),(name,k)
    else:
        assert 'Общий процент недоступен' in text
        assert n(r['observed_borrowed'])+'%' in norm(text)
    detector=r['ai_style'].get('detector')
    if detector:
        assert norm(detector.get('level',detector['status'])) in norm(text)
        if detector.get('confidence'):
            assert norm(detector['confidence']) in norm(text)
    assert norm(f"Совпадений {len(r['matches'])}") in norm(text)
    if r['coverage'].get('local_indexed') is not None:
        assert norm(f"В индексах {r['coverage']['local_indexed']}") in norm(text)
    if r['ai_style'].get('index') is not None:
        assert n(r['ai_style']['index'])+'/100' in norm(text)
    words=p.get_text('words')
    for w in words:
        x0,y0,x1,y1=w[:4]
        assert x0>=34 and x1<=562 and y0>=16 and y1<=839,(name,w)
    # Reject materially overlapping glyph word boxes (adjacent ascender/descender
    # boxes may touch slightly despite distinct ink).
    for a,b in itertools.combinations(words,2):
        i=fitz.Rect(a[:4])&fitz.Rect(b[:4])
        if i.is_empty:continue
        smallest=min(fitz.Rect(a[:4]).get_area(),fitz.Rect(b[:4]).get_area())
        assert not smallest or i.get_area()/smallest<.25,(name,a,b)
    if name=='ordinary':assert 'Даследаванне прыродных экасістэм' in text
    if name=='many-sources':
        assert 'Даследаванне прыродных экасістэм' in text
        assert 'Ещё' in text
    for gray in [False,True]:
        pix=p.get_pixmap(matrix=fitz.Matrix(1.6,1.6),colorspace=fitz.csGRAY if gray else fitz.csRGB,alpha=False)
        img=Image.frombytes('L' if gray else 'RGB',[pix.width,pix.height],pix.samples)
        img.save(out/(name+('-gray' if gray else '')+'.png'))
        if not gray or name=='ordinary':
            img.thumbnail((800,1130))
            buf=BytesIO();img.save(buf,format='JPEG',quality=78)
            data=base64.b64encode(buf.getvalue()).decode()
            for i in range(0,len(data),6000):print('BRIEF_IMG',name+('-gray' if gray else ''),i//6000,data[i:i+6000])
    print('PASS',name,'A4, text, real statistics, margins, no overlaps, embedded fonts, size', (out/(name+'.pdf')).stat().st_size)
