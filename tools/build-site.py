"""Assemble the static Pages runtime from the Git index into a new directory."""
from pathlib import Path
import subprocess
import sys
import hashlib

dest = Path(sys.argv[1]).resolve()
dest.mkdir(parents=True, exist_ok=False)
paths = subprocess.check_output(['git', 'ls-files', '-z']).decode().split('\0')
hashes = []
for name in sorted(filter(None, paths)):
    p = Path(name)
    if p.parts[0] not in ('academic','vendor','library') and (len(p.parts)>1 or name.startswith('.git')):
        continue
    target = dest / p
    target.parent.mkdir(parents=True,exist_ok=True)
    data = subprocess.check_output(['git','show',':'+name])
    target.write_bytes(data)
    hashes.append(hashlib.sha256(data).hexdigest()+'  '+name)
for name in ('index.html','analysis-worker.js','ai-model.js','match.txt','pyodide.asm.wasm','report.js'):
    if not (dest/name).is_file():
        raise SystemExit('Missing '+name)
(dest/'runtime.sha256').write_text('\n'.join(hashes)+'\n')
print(len(hashes),'files in',dest)
