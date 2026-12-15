import fitz, json, math, re, base64
from pathlib import Path
from PIL import Image
from io import BytesIO
out=Path('examples/stage4')
r=json.loads(Path('/tmp/stage4-data.json').read_text())
def norm(s):return re.sub(r'\s+','',s).casefold().replace(',', '.')
def render(p, name, scale=1.5):
    pix=p.get_pixmap(matrix=fitz.Matrix(scale,scale),alpha=False)
    img=Image.frombytes('RGB',[pix.width,pix.height],pix.samples)
    img.save(out/name)
    thumb=img.copy();thumb.thumbnail((800,1050))
    buf=BytesIO();thumb.save(buf,format='JPEG',quality=74)
    data=base64.b64encode(buf.getvalue()).decode()
    for i in range(0,len(data),6000):print('STAGE4_IMG',name,i//6000,data[i:i+6000])
def validate(file, single=True):
    d=fitz.open(file)
    assert (len(d)==1 if single else len(d)>1), (file,len(d))
    for p in d:
        assert abs(p.rect.width-595.28)<.1 and abs(p.rect.height-841.89)<.1
        assert p.get_text().strip(), (file,'empty')
        assert not p.get_images(), (file,'raster image in vector report')
        # All drawn text within paper margins (footer included).
        for word in p.get_text('words'):
            x0,y0,x1,y1=word[:4]
            assert x0>=34 and x1<=562 and y0>=16 and y1<=839,(file,word)
        assert any('NotoSans' in str(x) for x in p.get_fonts()),(file,'missing embedded font')
    return d
brief=validate(out/'brief.pdf')
ext=validate(out/'extended.pdf',False)
text=brief[0].get_text()
assert 'ДЕМОНСТРАЦИОННЫЙ ПРИМЕР' in text
assert 'Отчёт о проверке документа' in text
assert 'Даследаванне прыродных экасістэм' in text
for k in ('words','chars_with_spaces','chars_without_spaces'):assert str(r[k]) in norm(text),(k,text)
for k in ('original','borrowed','quoted'):
    assert norm(str(r['percent'][k]).rstrip('0').rstrip('.') if isinstance(r['percent'][k],float) else str(r['percent'][k])) in norm(text)
assert str(r['ai_style']['index']) in norm(text)
exttext=' '.join(p.get_text() for p in ext)
detector=r['ai_style'].get('detector')
if detector:
    assert norm(detector['status']) in norm(text)
    assert norm(detector['status']) in norm(exttext)
    assert norm(detector['detail']) in norm(exttext)
    if detector.get('confidence'):
        assert norm(detector['confidence']) in norm(exttext)
    if detector.get('covered') and 'flaggedWords' in detector:
        assert norm(f"В отмеченных фрагментах {detector['flaggedWords']} из {detector['covered']}") in norm(exttext)
for item in (text,exttext):
    assert norm(f"Совпадений {len(r['matches'])}") in norm(item)
    if r['coverage'].get('local_indexed') is not None:
        assert norm(f"В индексах {r['coverage']['local_indexed']}") in norm(item)
assert 'крыніца' in exttext.casefold() or 'Крыніца' in exttext or 'экасістэмы' in exttext
assert any(l.get('uri','').startswith('https://doklady.bsuir.by/') for p in ext for l in p.get_links()),'No clickable confirmed source'
for name in ['actual','long','negative','large','partial']:
    p=Path('/tmp/stage4-'+name+'.pdf')
    if p.exists():validate(p)
validate('/tmp/stage4-actual-extended.pdf',False)
if Path('/tmp/stage4-large.pdf').exists():assert '30' in validate('/tmp/stage4-large.pdf')[0].get_text()
if Path('/tmp/stage4-partial.pdf').exists():
    p=validate('/tmp/stage4-partial.pdf')[0].get_text()
    assert 'Внешний поиск выборочный' in p and re.search(r'\d,\d\s*%',p)
render(brief[0],'brief-render.png')
for i in range(len(ext)):render(ext[i],f'extended-page-{i+1}.png')
for name in ['results-desktop.png','results-mobile.png']:
    img=Image.open(out/name).convert('RGB');img.thumbnail((1050,1300));b=BytesIO();img.save(b,format='JPEG',quality=76);s=base64.b64encode(b.getvalue()).decode()
    for i in range(0,len(s),6000):print('STAGE4_IMG',name,i//6000,s[i:i+6000])
print('PASS PDF extraction, embedded fonts, A4, exact summary statistics, all page margins, non-raster, clickable source links; extended pages',len(ext))
