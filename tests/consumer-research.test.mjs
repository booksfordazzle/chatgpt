import test from 'node:test';
import assert from 'node:assert/strict';
import {researchQuestions} from '../public/skin-profile/questions.mjs';
import {validResearchAnswer,activeResearchQuestions} from '../public/skin-profile/research.mjs';
test('consumer research asks awareness before concept and concerns before price',()=>{
 assert.deepEqual(researchQuestions.map(q=>q.id),['problem','routine','unmet','awareness','concept','concerns','price','reason']);
 const a=Array(8).fill(0);assert.equal(activeResearchQuestions(a).length,7);a[6]=6;assert.equal(activeResearchQuestions(a).length,8);
});
test('concerns require one to three unique valid selections and no-concern is exclusive',()=>{
 for(const a of [[0],[0,1],[0,1,9],[8]])assert(validResearchAnswer(a,'concerns'));
 for(const a of [null,0,[],[0,1,2,3],[8,1],[8,9],[1,1],[10],[-1],[1.5],Array(1)])assert(!validResearchAnswer(a,'concerns'));
 for(const a of [0,1,2,3])assert(validResearchAnswer(a,'awareness'));
 for(const a of [null,[],[0],4,-1])assert(!validResearchAnswer(a,'awareness'));
});
