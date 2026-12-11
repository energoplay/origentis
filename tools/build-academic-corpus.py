"""Rebuild the redistributable CC BY 4.0 academic text snapshot from official PDFs."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile
import unicodedata

LIC = "https://creativecommons.org/licenses/by/4.0/"
BGUIR = "Доклады БГУИР"
UMCS = "Studia Białorutenistyczne"
BNTU = "Наука и техника (БНТУ)"
BSU = "Репозиторий БГУ"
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

# source, item ID, publisher PDF path, DOI of the supplied text, title, authors, year, version
EXPANSION = [
    (BNTU, "2953", "2953/2447", "10.21122/2227-1031-2026-25-3-193-202", "Методика расчета состава конструкционно-теплоизоляционного цементного газобетона для сборного и монолитного строительства", "Ю. Д. Самуйлов, Э. И. Батяновский", "2026", "published"),
    (BNTU, "2960", "2960/2454", "10.21122/2227-1031-2026-25-3-232-238", "К вопросу о целесообразности мобильных станций технического обслуживания автомобилей", "И. С. Нестеренко", "2026", "published"),
    (BNTU, "2961", "2961/2455", "10.21122/2227-1031-2026-25-3-239-245", "Определение остаточного ресурса автомобильных агрегатов по результатам виброакустического анализа", "В. П. Иванов, В. А. Зеньков", "2026", "published"),
    (BNTU, "2964", "2964/2458", "10.21122/2227-1031-2026-25-3-262-270", "Модель стратегической адаптации цепочек поставок и рекомендации по их развитию и адаптации в условиях экономической неопределенности", "П. Д. Капский, О. Н. Ларин, М. К. Жудро", "2026", "published"),
    (BSU, "338808", "338808/1/7.pdf", "10.1016/j.nxmate.2025.101081", "Carrier transport and induced magnetism in nanostructured carbon-based material manufactured by PECVD method", "A. A. Kharchanka, A. K. Fedotov, J. A. Fedotova", "2025", "published"),
    (BSU, "305186", "305186/1/6044fceb-40fe-4d86-a518-736ef382547a.pdf", "10.21203/rs.3.rs-2237571/v1", "Effects of native and particulate polyphenols on DNA damage and cell viability after UV-C exposure", "Alla I. Potapovich, Tatyana V. Kostyuk, Olga V. Ishutina, Tatsiana G. Shutava, Vladimir A. Kostyuk", "2022", "preprint"),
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

def clean_expansion(raw, source):
    start=r"^[ \t]*Введение[ \t]*$" if source==BNTU else r"^[ \t]*(?:1\.[ \t]*)?Introduction[ \t]*$"
    end=r"^[ \t]*(?:Литература|Список литературы|References|Acknowledg(?:e)?ments|CRediT[^\n]*|Funding)[ \t]*$"
    main=re.split(start,raw,maxsplit=1,flags=re.M|re.I)
    if len(main)!=2:raise ValueError("Body missing")
    cutoff=re.split(end,main[1],maxsplit=1,flags=re.M|re.I)
    if len(cutoff)!=2:raise ValueError("End of body unclear")
    raw=unicodedata.normalize("NFKC",cutoff[0]).replace("\N{SOFT HYPHEN}","").replace("\f","\n\n")
    # Strip publisher running headers and caption material. Close-reading proof
    # remains at the canonical publisher/repository link and version DOI.
    skip=re.compile(r"^(?:(?:Figure|Fig\.?|Рис(?:унок)?\.?|Таблица|Table)\s*\d+(?:\b|[.:])|Page \d+/\d+|Наука (?:и )?техника|Science and Technique\.|Next Materials \d+|A\.\s*A\. Kharchanka et al\.|(?:Transport|Economy in Industry|Civil and Industrial Engineering|Строительство|Транспорт|Экономика промышленности)$|\d{1,4}$)",re.I)
    lines=[]
    for row in raw.splitlines():
        t=row.strip()
        if skip.search(t) or re.search(r"[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:https?://)?orcid\.org/|(?:Факс|Fax|Тел\.|Tel\.)[ :]",t,re.I):
            lines.append("")
        elif re.search(r"For interpretation of the references to color|reprinted with permission|reproduced with permission|адаптировано с разрешения",t,re.I):
            lines.append("")
        else:
            lines.append(t)
    raw="\n".join(lines)
    for left,right in [('«','»'),('„','”'),('“','”'),('"','"')]:
        raw=re.sub(re.escape(left)+r"([^"+re.escape(left+right)+r"]{1,1600})"+re.escape(right),
                   lambda m:"\n\n" if len(m[1].split())>=8 else m[0],raw)
    raw=re.sub(r"([а-яёўіА-ЯЁЎІA-Za-z])-\n([а-яёўіA-Za-z])",r"\1\2",raw)
    # Raw PDF reading order keeps columns intact; page fragments with no
    # paragraph boundaries are split into adjacent sentence pairs for evidence.
    joined=[" ".join(part.split()) for part in re.split(r"\n{2,}",raw) if part.strip()]
    out=[]
    for part in joined:
        sentences=re.split(r"(?<=[.!?]) (?=[A-ZА-ЯЁЎІ])",part)
        out.extend(" ".join(sentences[i:i+2]) for i in range(0,len(sentences),2))
    return "\n\n".join(out)

def verified_prefix(existing):
    if existing is None:return None
    data=json.loads(existing.read_text())
    by_doi={item["doi"]:item for item in data["items"]}
    result=[]
    for provider,path,doi,title,authors in ARTICLES:
        item=by_doi[doi]
        expected_view=COLLECTIONS[provider][0]+"view/"+path.split("/")[0]
        if item["url"]!=expected_view or item["license"]!=LIC or item["title"]!=title or item["authors"]!=authors or item["provider"]!=provider or hashlib.sha256(item["text"].encode()).hexdigest()!=item["sha256"]:
            raise ValueError(f"Unverified prior entry: {doi}")
        result.append(item)
    return dict(schema=1,items=result)

def expand(data,cachedir):
    for source,article,path,doi,title,authors,year,version in EXPANSION:
        if source==BNTU:
            base="https://sat.bntu.by/jour/article/"
            view=base+"view/"+article; download=base+"download/"+path; lang="ru"
        else:
            base="https://elib.bsu.by/"
            view=base+"handle/123456789/"+article; download=base+"bitstream/123456789/"+path; lang="en"
        pdf=cachedir/(article+".pdf"); html=cachedir/(article+".html")
        if not html.exists():get(view,html)
        meta=html.read_text()
        if not pdf.exists():get(download,pdf)
        raw=subprocess.check_output(["pdftotext","-raw",pdf,"-"],encoding="utf-8")
        if source==BNTU:
            if doi not in meta or not re.search(r'rel="license"[^>]+https?://creativecommons\.org/licenses/by/4\.0/',meta,re.I):
                raise ValueError(f"No article-specific CC BY 4.0: {view}")
            lic_evidence=view
        else:
            # The repository item and actual copy must both permit reuse.
            # Research Square preprints have their own DOI distinct from final articles.
            if not re.search(r'name="DC\.rights"\s+content="CC BY 4\.0"',meta,re.I) or not re.search(r'creativecommons\.org/licenses/by/4\.0/|Creative Commons Attribution 4\.0 International License',raw,re.I):
                raise ValueError(f"No CC BY 4.0 on catalog and PDF: {view}")
            lic_evidence=view
        if doi.casefold() not in raw.casefold():raise ValueError(f"Wrong PDF: {download}")
        text=clean_expansion(raw,source)
        if not 6000<=len(text)<=125000:raise ValueError(f"Bad extraction: {download}")
        data["items"].append(dict(title=title,url=view,pdf_url=download,provider=source,lang=lang,doi=doi,authors=authors,license=LIC,license_evidence=lic_evidence,published=year,version=version,text=text,sha256=hashlib.sha256(text.encode()).hexdigest()))
    return data

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("cache", type=Path, nargs="?")
    cli.add_argument("--prior-snapshot", type=Path, help="Reuse only the six prior CC BY texts with unchanged DOI inventory and text hash.")
    args=cli.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        cache=args.cache or Path(tmp)
        data=verified_prefix(args.prior_snapshot) or build(cache)
        print(json.dumps(expand(data,cache),ensure_ascii=False,separators=(",",":")))
