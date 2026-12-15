"""Populate a bounded cache of whole Wikipedia text records from the HF viewer."""
import argparse, json, time, urllib.request
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument('cache', type=Path)
p.add_argument('--batches',type=int,choices=range(1,21),default=16)
a=p.parse_args()
a.cache.mkdir(exist_ok=True,parents=True)
for k in range(a.batches):
    for lang in ('be','ru'):
        offset=500+(k*1300 if lang=='be' else k*3500)
        dest=a.cache/f'{lang}-{offset:06}.json'
        if dest.exists():continue
        url=('https://datasets-server.huggingface.co/rows?dataset=wikimedia%2Fwikipedia'
             f'&config=20231101.{lang}&split=train&offset={offset}&length=100')
        time.sleep(1.1)
        try:
            q=urllib.request.Request(url,headers={'User-Agent':'Origentis/5.0 (https://github.com/energoplay/origentis)'})
            with urllib.request.urlopen(q,timeout=20) as res:
                data=res.read(6000001)
            assert len(data)<=6000000
            records=json.loads(data)['rows']
            assert records and records[0]['row_idx']==offset
            dest.write_bytes(data)
            print(dest,len(data),flush=True)
        except urllib.error.HTTPError as error:
            if error.code==429:raise
            print(dest,error)
