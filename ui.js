/* Presentation only: navigation, demo tabs and motion. No analysis changes. */
(() => {
 'use strict';
 document.documentElement.classList.add('js');
 const menu=document.querySelector('.menu-toggle'),nav=document.querySelector('#site-nav');
 if(menu&&nav){
  const close=()=>{menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-label','Открыть меню');nav.classList.remove('open')};
  menu.addEventListener('click',()=>{const open=menu.getAttribute('aria-expanded')!=='true';menu.setAttribute('aria-expanded',String(open));menu.setAttribute('aria-label',open?'Закрыть меню':'Открыть меню');nav.classList.toggle('open',open)});
  nav.addEventListener('click',e=>{if(e.target.closest('a'))close()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.getAttribute('aria-expanded')==='true'){close();menu.focus()}});
  document.addEventListener('click',e=>{if(!e.target.closest('.header-inner'))close()});
  matchMedia('(min-width: 1181px)').addEventListener('change',close);
 }
 const tabs=[...document.querySelectorAll('.demo-tabs [role=tab]')];
 function select(t,focus=false){tabs.forEach(x=>{const active=x===t;x.setAttribute('aria-selected',String(active));x.tabIndex=active?0:-1;document.getElementById(x.getAttribute('aria-controls')).hidden=!active});if(focus)t.focus();}
 tabs.forEach((t,i)=>{t.addEventListener('click',()=>select(t));t.addEventListener('keydown',e=>{let n;if(e.key==='ArrowRight')n=(i+1)%tabs.length;else if(e.key==='ArrowLeft')n=(i+tabs.length-1)%tabs.length;else if(e.key==='Home')n=0;else if(e.key==='End')n=tabs.length-1;else return;e.preventDefault();select(tabs[n],true);})});
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&'IntersectionObserver'in window){const obs=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){e.target.classList.add('entered');obs.unobserve(e.target)}},{threshold:.08});document.querySelectorAll('.reveal').forEach(e=>obs.observe(e))}
 const selected=document.getElementById('selection'),drop=document.getElementById('drop');if(selected&&drop){new MutationObserver(()=>drop.classList.toggle('has-file',!!selected.textContent.trim())).observe(selected,{childList:true,characterData:true,subtree:true});}
})();