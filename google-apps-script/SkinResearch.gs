/** Add alongside Code.gs in the existing receiver project. No waitlist changes. */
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
