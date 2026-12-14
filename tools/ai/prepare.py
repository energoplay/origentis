"""Pipe to node tools/ai/encode.cjs, in the untracked dataset directory."""
import pandas as pd
import json
for split in ('train','validation'):
    for row in pd.read_parquet(split+'.parquet').itertuples():
        if len(row.text)<120: continue
        if row.label=='Human':
            part=2 if split=='validation' else int(row.id%5==1)
        elif row.label=='ruGPT3-Small' and split=='train': part=0
        elif row.label=='ruGPT3-Medium' and split=='train': part=1
        elif row.label=='ruGPT3-Large' and split=='validation': part=2
        else: continue
        print(json.dumps([row.text,'ru',part,int(row.label!='Human'),row.label,'CoAT'],ensure_ascii=True))
for file in ['valid.csv','mage.csv']:
    for row in pd.read_csv(file).itertuples():
        src=row.src
        domain=src.split('_machine')[0].split('_human')[0]
        part=2 if domain in ('sci_gen','cmv','xsum','eli5') else int(domain in ('wp','tldr'))
        if (part==2)!=(file=='mage.csv'): continue
        gen=src.split('_machine_')[1].split('_',1)[1] if '_machine_' in src else 'Human'
        if gen!='Human' and part!=(2 if gen.startswith(('gpt-','text-')) else int(gen.startswith(('opt','flan')))): continue
        assert (gen=='Human')==(row.label==1)
        print(json.dumps([row.text,'en',part,int(gen!='Human'),gen,domain],ensure_ascii=True))
