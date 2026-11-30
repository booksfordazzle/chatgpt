/** Standalone survey receiver: paste this entire file into the empty Code.gs. */
function setupSkinResearch() {
  // Run once from the editor and accept Google's requested Sheet permissions.
  SpreadsheetApp.openById('1mNlfIPPEO1eEm6L8RsmRuCZ0A5jVkX2MpnpPY2RhVAA').getName();
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SKIN_PROFILE_RESEARCH_SECRET')) {
    props.setProperty('SKIN_PROFILE_RESEARCH_SECRET', Utilities.getUuid() + Utilities.getUuid());
  }
  // Find the generated secret in Project Settings > Script properties. Never log it.
}
function doPost(event) {
  var lock = LockService.getScriptLock();
  var locked = false;
  function reply(data) {
    return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
  }
  try {
    if (!event || !event.postData || event.postData.contents.length > 2048) return reply({ok:false});
    var input = JSON.parse(event.postData.contents);
    var secret = PropertiesService.getScriptProperties().getProperty('SKIN_PROFILE_RESEARCH_SECRET');
    if (!input || Array.isArray(input) || typeof input !== 'object' || !secret || input.token !== secret || ['skin-research-v2','skin-quiz-v1'].indexOf(input.action)<0) return reply({ok:false});
    lock.waitLock(10000); locked = true;
    return reply(input.action==='skin-quiz-v1'?saveSkinQuiz(input):saveSkinResearch(input));
  } catch (_) { return reply({ok:false}); }
  finally { if (locked) lock.releaseLock(); }
}
/** Fixed-destination survey storage with readback and retry deduplication. */
function saveSkinResearch(input) {
 var target = '1mNlfIPPEO1eEm6L8RsmRuCZ0A5jVkX2MpnpPY2RhVAA';
 var questions = [{"id":"problem","title":"Τι σε απασχολεί περισσότερο στην επιδερμίδα του προσώπου σου;","options":["Ξηρότητα και αφυδάτωση","Λεπτές γραμμές και ρυτίδες","Έλλειψη ελαστικότητας","Θαμπή και κουρασμένη όψη","Λιπαρότητα","Ευαισθησία και ερεθισμοί","Τίποτα ιδιαίτερο","Κάτι άλλο"]},{"id":"routine","title":"Τι χρησιμοποιείς σήμερα για την καθημερινή περιποίηση του προσώπου σου;","options":["Μια απλή ενυδατική κρέμα","Αντιγηραντική κρέμα","Έλαια ή φυσικά balms","Πολλαπλά προϊόντα περιποίησης","Προϊόντα μετά το ξύρισμα","Δεν χρησιμοποιώ τίποτα συστηματικά","Κάτι άλλο"]},{"id":"unmet","title":"Τι δεν σου αρέσει στα προϊόντα περιποίησης που έχεις χρησιμοποιήσει μέχρι σήμερα;","options":["Δεν βλέπω το αποτέλεσμα που περιμένω","Αφήνουν λιπαρή αίσθηση","Η ενυδάτωση δεν διαρκεί αρκετά","Έχουν έντονα αρώματα","Δεν γνωρίζω ή δεν καταλαβαίνω τα συστατικά","Είναι πολύ ακριβά","Η καθημερινή περιποίηση είναι περίπλοκη","Είμαι ικανοποιημένος από αυτά που χρησιμοποιώ","Κάτι άλλο"]},{"id":"concept","title":"Ποια είναι η πρώτη σου σκέψη για ένα balm προσώπου με βάση το επεξεργασμένο μοσχαρίσιο λίπος (beef tallow);","options":["Με ενδιαφέρει να το δοκιμάσω","Θέλω να μάθω περισσότερα για τα οφέλη του","Με προβληματίζει η μυρωδιά του","Με προβληματίζει η λιπαρότητά του","Με προβληματίζει η ασφάλεια ή η καταλληλότητά του","Δεν θα χρησιμοποιούσα συστατικό ζωικής προέλευσης","Δεν έχω σχηματίσει άποψη"]},{"id":"price","title":"Πόσα θα ήσουν διατεθειμένος να πληρώσεις για ένα balm καθημερινής περιποίησης προσώπου 50 ml, εφόσον καλύπτει τις ανάγκες σου;","options":["Κάτω από 20 €","15–19,99 €","20–24,99 €","25–29,99 €","30–39,99 €","40 € και άνω","Δεν θα αγόραζα τέτοιο προϊόν"]}];
 var reasonTitle='Ποιος είναι ο βασικός λόγος που δεν θα το αγόραζες;';
 var reasons=['Η τιμή','Το beef tallow ως συστατικό','Δεν χρησιμοποιώ balm προσώπου','Κάτι άλλο'];
 var awarenessTitle='Γνώριζες ότι το beef tallow χρησιμοποιείται ως συστατικό σε προϊόντα περιποίησης;';
 var awarenessOptions=['Ναι, το έχω ήδη χρησιμοποιήσει.','Ναι, έχω σκεφτεί να το δοκιμάσω.','Το έχω ακούσει, αλλά δεν γνωρίζω πολλά.','Όχι, το ακούω πρώτη φορά.'];
 var concernsTitle='Τι θα σε προβλημάτιζε περισσότερο στην αγορά ενός balm προσώπου με beef tallow;';
 var concernsOptions=['Η μυρωδιά του','Η λιπαρότητα που μπορεί να αφήνει','Η πιθανότητα εμφάνισης σπυριών','Η ζωική προέλευση','Η ασφάλεια και η ποιότητα της πρώτης ύλης','Η έλλειψη επιστημονικής τεκμηρίωσης','Η αποτελεσματικότητά του','Η τιμή','Δεν με προβληματίζει κάτι','Άλλο'];
 var extended=input.awareness!==undefined||input.concerns!==undefined;
 if(extended&&(!Number.isInteger(input.awareness)||input.awareness<0||input.awareness>=awarenessOptions.length||!Array.isArray(input.concerns)||!input.concerns.length||input.concerns.length>3||new Set(input.concerns).size!==input.concerns.length||Array.from(input.concerns).some(function(n){return !Number.isInteger(n)||n<0||n>=concernsOptions.length;})||(input.concerns.length>1&&input.concerns.indexOf(8)>=0)))return {ok:false};
 var fields = ['action','token','spreadsheetId','submissionId','consent','reason','awareness','concerns'].concat(questions.map(function(q){return q.id;}));
 if(input.spreadsheetId!==target || input.consent!==true || typeof input.submissionId!=='string' || !/^[a-f0-9-]{36}$/i.test(input.submissionId) || Object.keys(input).some(function(k){return fields.indexOf(k)<0;}) || questions.some(function(q){return !Number.isInteger(input[q.id]) || input[q.id]<0 || input[q.id]>=q.options.length;}) || (input.price===6?(!Number.isInteger(input.reason)||input.reason<0||input.reason>=reasons.length):input.reason!==null))return {ok:false};
 var book=SpreadsheetApp.openById(target);
 var sheet=book.getSheetByName('Skin Research') || book.insertSheet('Skin Research');
 var baseHeaders=['Consent version'].concat(questions.map(function(q){return q.title;}),['Submission ID','Submitted at (UTC)']);
 var extras=[reasonTitle,awarenessTitle,concernsTitle];
 var headers;
 if(sheet.getLastRow()===0){headers=baseHeaders.concat(extras);sheet.appendRow(headers);sheet.setFrozenRows(1);}
 else {
  headers=sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
  // Match existing labels, including the newer 30 ml price wording. Never move columns or old rows.
  var priceAlias='Τι ποσό θα ήσουν διατεθειμένος να πληρώσεις για ένα βάλσαμο 30 ml που θα σου κρατήσει για 2 μήνες;';
  if(headers.indexOf(questions[4].title)<0&&headers.indexOf(priceAlias)>=0)questions[4].title=priceAlias;
  baseHeaders=['Consent version'].concat(questions.map(function(q){return q.title;}),['Submission ID','Submitted at (UTC)']);
  if(baseHeaders.some(function(h){return headers.filter(function(x){return x===h;}).length!==1;})||extras.some(function(h){return headers.filter(function(x){return x===h;}).length>1;}))return {ok:false};
  extras.forEach(function(h){if(headers.indexOf(h)<0){headers.push(h);sheet.getRange(1,headers.length).setValue(h);}});
 }
 var idColumn=headers.indexOf('Submission ID')+1;
 var existing=sheet.getLastRow()>1?sheet.getRange(2,idColumn,sheet.getLastRow()-1,1).getDisplayValues():[];
 var index=existing.findIndex(function(row){return row[0]===input.submissionId;}),row=index<0?sheet.getLastRow()+1:index+2;
 var valuesByHeader={'Consent version':extended?'skin-research-v3':'skin-research-v2','Submission ID':input.submissionId};
 questions.forEach(function(q){valuesByHeader[q.title]=q.options[input[q.id]];});
 valuesByHeader[reasonTitle]=input.price===6?reasons[input.reason]:'';
 valuesByHeader[awarenessTitle]=extended?awarenessOptions[input.awareness]:'';
 valuesByHeader[concernsTitle]=extended?input.concerns.slice().sort(function(a,b){return a-b;}).map(function(i){return concernsOptions[i];}).join(' | '):'';
 if(index<0){valuesByHeader['Submitted at (UTC)']=new Date().toISOString();var values=headers.map(function(h){return valuesByHeader[h]||'';});var range=sheet.getRange(row,1,1,values.length);range.setNumberFormat('@');range.setValues([values]);SpreadsheetApp.flush();}
 var saved=sheet.getRange(row,1,1,headers.length).getDisplayValues()[0];
 if(Object.keys(valuesByHeader).some(function(h){return saved[headers.indexOf(h)]!==valuesByHeader[h];}))return {ok:false};
 return {ok:true,spreadsheetId:target,submissionId:input.submissionId,researchSchema:extended?'consumer-research-v3':'skin-research-v2'};
}
function skinQuizQuestions(){return [{"id":"q01","title":"Σε ποια ηλικία βρίσκεσαι;","options":["18–34","35–44","45–54","55–64","65+","Προτιμώ να μην απαντήσω"],"hint":"Για ενήλικες 18+. Η ηλικία δεν καθορίζει από μόνη της τη ρουτίνα σου."},{"id":"q02","title":"Μόλις έπλυνες το πρόσωπό σου.\nΤι αισθάνεσαι;","options":["Άνετο","Τραβάει","Τραβάει σε ορισμένα σημεία","Κάψιμο ή τσούξιμο","Δεν έχω προσέξει"],"hint":"","multiple":true,"exclusive":[0,4],"incompatible":[[1,2]],"maxChoices":2},{"id":"q03","title":"Πώς είναι το δέρμα σου μέσα στην ημέρα;","options":["Ξηρό ή τραχύ","Λιπαρό","Μικτό","Ισορροπημένο","Δεν είμαι σίγουρος/η"],"hint":""},{"id":"q04","title":"Αν μπορούσες να αλλάξεις ένα πράγμα στο δέρμα σου,\nποιο θα ήταν;","options":["Λιγότερη ξηρότητα","Λιγότερο εμφανείς λεπτές γραμμές και ρυτίδες","Απαλότητα και φυσική λάμψη","Λιγότερη δυσφορία από προϊόντα","Ισορροπία λιπαρότητας","Απλούστερη ρουτίνα"],"hint":""},{"id":"q05","title":"Πότε παρατηρείς τις λεπτές γραμμές στο πρόσωπό σου;","options":["Σπάνια","Κυρίως όταν η επιδερμίδα είναι ξηρή","Ορατές και σε χαλαρό πρόσωπο","Δεν με απασχολούν ιδιαίτερα"],"hint":""},{"id":"q06","title":"Πώς αντιδρά το δέρμα σου σε κάτι καινούργιο;","options":["Συνήθως καλά","Μερικές φορές ενόχληση","Συχνά κάψιμο ή ερεθισμός","Δεν δοκιμάζω συχνά"],"hint":""},{"id":"q07","title":"Με τι πλένεις το πρόσωπό σου;","options":["Νερό","Κοινό σαπούνι ή αφρόλουτρο","Καθαριστικό προσώπου","Συχνό scrub","Χωρίς σταθερή συνήθεια"],"hint":"","multiple":true,"exclusive":[4],"maxChoices":4},{"id":"q08","title":"Πόσο συχνά ενυδατώνεις το πρόσωπό σου;","options":["Καθημερινά","Μερικές φορές την εβδομάδα","Μόνο όταν νιώθω ξηρότητα","Σπάνια ή ποτέ"],"hint":""},{"id":"q09","title":"Πότε προστατεύεις το δέρμα σου από τον ήλιο;","options":["Καθημερινά","Όταν έχει έντονο ήλιο","Το καλοκαίρι","Σπάνια ή ποτέ"],"hint":""},{"id":"q10","title":"Η περιποίησή σου ανταποκρίνεται στις ανάγκες σου;","options":["Με καλύπτει","Δεν είμαι ικανοποιημένος/η","Χρησιμοποιώ περισσότερα προϊόντα από όσα θέλω","Δεν ξέρω από πού να ξεκινήσω"],"hint":""}];}
function skinQuizHeaders(){return ['Submission ID','Submitted at (UTC)','Consent version'].concat(skinQuizQuestions().map(function(q){return q.title;}),['Result']);}
function setupSkinQuiz(){var book=SpreadsheetApp.openById('1mNlfIPPEO1eEm6L8RsmRuCZ0A5jVkX2MpnpPY2RhVAA');var sheet=book.getSheetByName('Skin Quiz')||book.insertSheet('Skin Quiz');if(sheet.getLastRow()===0){sheet.appendRow(skinQuizHeaders());sheet.setFrozenRows(1);}}
function saveSkinQuiz(input){
 var target='1mNlfIPPEO1eEm6L8RsmRuCZ0A5jVkX2MpnpPY2RhVAA',qs=skinQuizQuestions();
 if(input.spreadsheetId!==target||input.consent!==true||typeof input.submissionId!=='string'||! /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.submissionId)||Object.keys(input).some(function(k){return ['action','token','spreadsheetId','submissionId','consent','answers'].indexOf(k)<0;})||!Array.isArray(input.answers)||input.answers.length!==qs.length)return {ok:false};
 var answers=input.answers;
 if(qs.some(function(q,i){var a=answers[i],v=Array.isArray(a)?a:[a];return (Array.isArray(a)&&!q.multiple)||!v.length||v.length>(q.maxChoices||1)||new Set(v).size!==v.length||v.some(function(n){return !Number.isInteger(n)||n<0||n>=q.options.length;})||(v.length>1&&(q.exclusive||[]).some(function(n){return v.indexOf(n)>=0;}))||(q.incompatible||[]).some(function(g){return g.filter(function(n){return v.indexOf(n)>=0;}).length>1;});}))return {ok:false};
 var primary=(Array.isArray(answers[1])?answers[1]:[answers[1]]).indexOf(3)>=0||answers[5]===2?'CALM':['RESTORE','ENDURE','RESTORE','CALM','BALANCE','ESSENTIAL'][answers[3]];
 var labels=qs.map(function(q,i){return (Array.isArray(answers[i])?answers[i]:[answers[i]]).map(function(n){return q.options[n];}).join(' | ');});
 var book=SpreadsheetApp.openById(target),sheet=book.getSheetByName('Skin Quiz')||book.insertSheet('Skin Quiz'),expected=skinQuizHeaders(),headers;
 if(sheet.getLastRow()===0){sheet.appendRow(expected);sheet.setFrozenRows(1);headers=expected.slice();}
 else {
  headers=sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
  if(headers.some(function(h,i){return h&&headers.indexOf(h)!==i;}))return {ok:false};
  if(qs.some(function(q){return headers.indexOf(q.title)<0;}))return {ok:false};
  var missing=expected.filter(function(h){return headers.indexOf(h)<0;});
  if(missing.length){sheet.getRange(1,headers.length+1,1,missing.length).setValues([missing]);headers=headers.concat(missing);}
 }
 var idColumn=headers.indexOf('Submission ID'),existing=sheet.getLastRow()>1?sheet.getRange(2,idColumn+1,sheet.getLastRow()-1,1).getDisplayValues():[],index=existing.findIndex(function(r){return r[0]===input.submissionId;}),row=index<0?sheet.getLastRow()+1:index+2;
 var valuesByHeader={'Submission ID':input.submissionId,'Consent version':'skin-quiz-v1','Result':primary};
 qs.forEach(function(q,i){valuesByHeader[q.title]=labels[i];});
 if(index<0){valuesByHeader['Submitted at (UTC)']=new Date().toISOString();var values=headers.map(function(h){return valuesByHeader[h]||'';});sheet.getRange(row,1,1,values.length).setNumberFormat('@');sheet.getRange(row,1,1,values.length).setValues([values]);SpreadsheetApp.flush();}
 var saved=sheet.getRange(row,1,1,headers.length).getDisplayValues()[0];
 if(Object.keys(valuesByHeader).some(function(h){return saved[headers.indexOf(h)]!==valuesByHeader[h];}))return {ok:false};
 return {ok:true,spreadsheetId:target,submissionId:input.submissionId,sheetName:'Skin Quiz'};
}
