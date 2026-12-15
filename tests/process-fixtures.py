from pathlib import Path
from docx import Document
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.pagesizes import A4
from zipfile import ZipFile, ZIP_DEFLATED
import json
p=Path('tests/.fixtures-process');p.mkdir(exist_ok=True)
known='The maritime research expedition recorded unusual magnetic signals beside a remote observatory during the northern winter.'
plain='Беларуская мова — каштоўнасць. Русский текст содержит специальные символы № и ё. English science develops through careful observation.'
header='Заголовок исследования'
table='Таблица эксперимента: вынік 42.'
footer='Колонтитул документа'
note='Сноска: крыніца даследавання.'
d=Document()
d.add_heading(header,level=1);d.add_paragraph(plain)
d.add_table(rows=1,cols=1).cell(0,0).text=table
d.add_paragraph(known)
d.sections[0].footer.paragraphs[0].text=footer
d.save(p/'mixed.docx')
with ZipFile(p/'mixed.docx') as src, ZipFile(p/'mixed-note.docx','w',ZIP_DEFLATED) as out:
    for item in src.infolist():out.writestr(item,src.read(item.filename))
    out.writestr('word/footnotes.xml','<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:footnote w:id="1"><w:p><w:r><w:t>'+note+'</w:t></w:r></w:p></w:footnote></w:footnotes>')
c=Canvas(str(p/'known.pdf'),pagesize=A4);c.drawString(40,790,known);c.save()
c=Canvas(str(p/'large.pdf'),pagesize=A4)
expected=[]
for i in range(1,31):
    line=f'Page {i}: The field team recorded observations of coastal vegetation and weather.'
    line2=f'Observation number {i} was added to the research log for further review.'
    c.drawString(40,790,line);c.drawString(40,765,line2);c.showPage()
    expected.extend([line,line2])
c.save()
(p/'source.txt').write_text(known+' More material is included in this local control source.',encoding='utf-8')
(p/'corrupt.pdf').write_bytes(b'%PDF-1.4\ntruncated broken file')
(p/'fake.pdf').write_text('not a PDF',encoding='utf-8')
(p/'empty.txt').write_text('   \n',encoding='utf-8')
(p/'expected.json').write_text(json.dumps({'docx':[header,plain,table,known,footer,note],'large':expected},ensure_ascii=False),encoding='utf-8')

n=Document()
n.add_paragraph(known)
n.add_paragraph('Careful measurements of sediment composition provide additional observations about the regional environment. Researchers selected several independent locations to evaluate variation in mineral concentrations and seasonal patterns.')
n.add_paragraph('The laboratory documented the sampling procedure and compared the observations with established criteria. This control document deliberately contains enough ordinary words for the external search mechanism to select multiple phrases.')
n.save(p/'network.docx')

with ZipFile(p/'known.odt','w',ZIP_DEFLATED) as out:
    out.writestr('mimetype','application/vnd.oasis.opendocument.text',compress_type=0)
    out.writestr('content.xml','''<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:text><text:p>'''+known+'''</text:p></office:text></office:body></office:document-content>''')
