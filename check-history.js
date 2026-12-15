/* Opt-in bounded summary storage. No document text, matched excerpts, or source URLs. */
(function(root){
'use strict';
const key='origentis-summary-v1',flag='origentis-summary-enabled',running='origentis-running';
const get=(k,s='localStorage')=>{try{return root[s].getItem(k)}catch{return null}};
const put=(k,v,s='localStorage')=>{try{root[s].setItem(k,v);return true}catch{return false}};
const remove=(k,s='localStorage')=>{try{root[s].removeItem(k)}catch{}};
const numeric=v=>Number.isFinite(v)?v:null;
const pick=(o,keys)=>Object.fromEntries(keys.map(k=>[k,numeric(o?.[k])]));
const summary=r=>({id:r.id,name:String(r.name||'Документ').slice(0,240),date:r.date,version:r.version,status:r.status,match_failed:!!r.match_failed,incomplete_document:!!r.incomplete_document,restored_summary:true,pages:numeric(r.pages),words:numeric(r.words),chars_with_spaces:numeric(r.chars_with_spaces),chars_without_spaces:numeric(r.chars_without_spaces),eligible:numeric(r.eligible),source_count:numeric(r.source_count),observed_borrowed:numeric(r.observed_borrowed),percent:r.percent?pick(r.percent,['original','borrowed','quoted','self']):null,counts:pick(r.counts,['original','borrowed','quoted','self']),ai_style:{detector:r.ai_style?.detector?{status:String(r.ai_style.detector.status).slice(0,160),detail:String(r.ai_style.detector.detail).slice(0,500),level:r.ai_style.detector.level,confidence:r.ai_style.detector.confidence,...pick(r.ai_style.detector,['covered','words','flaggedWords'])}:undefined,state:['indicators','insufficient','unavailable'].includes(r.ai_style?.state)?r.ai_style.state:'unavailable',...pick(r.ai_style,['words','sentences','variation','repeated','templates','mattr','trigram_repeat','index','entropy','template_density','paragraph_variation','lexical_shift']),incomplete:!!r.ai_style?.incomplete},coverage:{...pick(r.coverage,['full_texts','windows_total','windows_searched','windows_relevant','pages_relevant','pages_selected','extracted_pages','sampled_pages','sample_limit','web_distinct_relevant','local_indexed','searched_chars','document_chars']),semantic_state:r.coverage?.semantic_state||'not_configured',providers:[]},score:{search:r.score?.search,state:r.score?.state||'hidden',message:String(r.score?.message||'Охват ограничен доступными источниками.').slice(0,500)},matches:[],suspicions:[],warnings:['Восстановлена краткая локальная сводка. Исходный текст, совпадения и подробные сведения об источниках не сохранялись.']});
function load(){if(!enabled())return [];try{const a=JSON.parse(get(key)||'[]');return Array.isArray(a)?a.filter(x=>x&&/^[a-f0-9]{32}$/.test(x.id)&&x.restored_summary&&typeof x.name==='string'&&x.coverage&&x.ai_style).slice(-10):[]}catch{return []}}
function enabled(){return get(flag)==='1'}
function setEnabled(v){if(v)return put(flag,'1');remove(flag);remove(key);return true}
function save(items){if(!enabled())return true;try{return put(key,JSON.stringify(items.slice(-10).map(summary)))}catch{return false}}
function clear(){remove(key)}
function markRunning(v){if(v)put(running,'1','sessionStorage');else remove(running,'sessionStorage')}
function interrupted(){const v=get(running,'sessionStorage')==='1';markRunning(false);return v}
root.OrigentisHistory={enabled,setEnabled,save,load,clear,markRunning,interrupted};
})(window);