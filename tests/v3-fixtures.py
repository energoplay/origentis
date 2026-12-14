from pathlib import Path
from docx import Document
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.pagesizes import A4
p=Path('tests/.fixtures-v3');p.mkdir(exist_ok=True)
known='The maritime research expedition recorded unusual magnetic signals beside a remote observatory during the northern winter. The laboratory team documented fourteen distinct measurements using a calibrated optical instrument.'
original='A ceramic garden sculpture stood under a wooden shelter beside the village bakery. Several visitors described the painted leaves and the quiet courtyard before returning to the bus station.'
for name, text in [('known',known),('original',original)]:
    d=Document();d.add_paragraph(text);d.save(p/(name+'.docx'))
    c=Canvas(str(p/(name+'.pdf')),pagesize=A4)
    words=text.split();line=''
    y=790
    for word in words:
        if len(line)+len(word)>75:
            c.drawString(45,y,line);y-=20;line=word
        else:line=(line+' '+word).strip()
    if line:c.drawString(45,y,line)
    c.save()
(p/'source.txt').write_text(known+'\nAdditional documentation about the expedition.',encoding='utf-8')
