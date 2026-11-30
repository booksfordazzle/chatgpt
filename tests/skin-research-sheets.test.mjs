import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {saveResearchToSheets,RESEARCH_SPREADSHEET_ID} from '../server/skin-research-sheets.mjs';
const submissionId='12345678-1234-4234-8234-123456789012';
const data={submissionId,problem:0,routine:1,unmet:2,concept:3,price:4,reason:null,consent:true};
const env={GOOGLE_APPS_SCRIPT_URL:'https://script.google.com/macros/s/test/exec',WAITLIST_SHARED_SECRET:'secret'};
test('Sheets transport follows only the Google response redirect as a secret-free GET',async()=>{
 const calls=[];await saveResearchToSheets(data,{env,fetchImpl:async(url,options)=>{calls.push({url,options});return calls.length===1?new Response(null,{status:302,headers:{location:'https://script.googleusercontent.com/macros/echo?user_content_key=test'}}):Response.json({ok:true,spreadsheetId:RESEARCH_SPREADSHEET_ID,submissionId});}});
 assert.equal(calls[1].options.method,'GET');assert.equal(calls[1].options.body,undefined);assert.equal(calls[1].options.headers,undefined);
 for(const target of ['https://attacker.test/macros/echo','http://script.googleusercontent.com/macros/echo'])await assert.rejects(saveResearchToSheets(data,{env,fetchImpl:async()=>new Response(null,{status:302,headers:{location:target}})}));
});
test('Sheets transport rejects ambiguous acknowledgements and unconfigured destinations',async()=>{
 for(const result of [{ok:true},{ok:true,spreadsheetId:'wrong',submissionId},{ok:true,spreadsheetId:RESEARCH_SPREADSHEET_ID,submissionId:'wrong'},false])await assert.rejects(saveResearchToSheets(data,{env,fetchImpl:async()=>Response.json(result)}));
 await assert.rejects(saveResearchToSheets(data,{env:{...env,GOOGLE_APPS_SCRIPT_URL:'https://attacker.test/exec'},fetchImpl:()=>{throw Error('must not fetch');}}));
});
function receiver(initial=[],drop=false){const rows=structuredClone(initial);const sheet={getLastRow:()=>rows.length,getLastColumn:()=>rows[0]?.length||0,appendRow:r=>rows.push(Array.from(r)),setFrozenRows(){},getRange:(r,c,n,w)=>({getDisplayValues:()=>Array.from({length:n},(_,i)=>Array.from({length:w},(_,j)=>String(rows[r+i-1]?.[c+j-1]??''))),setNumberFormat(){},setValue(value){rows[r-1]??=[];rows[r-1][c-1]=value;},getDisplayValue(){return String(rows[r-1]?.[c-1]??'');},setValues(values){if(drop)return;for(let i=0;i<values.length;i++){rows[r+i-1]??=[];for(let j=0;j<values[i].length;j++)rows[r+i-1][c+j-1]=values[i][j];}}})};const context={SpreadsheetApp:{openById(id){assert.equal(id,RESEARCH_SPREADSHEET_ID);return{getSheetByName(name){assert.equal(name,'Skin Research');return rows.length?sheet:null;},insertSheet(name){assert.equal(name,'Skin Research');return sheet;}}},flush(){}}};vm.createContext(context);vm.runInContext(readFileSync(new URL('../google-apps-script/SkinResearch.gs',import.meta.url),'utf8'),context);return{rows,save:input=>context.saveSkinResearch({action:'skin-research-v2',token:'secret',spreadsheetId:RESEARCH_SPREADSHEET_ID,...input})};}
test('Receiver records one readable row, verifies it, and deduplicates identical retries',()=>{const r=receiver();assert.equal(r.save(data).ok,true);assert.equal(r.rows.length,2);assert.equal(r.rows[1][1],'Ξηρότητα και αφυδάτωση');assert.equal(r.save(data).ok,true);assert.equal(r.rows.length,2);assert.equal(r.save({...data,price:6,reason:0}).ok,false);assert.equal(r.rows.length,2);});
test('Receiver rejects incomplete answers, extra personal fields and wrong target without records',()=>{for(const input of [{...data,price:null},{...data,consent:false},{...data,email:'private@example.com'},{...data,spreadsheetId:'wrong'},{...data,submissionId:'invalid'}]){const r=receiver();assert.equal(r.save(input).ok,false);assert.equal(r.rows.length,0);}});
test('Receiver does not overwrite unknown layouts or acknowledge failed writes',()=>{const r=receiver([['Unrelated data']]);assert.equal(r.save(data).ok,false);assert.deepEqual(r.rows,[['Unrelated data']]);assert.equal(receiver([],true).save(data).ok,false);});

test('Shared receiver authenticates research before dispatch and releases its write lock',()=>{
 let writes=0,locked=false;
 const context={PropertiesService:{getScriptProperties:()=>({getProperty:()=> 'secret'})},LockService:{getScriptLock:()=>({waitLock(){locked=true;},releaseLock(){locked=false;}})},ContentService:{MimeType:{JSON:'json'},createTextOutput:text=>({setMimeType:()=>JSON.parse(text)})},saveSkinResearch(input){assert(locked);writes++;return{ok:true,spreadsheetId:RESEARCH_SPREADSHEET_ID,submissionId:input.submissionId};}};
 vm.createContext(context);vm.runInContext(readFileSync(new URL('../google-apps-script/Code.gs',import.meta.url),'utf8'),context);
 const send=token=>context.doPost({postData:{contents:JSON.stringify({action:'skin-research-v2',token,...data})}});
 assert.equal(send('wrong').ok,false);assert.equal(writes,0);assert.equal(send('secret').ok,true);assert.equal(writes,1);assert.equal(locked,false);
});
test('Dedicated survey settings take priority without changing waitlist credentials',async()=>{
 let call;await saveResearchToSheets(data,{env:{...env,SKIN_PROFILE_RESEARCH_SCRIPT_URL:'https://script.google.com/macros/s/survey/exec',SKIN_PROFILE_RESEARCH_SECRET:'survey-secret'},fetchImpl:async(url,init)=>{call={url,body:JSON.parse(init.body)};return Response.json({ok:true,spreadsheetId:RESEARCH_SPREADSHEET_ID,submissionId});}});assert.equal(call.url,'https://script.google.com/macros/s/survey/exec');assert.equal(call.body.token,'survey-secret');
});
test('Standalone setup preserves its secret and its public receiver authenticates before saving',()=>{
 const props={},calls=[];let locked=false;
 const ctx={PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],setProperty:(k,v)=>props[k]=v})},Utilities:{getUuid:()=> 'generated-id'},SpreadsheetApp:{openById:id=>{assert.equal(id,RESEARCH_SPREADSHEET_ID);return{getName:()=> 'Validation Results PRIMAL CORE'};}},LockService:{getScriptLock:()=>({waitLock(){locked=true;},releaseLock(){locked=false;}})},ContentService:{MimeType:{JSON:'json'},createTextOutput:text=>({setMimeType:()=>JSON.parse(text)})}};
 vm.createContext(ctx);vm.runInContext(readFileSync(new URL('../google-apps-script/SkinResearchStandalone.gs',import.meta.url),'utf8'),ctx);ctx.setupSkinResearch();const secret=props.SKIN_PROFILE_RESEARCH_SECRET;ctx.setupSkinResearch();assert.equal(props.SKIN_PROFILE_RESEARCH_SECRET,secret);ctx.saveSkinResearch=input=>{assert(locked);calls.push(input);return{ok:true};};
 const send=token=>ctx.doPost({postData:{contents:JSON.stringify({...data,token,action:'skin-research-v2'})}});assert.equal(send('bad').ok,false);assert.equal(calls.length,0);assert.equal(send(secret).ok,true);assert.equal(calls.length,1);assert.equal(locked,false);
});

test('extended research stores readable awareness and three concerns, preserves legacy rows and deduplicates',()=>{
 const r=receiver();assert.equal(r.save(data).ok,true);
 const previous=structuredClone(r.rows[1]),extended={...data,submissionId:'12345678-1234-4234-8234-123456789099',awareness:3,concerns:[7,0,9]};
 const reply=r.save(extended);assert.equal(reply.ok,true);assert.equal(reply.researchSchema,'consumer-research-v3');
 assert.deepEqual(r.rows[1],previous);assert.equal(r.rows.length,3);
 assert(r.rows[2].includes('Όχι, το ακούω πρώτη φορά.'));
 assert(r.rows[2].includes('Η μυρωδιά του | Η τιμή | Άλλο'));
 assert.equal(r.save({...extended,concerns:[9,7,0]}).ok,true);assert.equal(r.rows.length,3);
 assert.equal(r.save({...extended,concerns:[8]}).ok,false);
});
test('extended receiver rejects missing awareness and invalid or contradictory concern arrays',()=>{
 for(const extra of [{awareness:3},{concerns:[0]},{awareness:4,concerns:[0]},{awareness:0,concerns:[]},{awareness:0,concerns:[0,1,2,3]},{awareness:0,concerns:[8,0]},{awareness:0,concerns:[9,9]}]){
  const r=receiver();assert.equal(r.save({...data,...extra}).ok,false);assert.equal(r.rows.length,0);
 }
});
test('extended transport requires acknowledgement of the new stored schema',async()=>{
 const payload={...data,awareness:0,concerns:[0,1,2]},ack={ok:true,spreadsheetId:RESEARCH_SPREADSHEET_ID,submissionId};
 await assert.rejects(saveResearchToSheets(payload,{env,fetchImpl:async()=>Response.json(ack)}));
 await saveResearchToSheets(payload,{env,fetchImpl:async()=>Response.json({...ack,researchSchema:'consumer-research-v3'})});
});

test('research extension appends columns without moving historical or reordered data',()=>{
 const first=receiver();assert(first.save(data).ok);
 const old=first.rows.map(row=>row.slice(0,9).reverse()),r=receiver(old),previous=structuredClone(old[1]);
 const result=r.save({...data,submissionId:'12345678-1234-4234-8234-123456789098',awareness:0,concerns:[8]});
 assert.equal(result.ok,true);assert.deepEqual(r.rows[1],previous);
 assert.equal(r.rows[0].length,11);assert(r.rows[2].includes('Δεν με προβληματίζει κάτι'));
});
