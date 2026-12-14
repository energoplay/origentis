/* Fast local signature checks. Full parsing remains in the extractor. */
(function(root){
'use strict';
async function validate(file){
 if(!file?.size||file.size>20*1024*1024)throw Error('Файл пустой или больше 20 МиБ.');
 const ext=file.name.split('.').pop().toLowerCase();
 if(!['pdf','docx','odt','txt','png','jpg','jpeg','webp'].includes(ext))throw Error('Выберите PDF, DOCX, TXT, ODT или поддерживаемое изображение.');
 const bytes=new Uint8Array(await file.slice(0,1024).arrayBuffer()),ascii=(start,end)=>String.fromCharCode(...bytes.slice(start,end));
 const starts=(...v)=>v.every((b,i)=>bytes[i]===b);
 let ok=true;
 if(ext==='pdf')ok=ascii(0,1024).includes('%PDF-');
 else if(ext==='docx'||ext==='odt')ok=starts(80,75,3,4);
 else if(ext==='png')ok=starts(137,80,78,71,13,10,26,10);
 else if(ext==='jpg'||ext==='jpeg')ok=starts(255,216,255);
 else if(ext==='webp')ok=ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP';
 else if(ext==='txt'&&!starts(255,254)&&!starts(254,255))ok=!bytes.some(b=>b<32&&![9,10,12,13].includes(b))&&!ascii(0,5).startsWith('%PDF')&&!starts(80,75,3,4)&&!starts(137,80,78,71);
 if(!ok)throw Error('Содержимое не соответствует формату '+ext.toUpperCase()+'. Сохраните исходный документ в поддерживаемом формате.');
 return ext.toUpperCase();
}
root.OrigentisFileCheck={validate};
})(self);
