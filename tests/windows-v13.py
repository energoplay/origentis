import unittest
from importlib.machinery import SourceFileLoader
w=SourceFileLoader('windows', 'windows.txt').load_module()

class WindowTests(unittest.TestCase):
    def test_stratified_pages_without_crossing(self):
        chunks=[' '.join(f'словоряд{p}часть{n}' for n in range(32)) for p in range(1,41)]
        doc='\n\n'.join(chunks)
        blocks=[]
        pos=0
        for page,s in enumerate(chunks,1):
            blocks.append(dict(start=pos,end=pos+len(s),page=page))
            pos+=len(s)+2
        sampled=w.windows(doc,32,blocks)
        self.assertEqual(len(sampled),32)
        self.assertEqual(len(set(x['page'] for x in sampled)),32)
        self.assertEqual(sampled[0]['page'],1)
        self.assertEqual(sampled[-1]['page'],40)
        self.assertTrue(all(blocks[x['page']-1]['start']<=x['start']<x['end']<=blocks[x['page']-1]['end'] for x in sampled))

    def test_short_pages_and_half_budget(self):
        chunks=['Рэдкая птушка спявала каля старога млына','Старинные заметки открывают эпоху зимних путешествий','The sculpture illuminated delicate patterns at noon','Тонкий лёд покрывал продолговатый лесной пруд']
        doc='\n\n'.join(chunks); blocks=[]; pos=0
        for page,s in enumerate(chunks,1):
            blocks.append(dict(start=pos,end=pos+len(s),page=page))
            pos+=len(s)+2
        sampled=w.windows(doc,32,blocks)
        self.assertTrue(sampled)
        self.assertLessEqual(sum(len(x['query'].split()) for x in sampled),len(doc.split())//2)
        self.assertLessEqual(max(map(lambda x:len(x['query'].split()),sampled)),8)

    def test_email_phone_url_context_not_sent(self):
        safe=' '.join(f'уникальноестроковоеслово{k}' for k in range(32))
        text='проверка John Doe имя и идентификатор alice@sample.test номер телефона 291-234-567 или ссылка https://example.test/secret\n\n'+safe
        sampled=w.windows(text,24)
        self.assertTrue(sampled)
        self.assertFalse(any('alice' in x['query'] or 'secret' in x['query'] or '291' in x['query'] for x in sampled))

if __name__=='__main__': unittest.main()
