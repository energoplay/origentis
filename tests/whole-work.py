"""Known-answer whole documents backed by the pinned CC-BY academic corpus."""
import argparse
from dataclasses import dataclass
from importlib.machinery import SourceFileLoader
import json
from pathlib import Path
import re
import tempfile
import time
import unicodedata

from docx import Document
from docx.shared import Mm, Pt
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

ROOT = Path(__file__).resolve().parents[1]
PINNED_IDS = (
    "https://doklady.bsuir.by/jour/article/view/4344",
    "https://doklady.bsuir.by/jour/article/view/4373",
    "https://doklady.bsuir.by/jour/article/view/4398",
    "https://journals.umcs.pl/sb/article/view/17257",
    "https://journals.umcs.pl/sb/article/view/19435",
    "https://journals.umcs.pl/sb/article/view/15279",
)
paper_map = {p["url"]: p for p in json.loads((ROOT / "academic-corpus.json").read_text(encoding="utf-8"))["items"]}
PAPERS = [paper_map[uri] for uri in PINNED_IDS]
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
EXTRACT = SourceFileLoader("whole_work_extract", str(ROOT / "extract.txt")).load_module()
MATCH = SourceFileLoader("whole_work_match", str(ROOT / "match.txt")).load_module()


@dataclass(frozen=True)
class Row:
    text: str
    role: str = "body"
    source: int | None = None
    kind: str | None = None
    span: tuple[int, int] | None = None


def clean(text):
    return " ".join(
        "".join(ch for ch in unicodedata.normalize("NFC", text)
                if unicodedata.category(ch) != "Cf").split()
    )


def stock():
    result = []
    for article in PAPERS:
        selected = []
        for raw in article["text"].splitlines():
            norm = clean(raw)
            if len(norm)<160:
                continue
            sentences=re.split(r"(?<=[.!?]) +(?=[А-ЯЁЎІA-Z«“])",norm)
            i=0
            while i<len(sentences):
                span=sentences[i]
                i+=1
                while i<len(sentences) and len(span)<220 and len(span)+len(sentences[i])<680:
                    span+=" "+sentences[i]
                    i+=1
                if (165 <= len(span) <= 680 and len(span.split()) >= 24
                    and not re.search(r'[«»“”"]|https?://|[^\u0020-\u024f\u0300-\u052f\u2000-\u22ff]', span)
                    and span[-1] in ".!?" and len(re.findall(r"\w+",span))>=24):
                    selected.append(span)
        assert len(selected) >= 4, article["title"]
        result.append(selected)
    return result


# Authored filler only; topic switches intentionally mimic a review chapter.
SUBJECTS = (
    "критерии включения публикаций", "записи о ходе просмотра источников",
    "условия повторной проверки", "правила ведения рабочего журнала",
    "ограничения сравнительной выборки", "порядок независимой вычитки",
    "неопределённость выводов", "ошибки оформления ссылок",
)
OBJECTS = (
    "в отдельную карточку для проверки", "в итоговую ведомость перед чтением",
    "в рабочий список вместе с датой", "в закрытый черновик до согласования",
    "в перечень уточнений на следующую встречу", "в общую форму без сведений об авторах",
)
TEMPLATES = (
    "В подразделе {i} мы обсуждаем {s}. Каждый спорный вывод попал {o}. При следующем чтении мы отделим наблюдение от интерпретации и объясним, почему выбрали именно его. Этот порядок позволяет вернуться к материалу после долгой паузы и не путать промежуточный вопрос с окончательным выводом.",
    "В ходе подготовки раздела {i} команда уточнила {s}. Результаты перенесли {o}. Любое промежуточное решение сначала проверял один участник, а затем независимо просматривал второй. При несовпадении оценок оба объясняли критерий решения, прежде чем сохранять общую запись.",
    "Для раздела {i} важно явно зафиксировать {s}. Комментарии внесены {o}. Постепенно стали заметны различия между заметками, у которых есть проверяемая опора, и размышлениями, которые предстоит уточнить. В тексте эти две категории отделены друг от друга.",
    "В контрольном разделе {i} мы выделили {s}. Все оговорки внесены {o}. Здесь не предполагается, что совпадение двух наблюдений автоматически подтверждает гипотезу. Результат обсуждается вместе с ограничениями, которые могли изменить его направление и практическое значение.",
)


def authored(i, j):
    return Row(TEMPLATES[(i + j) % len(TEMPLATES)].format(i=i, s=SUBJECTS[(i + 2*j) % len(SUBJECTS)], o=OBJECTS[(2*i + j) % len(OBJECTS)]))


def sheet(i):
    return [Row(f"Раздел {i:02} · Анализ материала", "heading"), *(authored(i,j) for j in range(5))]


def borrowed(src, text, *, citation=None, actual_quote=False, role="body"):
    # Role labels and superscripts are not part of the gold borrowed span.
    if citation is not None:
        rendered = "«"+text+"» ["+str(citation)+"]"
        return Row(rendered,role,src,"quoted" if actual_quote else "borrowed",(1,1+len(text)))
    return Row(text,role,src,"borrowed",(0,len(text)))


def fixtures():
    paras = stock()
    cases=[]
    pages=[sheet(i+1) for i in range(5)]
    cases.append(("negative",pages))
    # Sparse borrowing at the beginning, halfway point, and near the end.
    pages=[sheet(i+1) for i in range(24)]
    for p,s in [(1,0),(11,4),(22,3)]:
        pages[p].insert(3,borrowed(s,paras[s][len(paras[s])//2]))
    cases.append(("sparse-24",pages))
    # A long manuscript with complete paragraphs from six academic articles.
    pages=[sheet(i+1) for i in range(12)]
    for p, s in enumerate(i%len(PAPERS) for i in range(len(pages))):
        start=(len(paras[s])*p)//len(pages)
        pages[p][2:4] = [borrowed(s,paras[s][j % len(paras[s])]) for j in range(start,start+2)]
    cases.append(("six-source-mosaic",pages))
    # Exact same content with and without a correct bibliographic link.
    for expected in [True,False]:
        pages=[sheet(i+1) for i in range(8)]
        cites=[(0,0),(2,3),(4,1),(6,4)]
        for idx,(page,source) in enumerate(cites,1):
            cite_number=idx if expected else idx%len(cites)+1
            pages[page].insert(2,borrowed(source,paras[source][1],citation=cite_number,actual_quote=expected))
        tail=[Row("Библиография","heading")]
        for n,(_,source) in enumerate(cites,1):
            tail.append(Row(f"[{n}] {PAPERS[source]['title']} {PAPERS[source]['url']}", "reference"))
        pages.append(tail)
        cases.append(("valid-citations" if expected else "wrong-citations",pages))
    # Very high direct-copy percentage, plus actual DOCX tables (body prose in cells).
    pages=[]
    for i,start in enumerate(range(0,min(20,len(paras[1])),3)):
        group=paras[1][start:start+3]
        pages.append([Row(f"Таблица {i+1:02} · Сводка материалов","heading"),*(borrowed(1,t,role="table") for t in group)])
    cases.append(("tabular-heavy",pages))
    return cases


def wrap(text, maxw):
    lines=[]
    line=""
    for word in text.split():
        trial=(line+" "+word).strip()
        if line and pdfmetrics.stringWidth(trial,"FixtureSans",10)>maxw:
            lines.append(line)
            line=word
        else:
            line=trial
    return lines+[line] if line else lines


def render(pages, root, name):
    """DOCX uses page breaks and real table cells; PDF draws pinned page breaks."""
    doc = Document()
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Mm(210), Mm(297)
    sec.left_margin=sec.right_margin=Mm(19)
    sec.top_margin,sec.bottom_margin=Mm(16),Mm(15)
    doc.styles["Normal"].font.name="DejaVu Sans"
    doc.styles["Normal"].font.size=Pt(10)
    pdf=Canvas(str(root/(name+".pdf")),pagesize=A4,invariant=True)
    for i, rows in enumerate(pages):
        y=A4[1]-45
        pdf.setFont("FixtureSans",10)
        for row in rows:
            if row.role=="heading":doc.add_heading(row.text,1)
            elif row.role=="table":
                table=doc.add_table(rows=1,cols=1)
                table.style="Table Grid"
                table.cell(0,0).text=row.text
            else:doc.add_paragraph(row.text)
            startx=61 if row.role=="table" else 45
            lines=wrap(row.text,A4[0]-startx-46)
            if row.role=="table":
                pdf.rect(startx-5,y-14*len(lines)+9,A4[0]-startx-38,14*len(lines)+5,stroke=1,fill=0)
            for line in lines:
                pdf.drawString(startx,y,line)
                y-=14
            y-=13
        assert y>=25,(name,i+1,y)
        pdf.showPage()
        if i+1<len(pages):doc.add_page_break()
    pdf.save()
    doc.save(root/(name+".docx"))


def packed(value):
    return "".join(c for c in value if not c.isspace())


def compact_gold(pages):
    idx=0
    for p,page in enumerate(pages,1):
        for row in page:
            if row.span is not None:
                a,b=row.span
                start,end=idx+len(packed(row.text[:a])),idx+len(packed(row.text[:b]))
                assert start<end
                yield dict(start=start,end=end,page=p,source=PAPERS[row.source]["url"],kind=row.kind)
            idx+=len(packed(row.text))


def project(doc, pages):
    """Align the renderer's whitespace-only normalization, not matcher output.
    If the extracted stream differs, fail visibly rather than selecting
    only conveniently locatable ground-truth snippets.
    """
    have=packed(doc["text"])
    wanted=packed("\n".join(row.text for page in pages for row in page))
    # Compact offsets identify the ground-truth span of each original row.
    all_gold={}
    page_gold={}
    for span in compact_gold(pages):
        region=range(span["start"],span["end"])
        all_gold.update(dict.fromkeys(region,(span["source"],span["kind"])))
        page_gold.update(dict.fromkeys(region,span["page"]))
    if wanted != have:
        raise AssertionError(f"Whitespace-free extraction mismatch: first difference at {next((i for i,(a,b) in enumerate(zip(wanted,have)) if a!=b),min(len(wanted),len(have)))} of expected {len(wanted)} chars; extracted {len(have)}")
    at=[i for i,ch in enumerate(doc["text"]) if not ch.isspace()]
    return {at[k]:label for k,label in all_gold.items()}, {at[k]:label for k,label in page_gold.items()}


def as_metrics(tp,pred,gold):
    return {
        "tp":tp,"predicted":pred,"gold":gold,
        "precision":tp/pred if pred else None,"recall":tp/gold if gold else None,
        "f1":2*tp/(pred+gold) if pred+gold else None,
    }


def score(file, pages):
    t0=time.perf_counter()
    doc=EXTRACT.extract(file.name,file.read_bytes())
    tp0=time.perf_counter()
    assert file.suffix!=".pdf" or doc["pages"]==len(pages)
    gold,gold_page=project(doc,pages)
    result=MATCH.analyze(doc,PAPERS,mode="deep")
    used={}
    found_page={}
    for m in result["matches"]:
        assert not any(i in used for i in range(m["start"],m["end"]))
        for i in range(m["start"],m["end"]):
            if not doc["text"][i].isspace():
                used[i]=(m["source_url"],m["kind"])
                found_page[i]=m["page"]
    plain=len(used.keys()&gold.keys())
    typed=sum(used[i]==gold[i] for i in used.keys()&gold.keys())
    page_ok=sum(found_page[i]==gold_page[i] for i in used.keys()&gold.keys())
    expected_sources={x[0] for x in gold.values()}
    observed_sources={x[0] for x in used.values()}
    expected_gold_share=100*len(gold)/result["eligible"]
    actual_copy=result["percent"]["borrowed"]+result["percent"]["quoted"]
    return {
        "file":file.name,"render_planned_pages":len(pages),"extracted_pages":doc["pages"],
        "chars":len(doc["text"]),"eligible":result["eligible"],
        "locatable_non_whitespace_fraction":1,
        "position_only":as_metrics(plain,len(used),len(gold)),
        "strict_source_and_category":as_metrics(typed,len(used),len(gold)),
        "correct_pdf_page_frac_on_located":page_ok/plain if plain and file.suffix==".pdf" else None,
        "per_category":{
            k:as_metrics(sum(used[i]==gold[i] and used[i][1]==k for i in used.keys()&gold.keys()),
                         sum(v[1]==k for v in used.values()),sum(v[1]==k for v in gold.values()))
             for k in ("borrowed","quoted")},
        "known_sources_found":len(expected_sources&observed_sources),"known_sources":len(expected_sources),
        "copy_union_error_pp":abs(expected_gold_share-actual_copy),
        "category_error_pp":{
            k:abs(result["percent"][k]-100*sum(v[1]==k for v in gold.values())/result["eligible"])
            for k in ("borrowed","quoted")},
        "extract_sec":round(tp0-t0,3),"compare_sec":round(time.perf_counter()-tp0,3),
        "warnings":doc["warnings"],
    }


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--out",type=Path)
    opt=parser.parse_args()
    pdfmetrics.registerFont(TTFont("FixtureSans",FONT))
    with tempfile.TemporaryDirectory(prefix="origentis-whole-") as tmp:
        path=opt.out or Path(tmp)
        path.mkdir(parents=True,exist_ok=True)
        results=[]; golden={}
        for name,pages in fixtures():
            render(pages,path,name)
            golden[name]=list(compact_gold(pages))
            for ext in (".pdf",".docx"):
                result=score(path/(name+ext),pages)
                results.append(result)
                print(f"{result['file']}: {result['render_planned_pages']} pp, exact/source/label {result['strict_source_and_category']}, Δ={result['copy_union_error_pp']:.4f} pp", flush=True)
        totals={}
        for key in ("position_only","strict_source_and_category"):
            totals[key]=as_metrics(*(sum(r[key][n] for r in results) for n in ("tp","predicted","gold")))
        totals["source_recall"]=sum(r["known_sources_found"] for r in results)/sum(r["known_sources"] for r in results)
        totals["max_copy_union_error_pp"]=max(r["copy_union_error_pp"] for r in results)
        totals["max_category_error_pp"]={k:max(r["category_error_pp"][k] for r in results) for k in ("borrowed","quoted")}
        totals["case_variants"]=len(results)
        summary={"totals":totals,"results":results}
        (path/"gold-spans.json").write_text(json.dumps(golden,ensure_ascii=False,indent=2),encoding="utf8")
        (path/"gold-results.json").write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding="utf8")
        print(json.dumps(totals,ensure_ascii=False),flush=True)
        assert len(results)==12 and totals["source_recall"]==1
        assert all(r["position_only"]["predicted"]==0 for r in results if r["file"].startswith("negative."))
        assert totals["position_only"]["recall"]>=.95
        assert totals["strict_source_and_category"]["precision"]>=.98
        for r in results:
            if r["file"].startswith("valid-citations."):
                assert r["per_category"]["quoted"]["recall"]>=.95
            elif r["file"].startswith("wrong-citations."):
                assert r["per_category"]["quoted"]["predicted"]==0


if __name__=="__main__":
    main()
