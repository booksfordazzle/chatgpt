'use strict';
(() => {
 const $=selector=>document.querySelector(selector);let data=null,sort={key:'name',direction:1},selected=null,metricTotals=new Map(),appliedFilters=null;
 const fields=['redirects','previews','landings','quiz_starts','quiz_completions','leads','surveys','signups'];
 const labels={redirects:'Αιτήματα ανακατεύθυνσης',previews:'Αναγνωρισμένα bots / προεπισκοπήσεις',landings:'Καταγεγραμμένες επισκέψεις',quiz_starts:'Ενάρξεις τεστ',quiz_completions:'Ολοκληρώσεις τεστ',leads:'Μοναδικές επαφές με email',surveys:'Ολοκληρώσεις έρευνας',signups:'Εγγραφές στη λίστα αναμονής'};
 const statusLabels={prospect:'Προς προσέγγιση',contacted:'Έγινε επικοινωνία',interested:'Ενδιαφέρεται',active:'Ενεργός',inactive:'Ανενεργός'};
 const statusLabel=value=>statusLabels[value]||value;
 const canWrite=()=>data&&data.role!=='viewer';
 const node=(tag,text,className)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;};
 const say=text=>$('#status').textContent=text;
 async function api(method='GET',payload){const query=new URLSearchParams(new FormData($('#filters')));const r=await fetch('/api/creator-admin'+(method==='GET'?'?'+query:''),{method,credentials:'same-origin',headers:{'Content-Type':'application/json'},body:payload===undefined?undefined:JSON.stringify(payload)});const result=await r.json();if(!r.ok||!result.ok){if(r.status===401){$('#login-panel').hidden=false;$('#dashboard').hidden=true;$('#logout').hidden=true;$('#new-creator').hidden=true;}throw Error(r.status===429?'Πολλές προσπάθειες. Περίμενε '+Math.max(1,Math.ceil(Number(r.headers.get('Retry-After')||600)/60))+' λεπτά πριν δοκιμάσεις ξανά.':r.status===403?'Απαιτούνται δικαιώματα διαχειριστή.':r.status===400?'Έλεγξε τα στοιχεία της φόρμας.':r.status===401?(payload?.action==='finish_reset'?'Ο κωδικός επαναφοράς είναι λάθος ή έχει λήξει. Ζήτησε νέο κωδικό.':payload?.action==='login'?'Το email ή ο κωδικός δεν έγινε δεκτός. Επίλεξε «Ξέχασες τον κωδικό;» αν χρειάζεται.':'Συνδέσου για να συνεχίσεις.'):'Το αίτημα δεν επιβεβαιώθηκε. Έλεγξε τη σύνδεση της υπηρεσίας ή δοκίμασε αργότερα.');}return result;}
 const metrics=creator=>metricTotals.get(creator.id)||Object.fromEntries(fields.map(k=>[k,0]));
 function rows(){return data.creators.map(c=>({...c,...metrics(c)})).sort((a,b)=>typeof a[sort.key]==='number'?(a[sort.key]-b[sort.key])*sort.direction:String(a[sort.key]||'').localeCompare(String(b[sort.key]||''),'el')*sort.direction);}
 const rate=(value,denominator)=>denominator?((100*value/denominator).toFixed(1).replace('.',',')+'%'):'—';
 const linkUrl=(creator,link)=>'https://primalcore.gr/c/'+creator.code+(link.placement==='default'?'':'/'+link.placement);
 function button(text,action){const b=node('button',text);b.type='button';b.onclick=()=>Promise.resolve(action()).catch(e=>say(e.message));return b;}
 function selectView(campaign){
  $('#directory-view').hidden=campaign;
  $('#campaign-view').hidden=!campaign;
  $('#directory-tab').setAttribute('aria-pressed',String(!campaign));
  $('#campaign-tab').setAttribute('aria-pressed',String(campaign));
  if(!campaign)renderDirectory();
 }
 function renderDirectory(){
  if(!data)return;
  const normalize=value=>String(value??'').normalize('NFD').replace(/\p{Mark}/gu,'').toLocaleLowerCase('el');
  const search=normalize($('#creator-search').value.trim());
  const niche=$('#creator-niche'),choice=niche.value,status=$('#creator-status').value;
  const categories=[...new Set(data.creators.map(c=>c.partner_record?.niche).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'el'));
  niche.replaceChildren(new Option('Όλες οι κατηγορίες',''),...categories.map(category=>new Option(category,category)));
  niche.value=categories.includes(choice)?choice:'';
  const groups=new Map();
  const creators=[...data.creators].sort((a,b)=>a.name.localeCompare(b.name,'el'));
  for(const creator of creators){
   const category=creator.partner_record?.niche||'Χωρίς κατηγορία';
   if((niche.value&&category!==niche.value)||(status&&creator.status!==status))continue;
   if(search&&![creator.name,creator.instagram,creator.city,creator.code,creator.partner_record?.id].some(value=>normalize(value).includes(search)))continue;
   if(!groups.has(category))groups.set(category,[]);
   groups.get(category).push(creator);
  }
  const results=$('#directory-results'),number=[...groups.values()].reduce((sum,group)=>sum+group.length,0);
  $('#directory-count').textContent=number+' από '+creators.length;
  results.replaceChildren();
  if(!number){results.append(node('p','Δεν βρέθηκαν δημιουργοί με αυτά τα φίλτρα.','note'));return;}
  for(const [category,group] of [...groups].sort(([a],[b])=>a.localeCompare(b,'el'))){
   const section=node('section',undefined,'directory-group');
   section.append(node('h3',category+' · '+group.length));
   for(const creator of group){
    const row=button('',()=>openDetail(creator.code));
    row.className='directory-person';
    const avatar=node('span',creator.name.trim().charAt(0).toLocaleUpperCase('el'),'directory-avatar');
    avatar.setAttribute('aria-hidden','true');
    const identity=node('span'),badge=node('span',statusLabel(creator.status),'status-chip');
    badge.dataset.state=creator.status;
    identity.append(node('strong',creator.name),node('small',[creator.code,creator.instagram,creator.city].filter(Boolean).join(' · ')));
    row.append(avatar,identity,badge);
    section.append(row);
   }
   results.append(section);
  }
 }
 function drawSignals(){
  const target=$('#campaign-signals');
  target.replaceChildren();
  for(const creator of data.creators){
   const values=metrics(creator);
   const humanRedirects=values.redirects-values.previews;
   if(humanRedirects<=0||values.landings>0)continue;
   const item=node('li');
   item.append(button(creator.name,()=>openDetail(creator.code)),document.createTextNode(' · '+humanRedirects+' κλικ χωρίς καταγεγραμμένες επισκέψεις.'));
   target.append(item);
  }
  if(!target.children.length)target.append(node('li','Δεν εντοπίστηκαν κλικ χωρίς καταγεγραμμένες επισκέψεις για αυτή την περίοδο.'));
 }
 function drawReports(sums){
  const activity=$('#activity-chart');activity.replaceChildren();const steps=['landings','quiz_starts','quiz_completions','leads','signups'];const max=Math.max(1,...steps.map(k=>sums[k]));
  for(const key of steps){const row=node('div',undefined,'chart-row'),head=node('div',undefined,'chart-label'),track=node('div',undefined,'chart-track'),bar=node('div',undefined,'chart-bar');head.append(node('span',labels[key]),node('strong',sums[key].toLocaleString('el-GR')));bar.style.width=(100*sums[key]/max)+'%';track.setAttribute('aria-hidden','true');track.append(bar);row.append(head,track);activity.append(row);}
  if(!steps.some(k=>sums[k]>0))activity.append(node('p','Οι πρώτες καταγεγραμμένες ενέργειες θα εμφανιστούν εδώ.','empty-caption'));
  const quiz=$('#quiz-completion');
  quiz.replaceChildren();
  if(sums.quiz_starts){
   const meter=node('meter');
   meter.max=sums.quiz_starts;
   meter.value=Math.min(sums.quiz_completions,sums.quiz_starts);
   meter.setAttribute('aria-label','Ποσοστό ολοκλήρωσης τεστ');
   quiz.append(node('p',sums.quiz_completions+' από '+sums.quiz_starts+' · '+rate(sums.quiz_completions,sums.quiz_starts)),meter);
  }else quiz.append(node('p','Καμία έναρξη τεστ στην επιλεγμένη περίοδο.','note'));
  const key=$('#ranking-metric').value,ranking=$('#ranking-chart');ranking.replaceChildren();const score=creator=>key==='conversion'?(creator.landings?creator.leads/creator.landings:0):creator[key];const ranked=rows().sort((a,b)=>score(b)-score(a)||a.name.localeCompare(b.name,'el')).slice(0,5),ceiling=Math.max(...ranked.map(score),0);
  if(!ranked.length||!ceiling){ranking.append(node('p','Δεν υπάρχουν ακόμη αποτελέσματα για αυτή τη μέτρηση.','chart-empty'));return;}
  for(const creator of ranked){const item=button('',()=>openDetail(creator.code));item.className='ranking-row';const head=node('span',undefined,'chart-label'),name=node('span',undefined,'ranking-name'),track=node('span',undefined,'chart-track'),bar=node('span',undefined,'chart-bar');name.append(node('span',creator.name),node('small',creator.code));head.append(name,node('strong',key==='conversion'?rate(creator.leads,creator.landings):score(creator).toLocaleString('el-GR')));bar.style.width=(100*score(creator)/ceiling)+'%';track.setAttribute('aria-hidden','true');track.append(bar);item.append(head,track);ranking.append(item);}
 }
 function render(){
  metricTotals=new Map();for(const row of data.metrics){if(!metricTotals.has(row.creator_id))metricTotals.set(row.creator_id,Object.fromEntries(fields.map(k=>[k,0])));for(const k of fields)metricTotals.get(row.creator_id)[k]+=Number(row[k]||0);}
  $('#dashboard').hidden=false;$('#login-panel').hidden=true;$('#logout').hidden=false;$('#new-creator').hidden=!canWrite();
  const totals=$('#totals');totals.replaceChildren();const sums=Object.fromEntries(fields.map(k=>[k,data.metrics.reduce((n,r)=>n+Number(r[k]||0),0)]));
  $('#creator-count').textContent='Ενεργοί: '+data.creators.filter(c=>c.status==='active').length+' · Σύνολο: '+data.creators.length;
  const date=value=>new Intl.DateTimeFormat('el-GR',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));$('#report-period').textContent=date(appliedFilters.from)+' – '+date(appliedFilters.to)+' · UTC';
  for(const key of ['landings','quiz_completions','leads','signups']){const n=node('div',undefined,'metric');n.append(node('span',labels[key]),node('strong',sums[key].toLocaleString('el-GR')));if(key==='leads')n.append(node('small',sums.landings?rate(sums.leads,sums.landings)+' των επισκέψεων':'Χωρίς καταγεγραμμένες επισκέψεις'));if(key==='quiz_completions')n.append(node('small',sums.quiz_starts?rate(sums.quiz_completions,sums.quiz_starts)+' των ενάρξεων':'Χωρίς ενάρξεις τεστ'));totals.append(n);}
  const secondary=$('#secondary-totals');secondary.replaceChildren();for(const key of ['redirects','previews','quiz_starts','surveys']){const n=node('div');n.append(node('span',labels[key]),node('strong',sums[key].toLocaleString('el-GR')));secondary.append(n);}drawReports(sums);drawSignals();renderDirectory();
  const headings=$('#columns');headings.replaceChildren();const tr=node('tr');for(const[k,label]of [['name','Δημιουργός'],['status','Κατάσταση'],...fields.map(k=>[k,labels[k]]),['lead_rate','Επαφές / επισκέψεις'],['quiz_rate','Ολοκληρώσεις / ενάρξεις τεστ']]){const th=node('th');th.scope='col';if(k.endsWith('_rate'))th.textContent=label;else {const control=button(label,()=>{sort=sort.key===k?{key:k,direction:-sort.direction}:{key:k,direction:1};render();});if(sort.key===k){th.setAttribute('aria-sort',sort.direction===1?'ascending':'descending');const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 16 16');svg.setAttribute('width','14');svg.setAttribute('height','14');svg.setAttribute('aria-hidden','true');svg.classList.add('sort-arrow');if(sort.direction===-1)svg.classList.add('descending');path.setAttribute('d','M4 10l4-4 4 4');path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','2');svg.append(path);control.append(svg);}th.append(control);}tr.append(th);}headings.append(tr);
  const body=$('#rows');body.replaceChildren();for(const creator of rows()){const row=node('tr'),name=node('td');name.append(button(creator.code+' · '+creator.name,()=>openDetail(creator.code)));const state=node('td'),badge=node('span',statusLabel(creator.status),'status-chip');badge.dataset.state=creator.status;state.append(badge);row.append(name,state);for(const k of fields)row.append(node('td',creator[k]));row.append(node('td',rate(creator.leads,creator.landings)),node('td',rate(creator.quiz_completions,creator.quiz_starts)));body.append(row);}
  if(!data.creators.length){const row=node('tr'),td=node('td','Δεν υπάρχουν ακόμη δημιουργοί. Πρόσθεσε τον πρώτο για να δημιουργηθεί ο προσωπικός του σύνδεσμος.');td.colSpan=12;row.append(td);body.append(row);}
  const code=location.pathname.split('/')[3]||location.hash.slice(1);if(code)detail(code);else if(selected)detail(selected);
 }
 function detail(code){const creator=data.creators.find(c=>c.code===code);if(!creator){$('#detail').hidden=true;return;}selected=code;const section=$('#detail');section.hidden=false;section.replaceChildren(node('h2',creator.code+' · '+creator.name));
  section.append(node('p',[statusLabel(creator.status),creator.platform,creator.city,creator.instagram,creator.email].filter(Boolean).join(' · ')));if(creator.notes)section.append(node('p',creator.notes));
  if(creator.partner_record){
   const fields={id:'Κωδικός καταλόγου',alt:'Εναλλακτικό Instagram',followers:'Ακόλουθοι',niche:'Κατηγορία',status:'Κατάσταση επικοινωνίας',reason:'Αιτιολογία',date:'Ημερομηνία επικοινωνίας',followup:'Επανεπικοινωνία',cost:'Κόστος',batch:'Ομάδα',linkcheck:'Έλεγχος προφίλ',countcheck:'Έλεγχος ακολούθων',notes:'Σημειώσεις καταλόγου'};
   const directory=node('details'),list=node('dl');
   directory.append(node('summary','Στοιχεία καταλόγου συνεργατών'),list);
   for(const [key,label] of Object.entries(fields)){
    const value=creator.partner_record[key];
    if(value!==undefined&&value!=='')list.append(node('dt',label),node('dd',String(value)));
   }
   section.append(directory);
  }
  if(canWrite()){const actions=node('div',undefined,'creator-actions');actions.append(button('Επεξεργασία δημιουργού',()=>editCreator(creator)),button(creator.status==='active'?'Απενεργοποίηση':'Ενεργοποίηση',async()=>{await api('PATCH',{entity:'creator',id:creator.id,values:{status:creator.status==='active'?'inactive':'active'}});await load();}),button('Προσθήκη συνδέσμου',()=>editLink(creator)));const remove=button('Διαγραφή δημιουργού',async()=>{
   if(!window.confirm('Να διαγραφεί ο δημιουργός «'+creator.name+'»; Οι προσωπικοί σύνδεσμοι θα απενεργοποιηθούν και τα ιστορικά στατιστικά θα διατηρηθούν.'))return;
   remove.disabled=true;
   try{
    await api('DELETE',{entity:'creator',id:creator.id});
    selected=null;
    section.hidden=true;
    history.replaceState({},'','/admin/creators');
    await load();
    say('Ο δημιουργός διαγράφηκε.');
   }finally{remove.disabled=false;}
  });
  remove.classList.add('creator-delete');
  actions.append(remove);section.append(actions);}
  const title=node('h3','Σύνδεσμοι παρακολούθησης');section.append(title);const links=data.links.filter(l=>l.creator_id===creator.id);
  if(!links.length)section.append(node('p','Δεν υπάρχουν σύνδεσμοι. Πρόσθεσε «default» για /c/'+creator.code+' ή μια θέση δημοσίευσης όπως story01.'));
  for(const link of links){const row=node('div',undefined,'link-row'),anchor=node('a',linkUrl(creator,link));anchor.href=linkUrl(creator,link);anchor.target='_blank';anchor.rel='noopener';const m=data.metrics.find(m=>m.link_id===link.id)||{};
   row.append(anchor,node('span',link.campaign+' · '+link.platform+' · '+(link.enabled?'Ενεργός':'Ανενεργός')+' · '+Number(m.landings||0)+' επισκέψεις · '+Number(m.leads||0)+' επαφές · '+rate(Number(m.leads||0),Number(m.landings||0))),button('Αντιγραφή συνδέσμου',async()=>{await navigator.clipboard.writeText(linkUrl(creator,link));say('Ο σύνδεσμος αντιγράφηκε.');}));
   if(canWrite())row.append(button('Επεξεργασία συνδέσμου',()=>editLink(creator,link)),button(link.enabled?'Απενεργοποίηση':'Ενεργοποίηση',async()=>{const values=Object.fromEntries(['creator_id','placement','campaign','platform','content','destination'].map(k=>[k,link[k]]));await api('PATCH',{entity:'link',id:link.id,values:{...values,enabled:!link.enabled}});await load();}));section.append(row);const counts=node('p',fields.map(k=>labels[k]+': '+Number(m[k]||0)).join(' · ')+' · Επαφές / επισκέψεις: '+rate(Number(m.leads||0),Number(m.landings||0))+' · Ολοκληρώσεις / ενάρξεις τεστ: '+rate(Number(m.quiz_completions||0),Number(m.quiz_starts||0)));counts.className='note';section.append(counts);
  }
 }
 function openDetail(code){history.pushState({},'', '/admin/creators/'+code);detail(code);$('#detail').scrollIntoView({block:'start'});}
 function fill(form,record){form.reset();for(const[k,v]of Object.entries(record||{})){const input=form.elements.namedItem(k);if(input){if(input.type==='checkbox')input.checked=Boolean(v);else input.value=v??'';}}}
 function editCreator(creator){fill($('#creator-form'),creator);$('#creator-form [name=id]').value=creator?.id||'';$('#editor-title').textContent=creator?'Επεξεργασία '+creator.code:'Προσθήκη δημιουργού';$('#editor').hidden=false;$('#link-editor').hidden=true;$('#editor').scrollIntoView({block:'start'});$('#creator-form [name=name]').focus();}
 function editLink(creator,link){const form=$('#link-form');fill(form,link||{creator_id:creator.id,placement:'default',campaign:'prelaunch',platform:creator.platform,content:creator.code+'_default',destination:'quiz',enabled:true});form.elements.id.value=link?.id||'';form.elements.placement.readOnly=Boolean(link);$('#link-editor').hidden=false;$('#editor').hidden=true;$('#link-editor').scrollIntoView({block:'start'});form.elements.placement.focus();}
 async function load(){say('Φόρτωση…');const filters=Object.fromEntries(new FormData($('#filters')));data=await api();appliedFilters=filters;render();say('Τα στοιχεία ενημερώθηκαν.');}
 $('#filters').elements.from.value=new Date(Date.now()-29*86400000).toISOString().slice(0,10);$('#filters').elements.to.value=new Date().toISOString().slice(0,10);
 $('#forgot-password').onclick=()=>{$('#recovery-panel').hidden=false;$('#recovery-request').elements.email.value=$('#login').elements.email.value;$('#recovery-request').elements.email.focus();};
 $('#recovery-request').onsubmit=async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;const email=e.target.elements.email.value.trim();try{await api('POST',{action:'request_reset',email});$('#recovery-finish').hidden=false;$('#recovery-finish').elements.email.value=email;say('Αν το email ανήκει σε ενεργό διαχειριστή, στάλθηκε κωδικός επαναφοράς. Έλεγξε τα εισερχόμενα και τα ανεπιθύμητα.');}catch(error){say(error.message);}finally{button.disabled=false;}};
 $('#recovery-finish').onsubmit=async e=>{e.preventDefault();const f=e.target;if(f.elements.password.value!==f.elements.confirmation.value){say('Οι νέοι κωδικοί δεν ταιριάζουν.');return;}const button=e.submitter;button.disabled=true;try{await api('POST',{action:'finish_reset',email:f.elements.email.value,code:f.elements.code.value,password:f.elements.password.value});f.reset();f.hidden=true;$('#recovery-panel').hidden=true;$('#login').reset();say('Ο κωδικός ενημερώθηκε. Συνδέσου με τον νέο σου κωδικό.');$('#login').elements.email.focus();}catch(error){say(error.message);}finally{button.disabled=false;}};
 $('#login').onsubmit=async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;try{await api('POST',{action:'login',email:e.target.elements.email.value.trim(),password:e.target.elements.password.value,remember:e.target.elements.remember.checked});e.target.reset();await load();}catch(error){say(error.message);}finally{button.disabled=false;}};
 $('#logout').onclick=async()=>{try{await api('POST',{action:'logout'});}catch{}data=null;selected=null;$('#dashboard').hidden=true;$('#login-panel').hidden=false;$('#logout').hidden=true;$('#new-creator').hidden=true;say('Αποσυνδέθηκες.');};
 $('#directory-tab').onclick=()=>selectView(false);
 $('#campaign-tab').onclick=()=>selectView(true);
 $('#creator-search').oninput=renderDirectory;
 $('#creator-niche').onchange=renderDirectory;
 $('#creator-status').onchange=renderDirectory;
 $('#ranking-metric').onchange=()=>render();
 $('#filters').onsubmit=e=>{e.preventDefault();void load().catch(e=>say(e.message));};$('#new-creator').onclick=()=>editCreator();$('#cancel-edit').onclick=()=>$('#editor').hidden=true;$('#cancel-link').onclick=()=>$('#link-editor').hidden=true;
 $('#link-form [name=placement]').addEventListener('input',e=>{const creator=data.creators.find(c=>c.id===$('#link-form').elements.creator_id.value);if(creator&&!$('#link-form').elements.id.value)$('#link-form').elements.content.value=creator.code+'_'+e.target.value;});
 for(const [selector,entity]of [['#creator-form','creator'],['#link-form','link']])$(selector).onsubmit=async e=>{e.preventDefault();const form=e.target,id=form.elements.id.value,values=Object.fromEntries(new FormData(form));delete values.id;if(entity==='creator'){for(const k of ['commission_bps','discount_percent'])values[k]=values[k]===''?null:Number(values[k]);}else values.enabled=form.elements.enabled.checked;e.submitter.disabled=true;try{await api(id?'PATCH':'POST',{entity,...(id?{id}:{}),values});$('#editor').hidden=true;$('#link-editor').hidden=true;await load();say('Αποθηκεύτηκε.');}catch(error){say(error.message);}finally{e.submitter.disabled=false;}};
 $('#export').onclick=()=>{const clean=v=>{let s=String(v??'');if(/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};const columns=['row_type','code','name','status','link_id','placement','campaign',...fields];const records=rows().map(c=>({...c,row_type:'creator'}));const byId=new Map(data.creators.map(c=>[c.id,c]));for(const m of data.metrics){const c=byId.get(m.creator_id);if(c)records.push({...c,...m,row_type:'link'});}const csvLabels={row_type:'Τύπος γραμμής',code:'Κωδικός',name:'Όνομα',status:'Κατάσταση',link_id:'ID συνδέσμου',placement:'Θέση δημοσίευσης',campaign:'Καμπάνια',...labels};const csv=[columns.map(k=>csvLabels[k]||k),...records.map(c=>columns.map(k=>c[k]))].map(row=>row.map(clean).join(',')).join('\r\n');const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download='primal-core-creators.csv';a.click();URL.revokeObjectURL(url);};
 window.addEventListener('popstate',()=>{selected=null;$('#detail').hidden=true;if(data)render();});void load().catch(e=>say(e.message));
})();
