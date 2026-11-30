import {researchQuestions} from './questions.mjs';
export function validResearchAnswer(value,question){
 const q=typeof question==='number'?researchQuestions[question]:researchQuestions.find(q=>q.id===question);
 if(!q)return false;
 if(!q.multiple)return Number.isInteger(value)&&value>=0&&value<q.options.length&&!(q.hiddenOptions||[]).includes(value);
 if(!Array.isArray(value)||!value.length||value.length>q.maxChoices||new Set(value).size!==value.length)return false;
 const values=Array.from(value);
 return values.every(n=>Number.isInteger(n)&&n>=0&&n<q.options.length)&&!(values.length>1&&(q.exclusive||[]).some(n=>values.includes(n)));
}
export function activeResearchQuestions(answers){
 const price=answers[researchQuestions.findIndex(q=>q.id==='price')];
 return researchQuestions.filter(q=>q.id!=='reason'||price===6);
}
