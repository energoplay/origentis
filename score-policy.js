'use strict';
(() => {
 const minimum={windows:3,answerRatio:2/3,relevantRatio:1/4,relevantWindows:2,uniqueWebTexts:2,documentRegions:2};
 const reasons={
  unreadable:'Процент скрыт: не все страницы PDF прочитаны.',
  no_sources:'Недостаточно данных для процента: нет пригодных полных текстов для сравнения.',
  local_index_only:'Процент скрыт: проверена только локальная коллекция, которой недостаточно для оценки всего документа.',
  few_windows:'Процент скрыт: слишком мало подходящих фрагментов для внешнего поиска.',
  few_answers:'Процент скрыт: внешние источники ответили по слишком малой части фрагментов.',
  few_sources:'Процент скрыт: найдено меньше двух разных полных текстов, относящихся к поисковым фразам.',
  few_relevant_windows:'Процент скрыт: слишком мало поисковых фраз привели к подходящим полным текстам.',
  one_region:'Процент скрыт: подходящие источники нашлись только для одной части документа.'
 };
 function evaluate({result,coverage,online,explicit,incomplete}){
  const hidden=reason=>({state:'hidden',reason,message:reasons[reason]});
  if(incomplete)return hidden('unreadable');
  if(!result?.percent)return hidden('no_sources');
  if(!online)return explicit>0?{state:'manual',reason:null,message:'Сравнение с добавленными и доступными локальными источниками. Не оценка всего интернета.'}:hidden('local_index_only');
  const {windows_total:total,windows_searched:answered,windows_relevant:withText,web_distinct_relevant:unique,regions_relevant:regions}=coverage;
  if(!(total>=minimum.windows))return hidden('few_windows');
  if(!(answered>=Math.ceil(total*minimum.answerRatio)))return hidden('few_answers');
  if(!(unique>=minimum.uniqueWebTexts))return hidden('few_sources');
  if(!(withText>=Math.max(minimum.relevantWindows,Math.ceil(total*minimum.relevantRatio))))return hidden('few_relevant_windows');
  if(!(regions>=minimum.documentRegions))return hidden('one_region');
  return {state:'sampled',reason:null,message:'Процент только по доступным источникам. Внешний поиск выборочный, не проверка всего интернета.'};
 }
 self.OrigentisScorePolicy={evaluate};
})();
