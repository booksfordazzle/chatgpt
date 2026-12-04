'use strict';
(() => {
 const $=selector=>document.querySelector(selector);let data=null,sort={key:'name',direction:1},selected=null,metricTotals=new Map(),appliedFilters=null;
 const fields=['redirects','previews','landings','quiz_starts','quiz_completions','leads','surveys','signups'];
 const labels={redirects:'Αιτήματα ανακατεύθυνσης',previews:'Αναγνωρισμένα bots / προεπισκοπήσεις',landings:'Καταγεγραμμένες επισκέψεις',quiz_starts:'Ενάρξεις τεστ',quiz_completions:'Ολοκληρώσεις τεστ',leads:'Μοναδικές επαφές με email',surveys:'Ολοκληρώσεις έρευνας',signups:'Εγγραφές στη λίστα αναμονής'};
 const statusLabels={prospect:'Προς προσέγγιση',contacted:'Έγινε επικοινωνία',interested:'Ενδιαφέρεται',active:'Ενεργός',inactive:'Ανενεργός'};
 const statusLabel=value=>statusLabels[value]||value;
 const canWrite=()=>data&&data.role!=='viewer';
 const node=(tag,text,className)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;};
 function say(text){
  const status=$('#status');
  status.textContent=text;
  status.classList.toggle('routine-status',['Φόρτωση…','Τα στοιχεία ενημερώθηκαν.'].includes(text));
 }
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
    row.className='directory-person row';
    const avatar=node('span',creator.name.trim().charAt(0).toLocaleUpperCase('el'),'av');
    avatar.setAttribute('aria-hidden','true');
    const identity=node('span',undefined,'grow'),badge=node('span',statusLabel(creator.status),'badge');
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
 const count=value=>Number(value).toLocaleString('el-GR');
 const dayLabel=value=>new Intl.DateTimeFormat('el-GR',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));
 function svg(tag,attributes={},text){
  const element=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,value] of Object.entries(attributes))element.setAttribute(key,value);
  if(text!==undefined)element.textContent=text;
  return element;
 }
 function avatar(creator){
  const item=node('span',creator.name.trim().charAt(0).toLocaleUpperCase('el'),'av');
  item.setAttribute('aria-hidden','true');
  return item;
 }
 function drawCampaignCreators(){
  const target=$('#crl');
  const search=$('#campaign-search').value.trim().toLocaleLowerCase('el'),status=$('#campaign-status').value;
  target.replaceChildren();
  for(const creator of rows()){
   if(status&&creator.status!==status)continue;
   if(![creator.name,creator.code,creator.instagram].some(x=>String(x||'').toLocaleLowerCase('el').includes(search)))continue;
   if(!status&&!search&&creator.status!=='active'&&!fields.some(field=>creator[field]>0))continue;
   const item=button('',()=>openDetail(creator.code));
   item.className='row cl creator-report-row';
   const identity=node('span',undefined,'grow'),values=node('span',undefined,'kv'),badge=node('span',statusLabel(creator.status),'badge');
   badge.dataset.state=creator.status;
   identity.append(node('span',creator.name,'name'),node('span',creator.code+(creator.landings?' · '+rate(creator.leads,creator.landings):''),'meta'));
   for(const [key,label] of [['landings','επισκέψεις'],['leads','email']]){
    const cell=node('div');
    cell.append(node('b',count(creator[key])),node('span',label));
    values.append(cell);
   }
   item.append(avatar(creator),identity,values,badge);
   target.append(item);
  }
  if(!target.children.length)target.append(node('p','Δεν βρέθηκαν δημιουργοί με αυτά τα φίλτρα.','hint'));
 }
 function drawTrend(){
  const target=$('#cl');
  target.replaceChildren();
  if(!Array.isArray(data.landingSeries)){
   target.append(node('p','Η σειρά επισκέψεων δεν είναι διαθέσιμη για αυτή την περίοδο.','hint'));
   return;
  }
  const {from,to}=appliedFilters,dayMs=86400000;
  const start=Date.parse(from),end=Date.parse(to);
  const byDay=new Map(data.landingSeries.map(row=>[row.day,Number(row.landings)]));
  const days=Array.from({length:Math.round((end-start)/dayMs)+1},(_,i)=>new Date(start+i*dayMs).toISOString().slice(0,10));
  const values=days.map(day=>byDay.get(day)||0),peak=Math.max(2,...values);
  const plot=svg('svg',{viewBox:'0 0 400 170',role:'img','aria-label':'Καταγεγραμμένες επισκέψεις ανά ημέρα, '+dayLabel(from)+' έως '+dayLabel(to)});
  const x=i=>30+362*i/Math.max(values.length-1,1),y=value=>146-136*value/peak;
  for(const value of [0,Math.round(peak/2),peak]){
   plot.append(svg('line',{x1:30,x2:392,y1:y(value),y2:y(value),stroke:'var(--line)'}),svg('text',{x:25,y:y(value)+4,'text-anchor':'end',class:'ax'},count(value)));
  }
  const points=values.map((value,i)=>x(i).toFixed(1)+','+y(value).toFixed(1)).join(' ');
  plot.append(svg('polygon',{points:'30,146 '+points+' '+x(values.length-1)+',146',fill:'var(--acc)',opacity:.12}),
   svg('polyline',{points,fill:'none',stroke:'var(--acc)','stroke-width':2.5,'stroke-linecap':'round','stroke-linejoin':'round'}),
   svg('text',{x:30,y:164,class:'ax'},dayLabel(from)),svg('text',{x:392,y:164,class:'ax','text-anchor':'end'},dayLabel(to)));
  if(values.length===1)plot.append(svg('circle',{cx:x(0),cy:y(values[0]),r:3,fill:'var(--acc)'}));
  target.append(plot);
 }
 function drawReports(sums){
  const steps=['landings','quiz_starts','quiz_completions','leads','signups'];
  document.querySelectorAll('#campaign-view .step').forEach((step,i)=>{
   step.querySelector('.n').textContent=count(sums[steps[i]]);
   const percent=sums.landings?Math.min(100,100*sums[steps[i]]/sums.landings):0;
   step.querySelector('.bar').style.background='linear-gradient(90deg,var(--acc) '+percent+'%,var(--line) '+percent+'%)';
  });
  const quiz=$('#quiz-completion'),ratio=sums.quiz_starts?sums.quiz_completions/sums.quiz_starts:0,circumference=2*Math.PI*54;
  const donut=node('div',undefined,'dn'),ring=svg('svg',{viewBox:'0 0 140 140',width:130,height:130,'aria-hidden':'true'});
  ring.append(svg('circle',{cx:70,cy:70,r:54,fill:'none',stroke:'var(--line)','stroke-width':16}),
   svg('circle',{cx:70,cy:70,r:54,fill:'none',stroke:'var(--acc)','stroke-width':16,transform:'rotate(-90 70 70)','stroke-linecap':'round','stroke-dasharray':(circumference*Math.min(1,ratio))+' '+circumference}),
   svg('text',{x:70,y:78,'text-anchor':'middle',fill:'var(--ink)','font-size':26,'font-weight':700},sums.quiz_starts?Math.round(ratio*100)+'%':'—'));
  const detail=node('div',undefined,'big');
  detail.append(node('b',count(sums.quiz_completions)+' από '+count(sums.quiz_starts)),document.createTextNode('ολοκλήρωσαν το τεστ που ξεκίνησαν'));
  donut.append(ring,detail);quiz.replaceChildren(donut);
  const key=$('#ranking-metric').value,ranking=$('#ranking-chart');
  const score=creator=>key==='conversion'?(creator.landings?creator.leads/creator.landings:0):creator[key];
  const ranked=rows().filter(creator=>score(creator)>0).sort((a,b)=>score(b)-score(a)||a.name.localeCompare(b.name,'el')).slice(0,5);
  ranking.replaceChildren();
  if(!ranked.length)ranking.append(node('p','Δεν υπάρχουν ακόμη αποτελέσματα για αυτή τη μέτρηση.','hint'));
  ranked.forEach((creator,i)=>{
   const item=button('',()=>openDetail(creator.code));item.className='tp';
   const name=node('span',undefined,'grow'),track=node('span',undefined,'tr'),bar=node('i');
   track.style.display='block';bar.style.width=100*score(creator)/score(ranked[0])+'%';
   track.append(bar);
   name.append(node('span',creator.name,'nm2'),track);
   item.append(node('span',String(i+1),'rk'),avatar(creator),name,node('b',key==='conversion'?rate(creator.leads,creator.landings):count(score(creator))));
   ranking.append(item);
  });
  drawTrend();
  drawCampaignCreators();
 }
 function render(){
  metricTotals=new Map();for(const row of data.metrics){if(!metricTotals.has(row.creator_id))metricTotals.set(row.creator_id,Object.fromEntries(fields.map(k=>[k,0])));for(const k of fields)metricTotals.get(row.creator_id)[k]+=Number(row[k]||0);}
  $('#dashboard').hidden=false;$('#login-panel').hidden=true;$('#logout').hidden=false;$('#new-creator').hidden=!canWrite();
  const totals=$('#totals');const sums=Object.fromEntries(fields.map(k=>[k,data.metrics.reduce((n,r)=>n+Number(r[k]||0),0)]));
  $('#creator-count').textContent='Ενεργοί: '+data.creators.filter(c=>c.status==='active').length+' · Σύνολο: '+data.creators.length;
  const date=value=>new Intl.DateTimeFormat('el-GR',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));$('#report-period').textContent=date(appliedFilters.from)+' – '+date(appliedFilters.to)+' · UTC';
  const keys=['landings','quiz_completions','leads','signups'];
  totals.querySelectorAll('.kc').forEach((cell,index)=>{cell.querySelector('b').textContent=count(sums[keys[index]]);});
  $('#s1').textContent=sums.quiz_starts?rate(sums.quiz_completions,sums.quiz_starts)+' των ενάρξεων':'Χωρίς ενάρξεις τεστ';
  $('#s2').textContent=sums.landings?rate(sums.leads,sums.landings)+' των επισκέψεων':'Χωρίς καταγεγραμμένες επισκέψεις';
  drawReports(sums);drawSignals();renderDirectory();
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
 $('#dashboard-help').onclick=()=>$('#dashboard-help-dialog').showModal();
 $('#campaign-search').oninput=drawCampaignCreators;
 $('#campaign-status').onchange=drawCampaignCreators;
 document.addEventListener('click',event=>{
  const control=event.target.closest('#campaign-view .i'),tip=$('#tip');
  if(!control||(!tip.hidden&&tip.dataset.anchor===control.dataset.t)){
   tip.hidden=true;tip.style.display='none';return;
  }
  tip.dataset.anchor=control.dataset.t;
  tip.textContent=control.dataset.t;
  tip.hidden=false;tip.style.display='block';
  const position=control.getBoundingClientRect();
  tip.style.left=Math.max(8,Math.min(position.left-20,innerWidth-tip.offsetWidth-8))+'px';
  tip.style.top=Math.max(8,Math.min(position.bottom+8,innerHeight-tip.offsetHeight-8))+'px';
 });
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
