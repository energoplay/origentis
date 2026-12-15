'use strict';
(() => {
 function evaluate({result, coverage={}, online, incomplete, failure}){
  const search={
   state:online?'sampled':'local',
   answered:coverage.windows_searched??0,
   selected:coverage.windows_total??0,
   relevant:coverage.windows_relevant??0
  };
  if(online&&(search.answered<search.selected||!search.relevant||
   coverage.providers?.some(p=>['unavailable','limited','partial','error'].includes(p.state))))search.state='limited';
  const unavailable=message=>({state:'hidden',reason:failure||(!result?.eligible&&result?.source_count>0?'no_eligible_text':'no_sources'),message,search});
  if(failure)return unavailable({
   pending:'Текст извлечён. Сопоставление не завершилось.',
   text_limit:'Текст извлечён. Сопоставление недоступно: превышен лимит в 600 000 единиц UTF-16.',
   matching_failed:'Сопоставление прервано. Статистика извлечённого текста сохранена.'
  }[failure]);
  if(!result?.percent)return unavailable(result?.source_count>0
   ?'После исключения служебных разделов не осталось текста для расчёта.'
   :'Для сопоставления не получено пригодных полных текстов.');
  const subject=incomplete?'По прочитанным страницам':'По тексту в расчёте';
  const materials=online?'и доступным материалам. Внешний поиск выборочный.':'и доступным локальным материалам. Внешний поиск отключён.';
  return {state:online?'sampled':'manual',reason:null,message:subject+' '+materials,search};
 }
 globalThis.OrigentisScorePolicy={evaluate};
})();
