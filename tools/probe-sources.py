"""Public sample queries only. Check status and CORS headers without credentials."""
import concurrent.futures, urllib.request, urllib.error
from urllib.parse import urlencode

urls = {lang+'.'+site:'https://'+lang+'.'+site+'.org/w/api.php?'+urlencode(dict(action='query',format='json',formatversion=2,origin='*',generator='search',gsrsearch=phrase,gsrnamespace=0,gsrlimit=1,prop='extracts|info',explaintext=1,exsectionformat='plain',inprop='url',redirects=1,maxlag=5))
        for site in ('wikipedia','wikisource') for lang,phrase in [('ru','Минск'),('be','Мінск'),('en','Minsk')]}
urls.update({
    'openalex':'https://api.openalex.org/works?search=Minsk&per_page=1',
    'crossref':'https://api.crossref.org/works/10.1038/nature12373',
    'semantic':'https://api.semanticscholar.org/graph/v1/paper/search?query=Minsk&limit=1',
    'core':'https://api.core.ac.uk/v3/search/works?q=Minsk&limit=1',
    'doaj':'https://doaj.org/api/search/articles/Minsk?pageSize=1',
    'arxiv':'https://export.arxiv.org/api/query?search_query=all:Minsk&max_results=1',
    'pmc':'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pmc&term=Minsk&retmode=json&retmax=2',
    'europe':'https://www.ebi.ac.uk/europepmc/webservices/rest/PMC7602790/fullTextXML',
    'rfc':'https://www.rfc-editor.org/rfc/rfc9110.txt',
    'gutenberg':'https://www.gutenberg.org/cache/epub/1342/pg1342.txt',
    'bsu':'https://elib.bsu.by/',
    'nlib':'https://www.nlb.by/',
    'edu':'https://adu.by/',
})

def probe(pair):
    name,url=pair
    try:
        req=urllib.request.Request(url,headers={'Origin':'https://energoplay.github.io','User-Agent':'Origentis/4.0 (https://github.com/energoplay/origentis)'})
        try:
            r=urllib.request.urlopen(req,timeout=10)
        except urllib.error.HTTPError as e:
            r=e
        with r:
            return (name,r.status,r.headers.get('Access-Control-Allow-Origin','-'),r.headers.get('Content-Type','-'),len(r.read(1800001)))
    except Exception as e:
        return (name,str(e))
if __name__=='__main__':
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        for record in pool.map(probe,urls.items()):
            print(*record)
