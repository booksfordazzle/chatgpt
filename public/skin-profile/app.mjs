let researchSubmissionId=crypto.randomUUID();
import {questions,researchQuestions,questionVisuals} from './questions.mjs';
import {validResearchAnswer,activeResearchQuestions} from './research.mjs';
import {evaluate,selectedOptions,validAnswer} from './engine.mjs';
import {personalizedSummary} from './content.mjs';
import {editorialResult,renderEditorialResult} from './editorial-result.mjs';
const $=s=>document.querySelector(s);
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const arrow=(left=false)=>`<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" ${left?'class="profile-arrow-left"':''}><path d="M4 12h15M12 5l7 7-7 7"/></svg>`;
const ui={landing:$('#profile-landing'),quiz:$('#profile-quiz'),results:$('#profile-results'),research:$('#profile-research')};
let gender=null,answers=Array(questions.length).fill(null),step=0,result,consented=Boolean(window.PrimalAnalytics?.allowed()),started=false;
let researchAnswers=Array(researchQuestions.length).fill(null),researchStep=0,researchConsent=false,researchSending=false,researchDone=false;
let aggregateQuizStarted=false;
let quizSaveConsent=false,quizSaved=false,quizSaving=false,quizSubmissionId=crypto.randomUUID();
let available={research:false,analytics:false,email:null};let resultMailSending=false;const deliveredResults=new Map(),unlockedResults=new Map();
// Navigation snapshots stay in this tab; optional research storage is separate.
const resultSessionKey='primal-skin-result-v2';
const resultSchema=JSON.stringify(questions);
const researchSchema=JSON.stringify(researchQuestions);
let currentView='landing',replaying=false,navigationDepth=0;
function snapshot(){return {gender,quizSubmissionId,quizSaveConsent,quizSaved,depth:navigationDepth,schema:resultSchema,researchSchema,view:currentView,answers,step,researchAnswers,researchStep,researchConsent,researchDone,submissionId:researchSubmissionId};}
function locationHash(){return currentView==='quiz'?'#question-'+(step+1):currentView==='research'?(researchDone?'#thanks':'#research-'+(researchStep+1)):currentView==='results'?(resultUnlocked()?'#result':'#email'):'#intro';}
function saveResultSession(replace=false){if(replaying)return;const state=structuredClone(snapshot());try{sessionStorage.setItem(resultSessionKey,JSON.stringify(state));}catch{}try{const same=history.state?.primal?.view===state.view&&history.state?.primal?.step===state.step&&history.state?.primal?.researchStep===state.researchStep&&history.state?.primal?.researchDone===state.researchDone;if(!replace&&!same)state.depth=++navigationDepth;history[replace||same?'replaceState':'pushState']({...history.state,primal:state},'',locationHash());}catch{}}
function restoreNavigation(saved){
 if(saved){
  let compatible=saved.schema===resultSchema;
  try{const old=JSON.parse(saved.schema);compatible=compatible||(Array.isArray(old)&&JSON.stringify(old[0])===resultSchema);}catch{}
  if(!compatible)return false;
  saved=structuredClone(saved);saved.schema=resultSchema;
  if(saved.researchSchema!==researchSchema){saved.researchAnswers=Array(researchQuestions.length).fill(null);saved.researchStep=0;saved.researchConsent=false;saved.researchDone=false;if(saved.view==='research')saved.view='results';}
 }

 if(!saved||saved.schema!==resultSchema||!['landing','quiz','results','research'].includes(saved.view)||!Array.isArray(saved.answers)||saved.answers.length!==questions.length||!saved.answers.every((a,i)=>a===null||validAnswer(a,i))||!Number.isInteger(saved.step)||saved.step<0||saved.step>=questions.length||!Array.isArray(saved.researchAnswers)||saved.researchAnswers.length!==researchQuestions.length||!saved.researchAnswers.every((a,i)=>a===null||validResearchAnswer(a,i))||!Number.isInteger(saved.researchStep)||saved.researchStep<0||saved.researchStep>=researchQuestions.length)return false;
 if((saved.view==='results'||saved.view==='research')&&!saved.answers.every((a,i)=>validAnswer(a,i)))return false;
 if(saved.view==='quiz'&&!saved.answers.slice(0,saved.step).every((a,i)=>validAnswer(a,i)))return false;
 saved=structuredClone(saved);gender=['Άνδρας','Γυναίκα','Άλλο','Προτιμώ να μην απαντήσω'].includes(saved.gender)?saved.gender:null;navigationDepth=Number.isInteger(saved.depth)&&saved.depth>=0?saved.depth:0;if(typeof saved.quizSubmissionId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved.quizSubmissionId))quizSubmissionId=saved.quizSubmissionId;quizSaveConsent=saved.quizSaveConsent===true;quizSaved=saved.quizSaved===true;answers=saved.answers;aggregateQuizStarted=answers.some((a,i)=>validAnswer(a,i));step=saved.step;researchAnswers=saved.researchAnswers;researchStep=saved.researchStep;researchConsent=saved.researchConsent===true;researchDone=saved.researchDone===true;started=saved.view!=='landing';
 if(typeof saved.submissionId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved.submissionId))researchSubmissionId=saved.submissionId;
 if(answers.every((a,i)=>validAnswer(a,i)))result=evaluate(answers);
 replaying=true;try{if(saved.view==='quiz')question();else if(saved.view==='research'){renderResult();if(resultUnlocked())renderResearch();}else if(saved.view==='results')renderResult();else{show('landing');focus($('#profile-title'));}}finally{replaying=false;}return true;
}
function restoreResultSession(){let saved=history.state?.primal;if(!saved&&location.hash&&location.hash!=='#intro')try{saved=JSON.parse(sessionStorage.getItem(resultSessionKey));if(saved)saved.depth=0;else{const legacy=JSON.parse(sessionStorage.getItem('primal-skin-result-v1'));if(legacy&&Array.isArray(legacy.answers)&&legacy.answers.length===questions.length&&legacy.answers.every((a,i)=>validAnswer(a,i)))saved={...snapshot(),...legacy,schema:resultSchema,researchSchema,view:'results',step:questions.length-1,depth:0};}}catch{}if(!restoreNavigation(saved)){replaying=true;try{show('landing');}finally{replaying=false;}}saveResultSession(true);}
window.addEventListener('popstate',e=>{if(restoreNavigation(e.state?.primal))saveResultSession(true);});

// No answers, profile, email or persistent visitor identifiers accompany events.
function event(name){if(consented&&window.PrimalAnalytics?.allowed()&&available.analytics)void fetch('/api/skin-profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'event',name,consent:true})}).catch(()=>{});}
async function request(body){if(window.PrimalAnalytics?.allowed()){await window.PrimalCreator?.ready;await window.PrimalPaidCampaign?.ready;}const r=await fetch('/api/skin-profile',{method:'POST',headers:{'Content-Type':'application/json',...window.PrimalCreator?.headers(),...window.PrimalPaidCampaign?.headers()},body:JSON.stringify(body)});let data={};try{data=await r.json();}catch{}if(!r.ok||data.ok!==true)throw Error(data.code==='email_accepted_storage_unconfirmed'?'email_accepted_storage_unconfirmed':data.code==='rate_limited'?'Περίμενε λίγο πριν δοκιμάσεις ξανά.':'Δεν επιβεβαιώθηκε η αποστολή. Οι επιλογές σου διατηρούνται· δοκίμασε αργότερα.');return data;}
window.addEventListener('primal:analytics-consent',e=>{consented=e.detail.granted;});
$('#profile-analytics').addEventListener('change',e=>{consented=e.target.checked;});
fetch('/api/skin-profile',{headers:{Accept:'application/json'}}).then(r=>r.ok?r.json():{}).then(data=>{available={research:data.researchV2===true,analytics:data.analytics===true,email:data.email===true};syncResultMail();if(!ui.research.hidden&&researchStep===researchQuestions.length-1&&!researchSending&&!researchDone&&$('#research-next')){$('#research-next').disabled=!available.research;$('#research-status').textContent=available.research?'':'Η έρευνα δεν δέχεται απαντήσεις αυτή τη στιγμή.';}}).catch(()=>{available.email=false;syncResultMail();});
function focus(el){if(!el.matches('input,button,summary,a[href],select,textarea'))el.setAttribute('tabindex','-1');el.focus({preventScroll:true});if(document.body.classList.contains('is-question-view')&&matchMedia('(max-width:900px)').matches){const region=el.closest('#question-content,.profile-study-content');if(region)region.scrollTop=0;return;}const anchor=el.closest('#profile-quiz,#profile-research')||el;const header=$('.site-header').getBoundingClientRect().height;scrollTo({top:Math.max(0,anchor.getBoundingClientRect().top+scrollY-header-24),behavior:'instant'});}
function syncProfileViewport(){const vv=window.visualViewport;document.documentElement.style.setProperty('--profile-visible-height',Math.floor(vv?.height||innerHeight)+'px');document.documentElement.style.setProperty('--profile-header-height',Math.ceil($('.site-header').getBoundingClientRect().height)+'px');}
window.addEventListener('resize',syncProfileViewport);window.visualViewport?.addEventListener('resize',syncProfileViewport);window.addEventListener('pageshow',syncProfileViewport);syncProfileViewport();
function show(view){currentView=view;saveResultSession();document.body.classList.toggle('is-question-view',view==='quiz'||view==='research');syncProfileViewport();for(const[name,node]of Object.entries(ui))node.hidden=name!==view;const note=$('#result-final-note');if(note)note.hidden=view!=='results';}
function reveal(node){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const targets=node.querySelector('.profile-question-visual')?node.querySelectorAll('.profile-question-heading>h1,fieldset'):[node];for(const target of targets)target.animate([{opacity:.45,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:250,easing:'cubic-bezier(.2,.7,.2,1)'});}
function questionHeading(title,number,id){
 const v=questionVisuals[number];
 return `<div class="profile-question-heading"><h1 id="${id}" tabindex="-1">${escape(title).replaceAll('\n','<br>')}</h1><figure class="profile-question-visual" data-image-number="${number}"><img src="${escape(v.src)}" srcset="${escape(v.small)} ${v.smallWidth||480}w, ${escape(v.src)} ${v.width}w" sizes="(max-width:900px) calc(100vw - 44px), 42vw" width="${v.width}" height="${v.height}" style="object-position:${escape(v.position)}" alt="" decoding="async"></figure></div>`;
}
function question(){
 show('quiz');$('#profile-progress').value=step+1;$('#profile-progress').setAttribute('aria-valuetext',`Ερώτηση ${step+1} από ${questions.length}`);
 const {title,options,multiple}=questions[step];
 $('#question-content').innerHTML=`${questionHeading(title,step+1,'question-title')}${multiple?'<p class="profile-choice-hint" id="question-choice-hint">'+(questions[step].maxChoices===2?'Επίλεξε έως δύο συμβατές απαντήσεις.':'Επίλεξε όσα χρησιμοποιείς.')+'</p>':''}<fieldset aria-labelledby="question-title" ${multiple?'aria-describedby="question-choice-hint"':''}><legend class="sr-only">${escape(title)}</legend><div class="profile-answers">${options.map((o,i)=>`<label class="profile-answer"><input type="${multiple?'checkbox':'radio'}" name="answer" value="${i}" ${multiple?'':'required'} ${selectedOptions(answers[step]).includes(i)?'checked':''}><span>${escape(o)}</span></label>`).join('')}</div></fieldset>${step===0?`<fieldset class="profile-gender" aria-label="Φύλο"><legend>Φύλο</legend><div class="profile-answers">${['Άνδρας','Γυναίκα','Άλλο','Προτιμώ να μην απαντήσω'].map(o=>`<label class="profile-answer"><input type="radio" name="gender" value="${o}" ${gender===o?'checked':''}><span>${o}</span></label>`).join('')}</div></fieldset>`:''}`;
 $('#question-error').textContent='';$('#question-next').innerHTML=arrow();$('#question-next').setAttribute('aria-label',step===questions.length-1?'Συνέχεια στο email':'Επόμενη ερώτηση');
 $('#question-back').innerHTML=arrow(true);$('#question-back').setAttribute('aria-label',step===0?'Επιστροφή στην εισαγωγή':'Προηγούμενη ερώτηση');focus($('#question-title'));reveal($('#question-content'));
}
$('#profile-start').addEventListener('submit',e=>{e.preventDefault();if(!$('#profile-adult').checked){$('#start-error').textContent='Για να ξεκινήσεις, επιβεβαίωσε ότι είσαι 18 ετών και άνω.';$('#profile-adult').focus();return;}$('#start-error').textContent='';quizSaveConsent=$('#profile-save-consent').checked;quizSaved=false;aggregateQuizStarted=false;quizSubmissionId=crypto.randomUUID();gender=null;answers=Array(questions.length).fill(null);step=0;result=undefined;researchAnswers=Array(researchQuestions.length).fill(null);researchStep=0;researchConsent=false;researchDone=false;researchSubmissionId=crypto.randomUUID();if(!started)started=true;question();});
$('#question-content').addEventListener('change',e=>{if(e.target.name==='gender'){invalidateDeliveredAttempt();gender=e.target.value;saveResultSession(true);return;}if(e.target.name!=='answer')return;
 invalidateDeliveredAttempt();const q=questions[step];if(!q.multiple)answers[step]=Number(e.target.value);
 else{const changed=Number(e.target.value),inputs=[...$('#question-content').querySelectorAll('input[name="answer"]')];
  if(e.target.checked){if((q.exclusive||[]).includes(changed))inputs.forEach(n=>{if(n!==e.target)n.checked=false;});else inputs.forEach(n=>{if((q.exclusive||[]).includes(Number(n.value))||(q.incompatible||[]).some(g=>g.includes(changed)&&g.includes(Number(n.value))&&Number(n.value)!==changed))n.checked=false;});}
  const values=inputs.filter(n=>n.checked).map(n=>Number(n.value));if(values.length>(q.maxChoices||1)){e.target.checked=false;$('#question-error').textContent='Επίλεξε έως '+q.maxChoices+' απαντήσεις.';return;}answers[step]=values;
 }$('#question-error').textContent='';if(validAnswer(answers[step],step)&&!aggregateQuizStarted){aggregateQuizStarted=true;window.PrimalAnalytics?.trackOnce('quiz_start',quizSubmissionId);void window.PrimalPaidCampaign?.trackOnce('quiz_start');event('quiz_start');}saveResultSession(true);});
$('#question-form').addEventListener('submit',e=>{e.preventDefault();if(step===0&&!gender){$('#question-error').textContent='Επίλεξε φύλο ή «Προτιμώ να μην απαντήσω».';$('#question-content input[name="gender"]').focus();return;}if(!validAnswer(answers[step],step)){$('#question-error').textContent='Επίλεξε μία απάντηση για να συνεχίσεις.';$('#question-content input').focus();return;}event('quiz_step_complete');if(step<questions.length-1){step++;question();}else{result=evaluate(answers);researchSubmissionId=crypto.randomUUID();researchAnswers=Array(researchQuestions.length).fill(null);researchStep=0;researchConsent=false;researchDone=false;renderResult();}});
$('#question-back').addEventListener('click',()=>{if(navigationDepth>0){history.back();return;}if(step>0){step--;question();}else{show('landing');focus($('#profile-title'));}});
function resultUnlocked(){
 const fingerprint=JSON.stringify({answers,gender});
 try{return sessionStorage.getItem('primal-result-unlocked:'+quizSubmissionId)===fingerprint||unlockedResults.get(quizSubmissionId)===fingerprint;}catch{return unlockedResults.get(quizSubmissionId)===fingerprint;}
}
function invalidateDeliveredAttempt(){if(deliveryNotice(quizSubmissionId)){quizSubmissionId=crypto.randomUUID();quizSaved=false;aggregateQuizStarted=false;}}
function unlockResult(id,fingerprint){unlockedResults.set(id,fingerprint);try{sessionStorage.setItem('primal-result-unlocked:'+id,fingerprint);}catch{}}
function renderResult(){
 const unlocked=resultUnlocked();show('results');ui.results.classList.toggle('is-email-gate',!unlocked);
 const profile=editorialResult(result);
 ui.results.innerHTML=(unlocked?renderEditorialResult(profile,personalizedSummary(answers)):'<h1 id="result-gate-title" tabindex="-1">Το αποτέλεσμά σου είναι έτοιμο.</h1><p class="profile-gate-intro">Συμπλήρωσε το email σου για να το δεις εδώ και να το λάβεις στα εισερχόμενά σου.</p><p id="quiz-save-status" role="status"></p>')+`
 <div class="skin-editorial-actions"><section class="profile-result-email" aria-labelledby="result-email-title"><h2 id="result-email-title">Λάβε το αποτέλεσμά σου<br>στο email σου</h2><form id="result-email-form"><label for="result-email">Email</label><input id="result-email" name="email" type="email" autocomplete="email" inputmode="email" maxlength="254" required><label class="profile-check"><input name="deliveryConsent" type="checkbox" required>Θέλω να λάβω το προσωπικό μου αποτέλεσμα σε αυτό το email.</label><label class="profile-check"><input name="waitlistConsent" type="checkbox">Θέλω να λαμβάνω ενημερώσεις για την κυκλοφορία του PRIMAL CORE και να μάθω πρώτος για το Early Access.</label><p class="profile-fine">Η αποστολή του αποτελέσματος είναι ανεξάρτητη από την προαιρετική εγγραφή στη λίστα. Δες την <a href="/privacy.html">πολιτική απορρήτου</a>.</p><button class="profile-button" type="submit">Στείλε μου το αποτέλεσμά μου</button><p id="result-email-status" role="status"></p></form></section><figure class="skin-delivery-image" ${unlocked?'':'hidden'}><img src="/assets/primal-research-tin.webp" alt="Κλειστό μαύρο δοχείο PRIMAL CORE" width="600" height="800" loading="lazy"></figure><section class="profile-research-invitation" ${unlocked?'':'hidden'} aria-labelledby="research-invitation-title"><div class="profile-research-overlay"><h2 id="research-invitation-title">Γίνε μέρος της δημιουργίας του PRIMAL CORE</h2><p class="profile-study-duration">7 ερωτήσεις και μία επιπλέον ανάλογα με την απάντησή σου.</p><p>Οι απαντήσεις σου θα συμβάλουν στη διαμόρφωση του PRIMAL CORE.</p><button class="profile-button profile-research-cta" id="product-interest" aria-label="ΓΙΝΕ ΜΕΡΟΣ της έρευνας για το PRIMAL CORE">ΓΙΝΕ ΜΕΡΟΣ ${arrow()}</button></div></section></div>`;

 $('#product-interest').onclick=()=>{event('product_interest_click');if(!researchDone)window.PrimalAnalytics?.trackOnce('survey_start',researchSubmissionId);renderResearch();};focus($(unlocked?'#result-title':'#result-gate-title'));if(unlocked)event('result_view');
 bindResultMail();void saveQuizAnswers();
 // The invitation has no finalized product concept or purchase claim.
}
function deliveryNotice(id) {
 try { return sessionStorage.getItem('primal-result-delivered:'+id)||deliveredResults.get(id); }
 catch { return deliveredResults.get(id); }
}
function markDelivered(id, notice) {
 deliveredResults.set(id,notice);
 try { sessionStorage.setItem('primal-result-delivered:'+id,notice); } catch {}
}
function syncResultMail(){
 const form=$('#result-email-form');
 if(!form)return;
 const notice=deliveryNotice(quizSubmissionId);
 form.querySelector('button').disabled=resultMailSending||Boolean(notice)||available.email!==true;
 if(notice)$('#result-email-status').textContent=notice;
 else if(available.email===false)$('#result-email-status').textContent='Η αποστολή email δεν είναι διαθέσιμη αυτή τη στιγμή.';
}
async function subscribeFromSkinProfile(email){
 if(window.PrimalAnalytics?.allowed()){await window.PrimalCreator?.ready;await window.PrimalPaidCampaign?.ready;}
 const response=await fetch('/api/waitlist',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json',...window.PrimalCreator?.headers(),...window.PrimalPaidCampaign?.headers()},body:JSON.stringify({email,consent:true,source:'primal-core-skin-profile',lang:document.documentElement.lang.startsWith('en')?'en':'el',landing_path:'/skin-profile',...window.PrimalPaidCampaign?.utm()})});
 const confirmation=await response.json().catch(()=>({}));
 if(!response.ok||confirmation.ok!==true)throw Error('waitlist_unconfirmed');
 if(confirmation.registration==='new')window.PrimalAnalytics?.track('early_access_signup');
}
function bindResultMail(){
 syncResultMail();const form=$('#result-email-form');
 form.onsubmit=async e=>{
  e.preventDefault();
  const id=quizSubmissionId,fingerprint=JSON.stringify({answers,gender});
  if(resultMailSending||deliveryNotice(id)||available.email!==true||!form.reportValidity())return;
  resultMailSending=true;
  const button=form.querySelector('button'),status=$('#result-email-status');
  button.disabled=true;button.textContent='Αποστολή…';form.setAttribute('aria-busy','true');
  status.textContent='Το αποτέλεσμά σου αποστέλλεται…';
  try {
   await request({action:'email',email:form.elements.email.value.trim(),submissionId:id,result:structuredClone(result),deliveryConsent:form.elements.deliveryConsent.checked,adult:true});
   const wantsWaitlist=form.elements.waitlistConsent.checked;
   const confirmedEmail=form.elements.email.value.trim();
   markDelivered(id,'Το αποτέλεσμά σου στάλθηκε. Έλεγξε τα εισερχόμενα και τα ανεπιθύμητα.');
   window.PrimalAnalytics?.trackOnce('generate_lead',id,{form_id:'result_email'});
   if(wantsWaitlist){
    try {
     await subscribeFromSkinProfile(confirmedEmail);
     markDelivered(id,'Το αποτέλεσμά σου στάλθηκε και η εγγραφή στην Early Access λίστα επιβεβαιώθηκε.');
    } catch {
     markDelivered(id,'Το αποτέλεσμά σου στάλθηκε. Η εγγραφή στην Early Access λίστα δεν επιβεβαιώθηκε. Μπορείς να εγγραφείς από την αρχική σελίδα.');
    }
   }
   form.reset();unlockResult(id,fingerprint);
   if(id===quizSubmissionId&&currentView==='results'&&resultUnlocked()){renderResult();event('quiz_complete');window.PrimalAnalytics?.trackOnce('quiz_complete',id);void window.PrimalPaidCampaign?.trackOnce('quiz_complete');}
  } catch(error) {
   if(error.message==='email_accepted_storage_unconfirmed'){
    status.textContent='Το email έγινε δεκτό για αποστολή, αλλά η καταχώριση δεν επιβεβαιώθηκε. Έλεγξε τα εισερχόμενά σου ή δοκίμασε ξανά για να εμφανιστεί εδώ το αποτέλεσμα.';
   } else status.textContent='Δεν επιβεβαιώθηκε η αποστολή του email. Οι πληροφορίες σου διατηρήθηκαν· δοκίμασε ξανά.';
  } finally {
   resultMailSending=false;form.removeAttribute('aria-busy');button.textContent='Στείλε μου το αποτέλεσμά μου';syncResultMail();
  }
 };
}
async function saveQuizAnswers(){
 if(!quizSaveConsent||quizSaving)return;
 const status=$('#quiz-save-status');if(quizSaved){status.textContent='Οι απαντήσεις του τεστ αποθηκεύτηκαν ανώνυμα.';return;}
 quizSaving=true;const id=quizSubmissionId,payload=structuredClone(answers);status.textContent='Αποθήκευση απαντήσεων…';
 try{await request({action:'quiz-save',submissionId:id,answers:payload,gender,consent:true});if(id===quizSubmissionId){quizSaved=true;saveResultSession(true);status.textContent='Οι απαντήσεις του τεστ αποθηκεύτηκαν ανώνυμα.';}}
 catch{if(id===quizSubmissionId){status.textContent='Δεν επιβεβαιώθηκε η αποθήκευση των απαντήσεων. Το αποτέλεσμά σου παραμένει διαθέσιμο.';}}
 finally{quizSaving=false;}
}
function returnToResult(){show('results');focus($('#product-interest'));}
function renderResearchThanks(){show('research');ui.research.innerHTML='<div class="profile-study-thanks"><h1 tabindex="-1">Σε ευχαριστούμε.</h1><p>Οι απαντήσεις σου καταγράφηκαν ανώνυμα.</p><button class="profile-button" id="research-return">Επιστροφή στο αποτέλεσμα</button></div>';$('#research-return').onclick=returnToResult;focus($('#profile-research h1'));}
function renderResearch(){
 if(!resultUnlocked()){renderResult();return;}
 if(researchDone){renderResearchThanks();return;}
 show('research');
 const q=researchQuestions[researchStep],active=activeResearchQuestions(researchAnswers),position=active.findIndex(item=>item.id===q.id),last=position===active.length-1;
 const chosen=Array.isArray(researchAnswers[researchStep])?researchAnswers[researchStep]:[researchAnswers[researchStep]];
 ui.research.innerHTML=`<div class="profile-question-panel"><progress class="profile-study-progress" max="${active.length}" value="${position+1}" aria-label="Πρόοδος έρευνας"></progress><form id="research-form" novalidate><div class="profile-study-content"><p class="profile-consumer-label">PRIMAL CORE · CONSUMER RESEARCH</p>${questionHeading(q.title,Math.min(questions.length+researchStep+1,15),'research-title')}${q.multiple?'<p id="research-choice-hint" class="profile-choice-hint">Έως τρεις επιλογές</p>':''}<fieldset aria-labelledby="research-title" ${q.multiple?'aria-describedby="research-choice-hint"':''}><legend class="sr-only">${escape(q.title)}</legend><div class="profile-answers">${q.options.map((o,i)=>(q.hiddenOptions||[]).includes(i)?'':`<label class="profile-answer"><input type="${q.multiple?'checkbox':'radio'}" name="research-answer" value="${i}" ${chosen.includes(i)?'checked':''}><span>${escape(o)}</span></label>`).join('')}</div></fieldset></div>${last?`<label class="profile-check"><input type="checkbox" name="consent" ${researchConsent?'checked':''}>Επιλέγω να στείλω ανώνυμα αυτές τις απαντήσεις.</label>`:''}<p id="research-status" class="profile-status" role="status">${last&&!available.research?'Η έρευνα δεν δέχεται απαντήσεις αυτή τη στιγμή.':''}</p><div class="profile-controls" style="justify-content:flex-start;gap:32px;width:max-content;max-width:100%"><button type="button" id="research-back" class="profile-icon-button" aria-label="${researchStep===0?'Επιστροφή στο αποτέλεσμα':'Προηγούμενη ερώτηση έρευνας'}">${arrow(true)}</button><button type="submit" id="research-next" class="profile-button profile-arrow-button" aria-label="${last?'Αποστολή απαντήσεων':'Επόμενη ερώτηση έρευνας'}" ${last&&(!available.research||researchSending||researchDone)?'disabled':''}>${arrow()}</button></div></form></div>`;
 $('#research-form').onchange=e=>{
  if(e.target.name==='research-answer'){
   if(q.multiple){
    const inputs=[...$('#research-form').querySelectorAll('[name="research-answer"]')],changed=Number(e.target.value);
    if(e.target.checked){if((q.exclusive||[]).includes(changed))inputs.forEach(n=>{if(n!==e.target)n.checked=false;});else inputs.forEach(n=>{if((q.exclusive||[]).includes(Number(n.value)))n.checked=false;});}
    const selected=inputs.filter(n=>n.checked).map(n=>Number(n.value));
    if(selected.length>q.maxChoices){e.target.checked=false;$('#research-status').textContent='Επίλεξε έως τρεις απαντήσεις.';return;}
    researchAnswers[researchStep]=selected;
   }else researchAnswers[researchStep]=Number(e.target.value);
   if(q.id==='price'){researchAnswers[researchQuestions.findIndex(item=>item.id==='reason')]=null;renderResearch();return;}
   $('#research-status').textContent='';
  }
  if(e.target.name==='consent')researchConsent=e.target.checked;
  saveResultSession(true);
 };
 $('#research-back').onclick=()=>{if(researchSending)return;if(navigationDepth>0){history.back();return;}if(position>0){researchStep=researchQuestions.findIndex(item=>item.id===active[position-1].id);renderResearch();}else{show('results');focus($('#product-interest'));}};
 $('#research-form').onsubmit=async e=>{
  e.preventDefault();if(researchSending||researchDone)return;
  if(!validResearchAnswer(researchAnswers[researchStep],q.id)){$('#research-status').textContent=q.multiple?'Επίλεξε από μία έως τρεις απαντήσεις.':'Επίλεξε μία απάντηση για να συνεχίσεις.';$('#research-form [name="research-answer"]').focus();return;}
  if(!last){researchStep=researchQuestions.findIndex(item=>item.id===active[position+1].id);renderResearch();return;}
  if(!active.every(item=>validResearchAnswer(researchAnswers[researchQuestions.findIndex(q=>q.id===item.id)],item.id))){$('#research-status').textContent='Συμπλήρωσε όλες τις ερωτήσεις πριν την αποστολή.';return;}
  if(!researchConsent){$('#research-status').textContent='Επιβεβαίωσε ότι θέλεις να στείλεις ανώνυμα τις απαντήσεις σου.';$('#research-form [name="consent"]').focus();return;}
  if(!available.research)return;
  researchSending=true;$('#research-next').disabled=true;$('#research-back').disabled=true;$('#research-form').querySelectorAll('input').forEach(n=>n.disabled=true);$('#research-status').textContent='Οι απαντήσεις σου αποστέλλονται…';
  const payload=Object.fromEntries(researchQuestions.map((q,i)=>[q.id,q.id==='reason'&&!active.includes(q)?null:researchAnswers[i]]));
  try{await request({action:'research-v2',submissionId:researchSubmissionId,...payload,consent:true});researchDone=true;saveResultSession();event('research_complete');window.PrimalAnalytics?.trackOnce('survey_complete',researchSubmissionId);if(payload.concept===0)window.PrimalAnalytics?.trackOnce('product_interest',researchSubmissionId);renderResearchThanks();}
  catch(error){$('#research-status').textContent=error.message;$('#research-next').disabled=false;$('#research-back').disabled=false;$('#research-form').querySelectorAll('input').forEach(n=>n.disabled=false);}
  finally{researchSending=false;}
 };
 focus($('#research-title'));reveal($('#research-form'));
}

// Optional live radio remains playing across quiz steps and tab changes.
const soundtrack=$('#profile-soundtrack'),soundToggle=$('#profile-sound-toggle'),soundStatus=$('#profile-sound-status');
soundtrack.volume=.35;
function syncSound(){const playing=!soundtrack.paused&&!soundtrack.ended;soundToggle.setAttribute('aria-pressed',String(playing));soundToggle.setAttribute('aria-label',playing?'Παύση Radio Noordvaarder':'Αναπαραγωγή Radio Noordvaarder');soundToggle.title=playing?'Παύση μουσικής':'Άκου το Radio Noordvaarder';soundToggle.classList.toggle('is-playing',playing);}
soundToggle.addEventListener('click',async()=>{if(!soundtrack.paused){soundtrack.pause();soundtrack.load();syncSound();return;}soundToggle.disabled=true;try{if(!soundtrack.getAttribute('src'))soundtrack.src=soundtrack.dataset.stream;await soundtrack.play();soundStatus.textContent='Το Radio Noordvaarder παίζει.';}catch{soundStatus.textContent='Δεν ξεκίνησε η μουσική. Πάτησε ξανά για δοκιμή.';}finally{soundToggle.disabled=false;syncSound();}});
soundtrack.addEventListener('ended',async()=>{
 soundtrack.load();
 try{await soundtrack.play();}
 catch{soundStatus.textContent='Δεν ξεκίνησε η μουσική. Πάτησε ξανά για δοκιμή.';syncSound();}
});
soundtrack.addEventListener('playing',()=>{$('#profile-sound-prompt').hidden=true;syncSound();});
soundtrack.addEventListener('play',syncSound);
soundtrack.addEventListener('pause',()=>{syncSound();soundStatus.textContent='Η μουσική είναι σε παύση.';});
soundtrack.addEventListener('error',()=>{soundtrack.pause();syncSound();soundStatus.textContent='Η μουσική δεν είναι διαθέσιμη αυτή τη στιγμή.';});

restoreResultSession();
