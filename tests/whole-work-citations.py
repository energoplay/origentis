"""Regression cases for PDF line wrapping and conservative bibliography interpretation."""
from importlib.machinery import SourceFileLoader
M=SourceFileLoader('whole_citation_match','match.txt').load_module()
src={
 'title':'Control article',
 'url':'https://example.test/article/510',
 'doi':'10.9876/control.510',
 'text':'The maintenance engineer found an overlooked junction underneath the powered platform. Foreign particles had accumulated inside the optical scanner port.'
}
other='https://example.test/article/600'
solid=src['text']
wrapped=solid.replace('overlooked junction','overlooked\njunction')
def analyze(quote,tail,*,tagged=False):
 p='The report quotes the evidence below.\n\n«'+quote+'»'+tail
 d={'text':p}
 if tagged:
  start=p.index('[1] Control article')
  d['blocks']=[dict(start=0,end=start,kind='paragraph',page=1),dict(start=start,end=len(p),kind='bibliography_candidate',page=2)]
 return M.analyze(d,[src],mode='standard')['matches']
def confirms(matches):
 assert matches,'expected exact match'
 return matches[0]['kind']
assert confirms(analyze(wrapped,'\n[1]\n\nБиблиография\n[1] Control article\n'+src['url']))=='quoted'
assert confirms(analyze(wrapped,' [1]\n\nБиблиография\n[1] Control article\n'+src['url'],tagged=True))=='quoted'
assert confirms(analyze(wrapped,' [1]\n\nMethods\n[1] Control article\n'+src['url']))=='borrowed'
assert confirms(analyze(wrapped,' [1]\n\nБиблиография проекта\n[1] Control article\n'+src['url']))=='borrowed'
assert confirms(analyze(wrapped,' [1]\n\nБиблиография\n[1] Control article\n'+other+'\nПриложение 1\n'+src['url']))=='borrowed'
assert confirms(analyze(wrapped,' [1]\n\nБиблиография\n[1] Control article\n'+other))=='borrowed'
assert confirms(analyze(wrapped,' [1]\n\nБиблиография\n[2] Control article\n'+src['url']))=='borrowed'
assert confirms(analyze(solid,'\n\n[1]\n\nBibliography\n[1] Control article\n'+src['url']))=='borrowed'
assert confirms(analyze(solid,'\n[1] Unrelated numbered text\n\nBibliography\n[1] '+src['url']))=='borrowed'
assert confirms(analyze(solid,'\n[1].\n\nBibliography\n[1] '+src['url']))=='quoted'
assert confirms(analyze(wrapped,' [1]\n\nЛітаратура\n[1] Control article\nDOI:10.9876/control.510'))=='quoted'
assert all(m['kind']!='quoted' for m in analyze(wrapped.replace('\n','\n\n'),' [1]\n\nBibliography\n[1] '+src['url']))
assert confirms(analyze(solid,' ('+src['url']+')'))=='quoted'
assert confirms(analyze(solid,' DOI:10.9876/control.510'))=='quoted'
assert confirms(analyze(solid,' '+other+'\nДалее ещё один URL '+src['url']))=='borrowed'
assert confirms(analyze(solid,' '+other+' и другой URL '+src['url']))=='borrowed'
print('PASS: wrapped quotes and wrapped DOI/URL entries; generic lists, unrelated headings and appendix links rejected')
