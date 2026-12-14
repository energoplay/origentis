const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const origin='http://127.0.0.1:8778',server=spawn('python',['-m','http.server','8778','--bind','127.0.0.1'],{stdio:'ignore'});
(async()=>{let b;try{
for(let i=0;i<30;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
b=await chromium.launch({args:['--no-sandbox']});
const page=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'}),errors=[];
page.on('pageerror',e=>errors.push(String(e)));
const screenshot=async(name)=>{const buf=await page.screenshot({type:'jpeg',quality:68,animations:'disabled'});const s=buf.toString('base64'),chunks=s.match(/.{1,6000}/g)||[];for(let i=0;i<chunks.length;i++)console.log('DESIGN_SCREEN '+name+' '+i+' '+chunks[i]);};
await page.goto(origin);await page.locator('#check-form').waitFor();
assert.equal(await page.locator('h1').innerText(),'Проверка текстов на заимствования и признаки использования ИИ');
assert.ok(await page.locator('#run').isDisabled());
assert.ok(await page.locator('#external').isVisible());assert.ok(!(await page.locator('#external').isChecked()));
for(const w of [320,360,393,768,1024,1180,1200,1440,1920]){
 await page.setViewportSize({width:w,height:w<600?844:900});
 await page.evaluate(()=>scrollTo(0,0));await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const o=await page.evaluate(()=>{const box=s=>{const e=document.querySelector(s),r=e.getBoundingClientRect(),c=getComputedStyle(e);return {w:Math.round(r.width),h:Math.round(r.height),y:Math.round(r.y),display:c.display,cols:c.gridTemplateColumns,font:c.fontSize}};return {width:innerWidth,scroll:document.documentElement.scrollWidth,run:document.querySelector('#run').getBoundingClientRect().bottom,choose:document.querySelector('.file-button').getBoundingClientRect().bottom,header:box('.site-header'),hero:box('.hero-layout'),intro:box('.hero-intro'),form:box('#check-form'),breakpoints:[matchMedia('(max-width:520px)').matches,matchMedia('(max-width:820px)').matches],overflow:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+2&&getComputedStyle(e).display!=='none').slice(0,10).map(e=>[e.tagName,e.className?.baseVal??e.className,Math.round(e.getBoundingClientRect().right)])}});
 console.log('VIEWPORT '+JSON.stringify(o));
 if(o.scroll>o.width+1||w>=360&&o.run>(w<600?844:900)){await screenshot('mobile');}
 assert.ok(o.scroll<=o.width+1,'overflow home '+JSON.stringify(o));
 if(w>=360)assert.ok(o.run<=(w<600?844:900),'primary button below fold '+JSON.stringify(o));
}
await page.setViewportSize({width:1440,height:900});await page.evaluate(()=>scrollTo(0,0));await screenshot('desktop');
await page.setViewportSize({width:393,height:852});await page.evaluate(()=>scrollTo(0,0));await screenshot('mobile');
await page.locator('.menu-toggle').click();assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'),'true');assert.ok(await page.locator('#site-nav').isVisible());await page.keyboard.press('Escape');assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'),'false');
await page.locator('#demo-tab-matches').click();assert.ok(await page.locator('#demo-matches').isVisible());assert.ok(await page.locator('#demo-overview').isHidden());
await page.locator('#demo-tab-matches').press('ArrowRight');assert.ok(await page.locator('#demo-report').isVisible());
await page.locator('#demo-tab-overview').click();await page.setViewportSize({width:1440,height:900});await page.locator('.demo-app').scrollIntoViewIfNeeded();await screenshot('example');
await page.locator('#help details').first().locator('summary').click();assert.ok(await page.locator('#help details').first().getAttribute('open')!==null);
await page.locator('#document').setInputFiles({name:'visual-check.txt',mimeType:'text/plain',buffer:Buffer.from('A small original document for interface testing.')});
await page.waitForFunction(()=>!document.getElementById('run').disabled);assert.ok(await page.locator('#run').isEnabled());assert.match(await page.locator('#selection').innerText(),/visual-check.txt/);
await page.waitForFunction(()=>document.querySelector('#drop').classList.contains('has-file'));
const links=await page.locator('.site-header a, .site-footer a').evaluateAll(as=>[...new Set(as.map(a=>a.href))]);for(const l of links){const u=new URL(l);if(u.origin!==origin)continue;const res=await fetch(u.origin+u.pathname);assert.ok(res.ok,'dead link '+l);if(u.hash){const body=await res.text();assert.ok(body.includes('id="'+decodeURIComponent(u.hash.slice(1))+'"'),'dead anchor '+l)}}
for(const file of ['about.html','info.html','verify.html']){await page.goto(origin+'/'+file);assert.ok(await page.locator('h1').isVisible());for(const w of [360,768,1440]){await page.setViewportSize({width:w,height:852});await page.evaluate(()=>scrollTo(0,0));await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const g=await page.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+2&&getComputedStyle(e).display!=='none').slice(0,8).map(e=>[e.tagName,e.className?.baseVal??e.className,Math.round(e.getBoundingClientRect().right)])}));console.log('INFO_VIEWPORT '+file+' '+JSON.stringify(g));assert.ok(g.scroll<=w+1,file+' overflow '+JSON.stringify(g))}}
assert.deepEqual(errors,[]);console.log('PASS redesign: mobile menu, tabs/keyboard, FAQ, selection, links, nine viewport widths, supporting pages and screenshots');
}finally{if(b)await b.close();server.kill()}})().catch(e=>{console.error(e);process.exitCode=1});
