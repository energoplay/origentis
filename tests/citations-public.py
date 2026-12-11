"""Small regression audit: constructed documents using genuine public snapshots.
Not a blind academic corpus and not a population-wide precision estimate.
"""
import json
from importlib.machinery import SourceFileLoader

matcher = SourceFileLoader("origentis_match", "match.txt").load_module()
sources = {a["url"].rsplit("=", 1)[-1]: a for a in json.load(open("public-corpus.json"))["items"]}
fixtures = (
    ("BE", "5281715", "Цяпер цяжка вызначыць, якімі матывамі кіраваўся магнат", "quoted"),
    ("EN", "1378654941", "It is not known for certain whether Skaryna was Catholic", "borrowed"),
    ("RU", "156179474", "История Беларуси охватывает длительный период", "quoted"),
)
for lang, rev, anchor, want in fixtures:
    source = sources[rev]
    start = source["text"].index(anchor)
    end = source["text"].index(".", start) + 1
    snippet = source["text"][start:end]
    prefix = "A constructed audit sample; reproduction label follows.\n\n«"
    # English control: visible quotation marks but the citation points to another work.
    url = source["url"] if want == "quoted" else sources["5281715"]["url"]
    body = prefix + snippet + "» [1]\n\n"
    text = body + "[1] " + url
    blocks = [
        {"start": 0, "end": len(body), "kind": "paragraph", "page": 2},
        {"start": len(body), "end": len(text), "kind": "bibliography", "page": 3},
    ]
    match = matcher.analyze({"text": text, "blocks": blocks}, [source])
    assert len(match["matches"]) == 1, (lang, match["matches"])
    found = match["matches"][0]
    assert (found["kind"], found["page"], found["text"], found["source_text"]) == (want, 2, snippet, snippet), found
    assert (found["start"], found["end"], found["source_start"], found["source_end"]) == (len(prefix), len(prefix)+len(snippet), start, end), found
    print(lang, want, "exact start/end on both sides; no extra matches")
fresh = "Mysterious quasars emitted whimsical saffron ballads while crystalline cymbals chimed."
assert not matcher.analyze({"text": fresh}, list(sources.values()))["matches"]
print("Negative control: no matches across", len(sources), "real public sources")
