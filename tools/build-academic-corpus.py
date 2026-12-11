"""Rebuild the redistributable CC BY 4.0 academic text snapshot from official PDFs."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unicodedata

LIC = "https://creativecommons.org/licenses/by/4.0/"
BGUIR = "Доклады БГУИР"
UMCS = "Studia Białorutenistyczne"
COLLECTIONS = {
    BGUIR: ("https://doklady.bsuir.by/jour/article/", "ru"),
    UMCS: ("https://journals.umcs.pl/sb/article/", "be"),
}
# Authorized article list, independently confirmed with publisher PDF and/or article page.
ARTICLES = [
    (BGUIR, "4344/2159", "10.35596/1729-7648-2026-24-2-69-78", "Аппаратная реализация двухслойной нейронной сети на базе FPGA: анализ эффективности применения функций активации ReLU и LeakyReLU", "О. Р. Субботенко, М. И. Вашкевич"),
    (BGUIR, "4373/2166", "10.35596/1729-7648-2026-24-3-36-43", "Оптические свойства композитов из полиметилметакрилата и полиэтилена с микронными частицами графитоподобного нитрида углерода", "С. Е. Максимов, В. Л. Шапошников, В. Е. Борисенко"),
    (BGUIR, "4398/2173", "10.35596/1729-7648-2026-24-4-5-15", "Комплексная электромагнитная защита элементов биосферы. Часть 1. Предпосылки", "В. И. Мордачев, А. С. Свистунов"),
    (UMCS, "17257/12252", "10.17951/sb.2024.18.73-92", "Нематэрыяльная культурная спадчына Беларусі і Польшчы ў асвятленні медыя – аналіз на прыкладзе абраду «Koniki» ў Давыд-Гарадку і «хаджэння з казой» на Куявіі", "Alena Leshkevich"),
    (UMCS, "19435/13396", "10.17951/sb.2025.19.41-59", "Рэпрэзентацыя смерці ў жывапісе Цэнтральнай, Паўночнай Еўропы і Беларусі канца XIX – пачатку XX стагоддзяў", "Ela Kalkouskaya"),
    (UMCS, "15279/11358", "10.17951/sb.2023.17.11-26", "Антрапалогія калабарацыі: вобраз дапаможнай паліцыі ва ўспамінах вяскоўцаў паўночнай Беларусі пра нацысцкую акупацыю 1941–1944 гг.", "Uladzimir Lobach"),
]
def get(url, dst):
    subprocess.run(["curl", "-fSsL", "--proto", "=https", "--proto-redir", "=https", "--max-time", "25", "--max-filesize", "5000000", "-o", dst, url], check=True)

def clean(raw, collection):
    # Discard metadata, visual page headers/watermark, reference list and notes where marked.
    pages=raw.split("\f")
    if collection==BGUIR:
        raw="\f".join(pages)
        raw=re.split(r"^\s*Введение\s*$",raw,maxsplit=1,flags=re.M)[1]
        raw=re.split(r"^\s*(?:Список литературы[^\n]*|References\s*)$",raw,maxsplit=1,flags=re.M|re.I)[0]
        raw=re.sub(r"^.*(?:Доклады БГУИР|Doklady BGUIR|V\. 24, No)[^\n]*\n","",raw,flags=re.M)
    else:
        raw="\f".join(pages)
        raw=re.split(r"^\s*Ключавыя словы:[^\n]*(?:\n[^\n]*?(?=\n\s*\n))?",raw,maxsplit=1,flags=re.M)[1]
        raw=re.split(r"^\s*(?:References[^\n]*|Bibliografia[^\n]*)$",raw,maxsplit=1,flags=re.M|re.I)[0]
        raw=re.sub(r"^.*(?:Pobrane z czasopisma|(?:Studia Białorutenistyczne|Belarusian Studies) \d+/20\d\d|Data: \d\d/\d\d/20\d\d)[^\n]*\n","",raw,flags=re.M)
        raw=re.sub(r"^\s*(?:CS|M|U)\s*$","\n",raw,flags=re.M)
    raw=re.sub(r"^.{0,90}\.{3}[ \t]{3,}\d{1,3}\s*$","",raw,flags=re.M)
    raw=re.sub(r"^\s*\d{1,3}(?:[ \t]{4,}[^\n]*)?\s*$","\n",raw,flags=re.M)
    raw=re.sub(r"^.*[\w.+-]+@[\w.-]+\.[a-z]{2,}.*$","",raw,flags=re.M|re.I)
    raw=re.sub(r"^\s*(?:рис(?:унок)?\.?|fig(?:ure)?\.?|таблица|table|малюнак|ілюстрацыя|rys\.)[ \t]*\d+[.: –—][^\n]*$","",raw,flags=re.M|re.I)
    raw=re.sub(r"^.*(?:Фота А\. Ляшкевіч|Fot\. [A-Z]|Фото [А-ЯЁ]\.).*\n","",raw,flags=re.M)
    raw=re.sub(r"^\s*„Krystyna Pawłowska[^\n]*\n(?:[^\n]*\n){0,4}?(?=\s*\n)","\n",raw,flags=re.M)
    # Third-party content may retain its own terms. Drop marked long quoted
    # transcriptions / extracts; retain ordinary short titles and terminology.
    for left,right in [('«','»'),('„','”'),('“','”'),('"','"')]:
        raw=re.sub(re.escape(left)+r"([^"+re.escape(left+right)+r"]{1,1600})"+re.escape(right),
                   lambda m:"\n\n" if len(m[1].split())>=8 else m[0],raw)

    raw=unicodedata.normalize("NFKC",raw).replace("\N{SOFT HYPHEN}","").replace("\f","\n\n")
    raw=re.sub(r"([а-яёўіА-ЯЁЎІA-Za-z])-\s*\n[ \t]*([а-яёўіA-Za-z])",r"\1\2",raw)
    return "\n\n".join(" ".join(part.split()) for part in re.split(r"\n[ \t]*\n",raw) if part.strip())

def build(cachedir):
    out=[]
    for source,path,doi,title,authors in ARTICLES:
        base,lang=COLLECTIONS[source]; article=path.split("/")[0]; view=base+"view/"+article; download=base+"download/"+path
        pdf=cachedir/(article+".pdf"); html=cachedir/(article+".html")
        if not pdf.exists():get(download,pdf)
        raw=subprocess.check_output(["pdftotext","-layout",pdf,"-"],encoding="utf-8")
        if source==BGUIR:
            if not html.exists():get(view,html)
            if not re.search(r'creativecommons\.org/licenses/by/4\.0/',html.read_text(),re.I):raise ValueError(f"No CC BY license: {view}")
            lic_evidence=view
        else:
            if not re.search(r'Licence:\s+CC BY 4\.0\b',raw,re.I):raise ValueError(f"No CC BY license: {download}")
            lic_evidence=download
        if doi not in raw:raise ValueError(f"Wrong PDF: {download}")
        text=clean(raw,source)
        if not 6000<=len(text)<=125000:raise ValueError(f"Bad extraction: {download}")
        out.append(dict(title=title,url=view,pdf_url=download,provider=source,lang=lang,doi=doi,authors=authors,license=LIC,license_evidence=lic_evidence,published=re.search(r"(?:19|20)\d{2}",doi).group(),text=text,sha256=hashlib.sha256(text.encode()).hexdigest()))
    return dict(schema=1,items=out)

if __name__=="__main__":
    with tempfile.TemporaryDirectory() as tmp:
        print(json.dumps(build(Path(sys.argv[1] if len(sys.argv)>1 else tmp)),ensure_ascii=False,separators=(",",":")))
