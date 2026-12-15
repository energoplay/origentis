"""Rebuild a deterministic Wikipedia snapshot from the local cache, without network."""
import hashlib, gzip, json, re, sys, struct, unicodedata, urllib.parse
from pathlib import Path
from collections import defaultdict

cache, dest = map(Path,sys.argv[1:3])
dest.mkdir(exist_ok=True,parents=True)
manifest={'version':1,'dataset':'wikimedia/wikipedia','snapshot':'20231101','languages':{}}
def encode(data):
    return json.dumps(data,ensure_ascii=False,separators=(',',':')).encode()
def digest(data):
    return hashlib.sha256(data).hexdigest()
def normalize(s):
    return re.findall('[a-zа-яёўі0-9]+',unicodedata.normalize('NFKC', s).lower().replace('ё','е').replace('\u0301',''))
def fingerprints(tokens):
    ring=[]
    for i in range(len(tokens)-2):
        f=2166136261
        for char in ' '.join(tokens[i:i+3]):
            f=((f^ord(char))*16777619)&0xffffffff
        ring=(ring+[f])[-7:]
        if len(ring)==7:yield min(ring)
def save(data):
    packed=gzip.compress(data,compresslevel=7,mtime=0)
    if len(packed)>490000 or len(data)>2000000:raise ValueError('oversize shard')
    sha=digest(packed)
    (dest/(sha+'.bin')).write_bytes(packed)
    return dict(sha=sha,bytes=len(packed),raw=len(data))
def signature(text):
    return digest(' '.join(normalize(text)).encode())
legacy=json.loads(Path('public-corpus.json').read_text())['items']
seen={signature(x['text']) for x in legacy}
for lang in ['be','ru']:
    titles={x['title'] for x in legacy if x['url'].startswith('https://'+lang+'.')}
    works=[]
    for path in sorted(cache.glob(lang+'-*.json')):
        for rec in json.loads(path.read_bytes())['rows']:
            if rec['truncated_cells']:continue
            row=rec['row']
            title,text,url=row['title'],row['text'],row['url']
            if title in titles or re.search(r'\((значения|значэнні)\)',title):continue
            if not url.startswith('https://'+lang+'.wikipedia.org/wiki/'):continue
            if not 680<=len(text)<=12500 or len(re.findall('[а-яёіў]',text))<len(text)*.47:continue
            if len(set(normalize(text)))<55 or signature(text) in seen:continue
            titles.add(title)
            seen.add(signature(text))
            works.append(dict(title=title,url=url,id=row['id'],lang=lang,offset=rec['row_idx'],
                  authors='Wikipedia contributors',snapshot='20231101',published=None,
                  license='https://creativecommons.org/licenses/by-sa/3.0/',
                  completeness='whole extracted article in source dataset',sha256=digest(text.encode()),text=text))
    # Cap bytes and preserve first-seen IDs as the cache grows.
    selected=[]
    used=0
    for w in works:
        size=len(encode(w))
        if used+size>4500000 or len(selected)>=800:continue
        selected.append(w)
        used+=size
    if not selected:raise ValueError('empty cache')
    index=defaultdict(list)
    table=dict(count=len(selected),characters=sum(len(w['text']) for w in selected),shards=[],indexes=[])
    manifest['languages'][lang]=table
    batch=[]
    size=0
    for doc,w in enumerate(selected):
        if size+len(encode(w))>850000:
            table['shards'].append(dict(**save(encode(batch)),first=doc-len(batch),count=len(batch)))
            batch=[]
            size=0
        batch.append(w)
        size+=len(encode(w))+1
        for fp in set(fingerprints(normalize(w['text']))):index[fp].append(doc)
    table['shards'].append(dict(**save(encode(batch)),first=len(selected)-len(batch),count=len(batch)))
    # Ignore stock phrases shared by more than ten documents.
    packed=b''.join(struct.pack('<IH',h,doc) for h,ids in sorted(index.items()) if len(ids)<=10 for doc in ids)
    table['indexes']=[save(packed[i:i+450000]) for i in range(0,len(packed),450000)]
    print(lang,len(works),len(selected),table['characters'],len(packed))
files=[x for table in manifest['languages'].values() for x in table['indexes']+table['shards']]
print('Bytes',sum(x['bytes'] for x in files))
if sum(x['bytes'] for x in files)>5800000:raise ValueError('budget exceeded')
(dest/'manifest.json').write_bytes(encode(manifest))
