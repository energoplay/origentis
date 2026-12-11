const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('node:child_process');
const os = require('node:os');
const { join } = require('node:path');
const origin = 'http://127.0.0.1:8767';
const tmp = fs.mkdtempSync(join(os.tmpdir(), 'origentis-ocr-test-'));
execFileSync('python', ['tests/large-scan.py', tmp]);
const server = spawn('python', ['-m', 'http.server', '8767', '--bind', '127.0.0.1'], {stdio:'ignore'});

(async () => {
 const b = await chromium.launch({executablePath:process.env.CHROMIUM || undefined, args:['--no-sandbox']});
 try {
  const page = await b.newPage({viewport:{width:393,height:860}});
  const remote = [];
  page.on('request', r => {if (!r.url().startsWith(origin)) remote.push(r.url());});
  await page.goto(origin);
  await page.locator('#local-corpus').uncheck();
  await page.locator('#document').setInputFiles(join(tmp, 'control.pdf'));
  await page.getByText('Свои источники и конфиденциальность', {exact:true}).click();
  await page.locator('#sources').setInputFiles(join(tmp, 'source.txt'));
  await page.locator('#run').click();
  if(process.env.RUN_CANCELLATION==='1'){
   await page.locator('#status').filter({hasText:/Распознаём страницу/}).waitFor({timeout:15000});
   await page.getByRole('button',{name:'Отменить проверку'}).click();
   await page.getByText('Проверка отменена.',{exact:true}).waitFor({timeout:4000});
   await page.locator('#run:not([disabled])').waitFor();
   assert.equal(await page.locator('#result').isVisible(),false);
   await page.locator('#run').click();
  }
  await page.locator('#result').waitFor({timeout:150000});
  const result = await page.locator('#result').innerText();
  assert.match(result, /Локальный OCR: 16 страниц/);
  if(process.env.WITH_UNREADABLE==='1'){
   assert.match(result, /пропуск OCR: страницы 17\./);
   assert.match(result, /Процент для всего PDF не показан/);
   assert.doesNotMatch(result, /Без найденных совпадений\s+[\d,]+\s*%/);
   assert.doesNotMatch(result, /Пустые страницы: 17/);
  }else{
   assert.match(result, /Пустые страницы: 17\./);
   assert.match(result, /Страницы с извлечённым текстом: 17 из 18/);
   assert.match(result, /Без найденных совпадений\s+[\d,]+\s*%/);
  }
  assert.match(result, /стр\. 16/);
  assert.match(result, /Calibrating the optical alignment/);
  assert.deepEqual(remote, []);
  console.log('PASS: 16 raster pages, evidence from page 16, no external traffic'+(process.env.WITH_UNREADABLE==='1'?', unreadable page reported and whole-document percent hidden':', blank page logged')+(process.env.RUN_CANCELLATION==='1'?', cancelled and restarted':''));
 } finally { await b.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>{server.kill();fs.rmSync(tmp,{recursive:true,force:true});});
