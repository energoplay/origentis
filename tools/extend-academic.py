"""Append newly vetted CC BY 4.0 works to a legacy snapshot, then build shards."""
import json, runpy, subprocess, sys
from pathlib import Path

core = runpy.run_path("tools/build-academic-corpus.py")
umcs, bntu = core["UMCS"], core["BNTU"]
be = [
 ("19708/13394", "9-27", "“Употребление пива кажется для них необходимостью”. Роля алкаголю ў жыцці каталіцкіх манаскіх супольнасцей на беларуска-літоўскіх землях у канцы XVIII–XIX стст.", "Raisa Zianiuk"),
 ("19518/13395", "29-40", "У цені Марылі Верашчакі (Путкамер): Караліна Кавальская – муза Адама Міцкевіча", "Viachaslau Shved"),
 ("19691/13399", "97-115", "Загадка дыктэрыйкі “Кручаная баба”", "Mikałaj Chaustowicz"),
 ("17366/13400", "117-135", "Абразок у святле традыцыі пераемнасці: ад Змітрака Бядулі да Юркі Максімчыка", "Inna Kalita"),
 ("19721/13405", "207-226", "Пакаленне зумераў і беларуская мова", "Nadzieja Shakun"),
 ("19589/13406", "227-245", "Старабеларуская цнота на фоне польскай мовы XVI–XVII стст.", "Nadzeya Kakhnovich")
]
ru = [
  ('2954/2448', '10.21122/2227-1031-2026-25-3-203-211', 'Оптимизация железобетонной прямоугольной ребристой плиты с технологическим отверстием методом послойного сканирования', 'О. Л. Вербицкая') ,
  ('2959/2453', '10.21122/2227-1031-2026-25-3-222-231', 'Методы прогнозирования скорости сообщения городского пассажирского транспорта в рамках создания приоритетных условий движения', 'А. А. Цариков') ,
  ('2962/2456', '10.21122/2227-1031-2026-25-3-246-252', 'Влияние условий получения керамических материалов системы ВаO – Sm 2  – O 3  – 4TiO 4  на формирование сверхвысоких частотных свойств', 'А. К. Летко, Г. К. Савчук, Н. П. Юркевич, А. П. Ахмедов, C. Б. Худойберганов') ,
  ('2963/2457', '10.21122/2227-1031-2026-25-3-253-261', 'Кинетика теплообмена и температура в процессе сушки тонких влажных материалов', 'А. И. Ольшанский, А. Н. Голубев') ,
]

cache = Path(sys.argv[1])
cache.mkdir(parents=True, exist_ok=True)
snapshot = json.loads(Path("academic-corpus.json").read_text())
core["ARTICLES"][:] = [(umcs, path, "10.17951/sb.2025.19."+pages, title, author)
                        for path, pages, title, author in be]
core["EXPANSION"][:] = [(bntu, path.split("/")[0], path, doi, title, author, "2026", "published")
                         for path, doi, title, author in ru]
extra = core["expand"](core["build"](cache), cache)
snapshot["items"].extend(extra["items"])
subprocess.run(["node", "tools/index-academic.cjs"], input=json.dumps(snapshot), text=True, check=True)
