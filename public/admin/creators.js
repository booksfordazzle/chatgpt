import {creatorDemo} from './creator-demo.js';
import {mountCreatorPartners} from './creator-partners.js';
(() => {
 const $=selector=>document.querySelector(selector);let data=null,selected=null,metricTotals=new Map(),appliedFilters=null;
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
 async function api(method='GET',payload){const query=new URLSearchParams(new FormData($('#filters')));const r=await fetch('/api/creator-admin'+(method==='GET'?'?'+query:''),{method,credentials:'same-origin',headers:{'Content-Type':'application/json'},body:payload===undefined?undefined:JSON.stringify(payload)});const result=await r.json();if(!r.ok||!result.ok){if(r.status===401){$('#login-panel').hidden=false;$('#dashboard').hidden=true;$('#logout').hidden=true;$('#new-creator').hidden=true;}throw Error(r.status===429?'Πολλές προσπάθειες. Περίμενε '+Math.max(1,Math.ceil(Number(r.headers.get('Retry-After')||600)/60))+' λεπτά πριν δοκιμάσεις ξανά.':r.status===403?'Απαιτούνται δικαιώματα διαχειριστή.':r.status===409?'Η εγγραφή άλλαξε. Ανανέωσε τη σελίδα και δοκίμασε ξανά.':r.status===400?'Έλεγξε τα στοιχεία της φόρμας.':r.status===401?(payload?.action==='finish_reset'?'Ο κωδικός επαναφοράς είναι λάθος ή έχει λήξει. Ζήτησε νέο κωδικό.':payload?.action==='login'?'Το email ή ο κωδικός δεν έγινε δεκτός. Επίλεξε «Ξέχασες τον κωδικό;» αν χρειάζεται.':'Συνδέσου για να συνεχίσεις.'):'Το αίτημα δεν επιβεβαιώθηκε. Έλεγξε τη σύνδεση της υπηρεσίας ή δοκίμασε αργότερα.');}return result;}
 const metrics=creator=>metricTotals.get(creator.id)||Object.fromEntries(fields.map(k=>[k,0]));
 function rows(){return data.creators.map(creator=>({...creator,...metrics(creator)})).sort((a,b)=>a.name.localeCompare(b.name,'el'));}
 const rate=(value,denominator)=>denominator?((100*value/denominator).toFixed(1).replace('.',',')+'%'):'—';
 const linkUrl=(creator,link)=>'https://primalcore.gr/c/'+creator.code+(link.placement==='default'?'':'/'+link.placement);
 function button(text,action){const b=node('button',text);b.type='button';b.onclick=()=>Promise.resolve(action()).catch(e=>say(e.message));return b;}
 const count=value=>Number(value).toLocaleString('el-GR');
 const sumRows=list=>Object.fromEntries(fields.map(key=>[key,(list||[]).reduce((sum,row)=>sum+(Number(row[key])||0),0)]));
 const prior=creator=>sumRows(data.previousMetrics?.filter(row=>row.creator_id===creator.id));
 const costPerEmail=(creator,leads)=>creator.cost>0&&leads>0?(creator.cost/leads).toLocaleString('el-GR',{minimumFractionDigits:2,maximumFractionDigits:2})+' €':'—';
 function deltaText(current,previous,fixed,showContext=false){
  if(fixed===undefined&&!previous)return current>0?node('span','νέο','up'):null;
  const delta=fixed??Math.round(100*(current-previous)/previous);
  const marker=node('span',(delta>=0?'▲ +':'▼ ')+Math.abs(delta)+'%',delta>=0?'up':'dn2');
  if(!showContext)return marker;
  const label=node('span');
  label.append(marker,document.createTextNode(' vs προηγ.'));
  return label;
 }
 function selectView(campaign){
  $('#directory-view').hidden=campaign;
  $('#campaign-view').hidden=!campaign;
  $('#directory-tab').setAttribute('aria-pressed',String(!campaign));
  $('#campaign-tab').setAttribute('aria-pressed',String(campaign));
  if(campaign&&data)drawTrend();
  if(!campaign&&data)renderPartners(data.creators,canWrite());
 }
 function drawSignals(){
  const target=$('#campaign-signals');
  target.replaceChildren();
  if(data.demo)target.append(node('li','ℹ️ Δείγμα δεδομένων: τα νούμερα είναι ενδεικτικά.'));
  for(const alert of data.alerts||[]){
   const item=node('li');
   const copy=alert.kind==='clicks' ? ['⚠️ ',': '+alert.count+' κλικ αλλά 0 επισκέψεις. Ίσως χαλασμένος σύνδεσμος ή μόνο bots.'] :
    alert.kind==='inactive' ? ['💤 ',': καμία ενέργεια εδώ και '+alert.count+' ημέρες. Ίσως χρειάζεται ένα μήνυμα υπενθύμισης.'] :
    ['⭐ ',': μετατροπή '+rate(alert.ratio,1)+' (μέσος όρος '+rate(alert.average,1)+'). Αξίζει περισσότερη συνεργασία.'];
   item.append(copy[0],node('b',alert.name),copy[1]);
   target.append(item);
  }
  if(!target.children.length)target.append(node('li','✅ Δεν υπάρχει κάτι που χρειάζεται προσοχή.'));
 }
 function creatorName(creator){
  const handle=String(creator.instagram||'').replace(/^@/,'');
  if(!/^[A-Za-z0-9._]{1,30}$/.test(handle))return node('span',creator.name);
  const link=node('a',creator.name);
  link.href='https://instagram.com/'+handle;
  link.target='_blank';
  link.rel='noopener';
  return link;
 }
 function avatar(creator){
  const item=node('span',creator.name.trim().charAt(0).toLocaleUpperCase('el'),'av');
  if(creator.avatar_url==='/api/creator-admin?avatar='+creator.id){
   const image=node('img');
   image.alt='';
   image.loading='lazy';
   image.src=creator.avatar_url;
   image.addEventListener('load',()=>item.replaceChildren(image),{once:true});
  }
  item.setAttribute('aria-hidden','true');
  return item;
 }
 let expanded=false;
 function drawCampaignCreators(){
  const target=$('#crl'),search=$('#campaign-search').value.trim().toLocaleLowerCase('el'),status=$('#campaign-status').value;
  const all=rows().filter(creator=>(!status||creator.status===status)&&[creator.name,creator.code,creator.instagram].some(x=>String(x||'').toLocaleLowerCase('el').includes(search)))
   .sort((a,b)=>Number(b.status==='active')-Number(a.status==='active')||b.leads-a.leads||a.name.localeCompare(b.name,'el'));
  target.replaceChildren();
  for(const creator of (expanded?all:all.slice(0,8))){
   const item=node('div',undefined,'row cl creator-report-row');
   item.setAttribute('role','button');item.tabIndex=0;
   item.onclick=event=>{if(!event.target.closest('a'))openDetail(creator.code);};
   item.onkeydown=event=>{if(event.target===item&&['Enter',' '].includes(event.key)){event.preventDefault();openDetail(creator.code);}};
   const identity=node('span',undefined,'grow'),values=node('span',undefined,'kv'),badge=node('span',statusLabel(creator.status),'badge'),name=node('span',undefined,'name');
   badge.dataset.state=creator.status;name.append(creatorName(creator));
   identity.append(name,node('span',creator.code+(creator.landings?' · '+rate(creator.leads,creator.landings):''),'meta'));
   const old=prior(creator);
   for(const [index,[key,label]] of [['landings','επισκέψεις'],['leads','email']].entries()){
    const cell=node('div');
    const value=node('b',count(creator[key]));
    value.setAttribute('aria-label',label+': '+count(creator[key]));
    if(!creator[key])cell.classList.add('creator-zero');
    cell.append(value);
    const delta=deltaText(creator[key],old[key],creator.demoDelta?.[index]);
    if(delta)cell.append(delta);
    values.append(cell);
   }
   item.append(avatar(creator),identity,values,badge);
   target.append(item);
  }
  $('.creator-list-columns').hidden=!all.length;
  const more=$('#expand-creators');
  more.hidden=all.length<=8;
  more.textContent=expanded?'Δες λιγότερους':'Δες όλους ('+all.length+')';
  if(!target.children.length)target.append(node('p','Δεν βρέθηκαν δημιουργοί με αυτά τα φίλτρα.','hint'));
 }
 const dateLabel=value=>new Intl.DateTimeFormat('el-GR',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));
 const dayLabel=value=>new Intl.DateTimeFormat('el-GR',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));
 function svg(tag,attributes={},text){
  const element=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,value] of Object.entries(attributes))element.setAttribute(key,value);
  if(text!==undefined)element.textContent=text;
  return element;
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
  const width=Math.max(240,target.clientWidth||400);
  const buckets=days.length>30?Math.ceil(days.length/30):1;
  const values=data.demo?data.landingSeries.map(row=>Number(row.landings)):[];
  if(!data.demo)for(let i=0;i<days.length;i+=buckets)values.push(days.slice(i,i+buckets).reduce((sum,day)=>sum+(byDay.get(day)||0),0));
  const peak=Math.max(2,...values),right=width-8;
  const plot=svg('svg',{viewBox:'0 0 '+width+' 170',width,height:170,role:'img','aria-label':'Καταγεγραμμένες επισκέψεις ανά ημέρα, '+dayLabel(from)+' έως '+dayLabel(to)});
  const x=i=>30+(right-30)*i/Math.max(values.length-1,1),y=value=>146-136*value/peak;
  for(const value of [0,Math.round(peak/2),peak]){
   plot.append(svg('line',{x1:30,x2:right,y1:y(value),y2:y(value),stroke:'var(--line)'}),svg('text',{x:25,y:y(value)+4,'text-anchor':'end',class:'ax'},count(value)));
  }
  const points=values.map((value,i)=>x(i).toFixed(1)+','+y(value).toFixed(1)).join(' ');
  plot.append(svg('polygon',{points:'30,146 '+points+' '+x(values.length-1)+',146',fill:'var(--acc)',opacity:.12}),
   svg('polyline',{points,fill:'none',stroke:'var(--acc)','stroke-width':2.5,'stroke-linecap':'round','stroke-linejoin':'round'}),
   svg('text',{x:30,y:164,class:'ax'},dayLabel(from)),svg('text',{x:right,y:164,class:'ax','text-anchor':'end'},dayLabel(to)));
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
  $('#creator-count').textContent='Ενεργοί: '+data.creators.filter(c=>c.status==='active').length+' · Σύνολο: '+data.creators.length+' · '+dateLabel(appliedFilters.from)+' – '+dateLabel(appliedFilters.to)+' · UTC';
  $('#report-period').textContent=dateLabel(appliedFilters.from)+' – '+dateLabel(appliedFilters.to)+' ▾';
  const previous=sumRows(data.previousMetrics);
  const keys=['landings','quiz_completions','leads','signups'];
  totals.querySelectorAll('.kc').forEach((cell,index)=>{
   const key=keys[index],small=cell.querySelector('small');
   cell.querySelector('b').textContent=count(sums[key]);
   small.replaceChildren();
   const empty=key==='quiz_completions'&&!sums.quiz_starts?'Χωρίς ενάρξεις τεστ':key==='leads'&&!sums.landings?'Χωρίς καταγεγραμμένες επισκέψεις':'';
   if(empty)small.textContent=empty;
   else{
    const delta=deltaText(sums[key],previous[key],data.demo?[12,-5,8,21][index]:undefined,true);
    if(delta)small.append(delta);
   }
  });
  $('#ce').textContent=data.demo?'Ενδεικτικά δεδομένα.':'';
  drawReports(sums);drawSignals();
  if(!$('#directory-view').hidden)renderPartners(data.creators,canWrite());
  const headings=$('#columns'),body=$('#rows'),heading=node('tr');
  for(const name of ['Δημιουργός','Κλικ','Bots','Επισκέψεις','Ενάρξεις','Ολοκληρώσεις','Email','Έρευνα','Λίστα','Κόστος €','€ / email']){
   const column=node('th',name);column.scope='col';heading.append(column);
  }
  headings.replaceChildren(heading);
  body.replaceChildren();
  for(const creator of rows()){
   const row=node('tr');
   for(const value of [creator.code+' · '+creator.name,...fields.map(key=>count(creator[key])),creator.cost??'—',costPerEmail(creator,creator.leads)])row.append(node('td',value));
   body.append(row);
  }
  const code=location.pathname.split('/')[3]||location.hash.slice(1);if(code)detail(code);else if(selected)detail(selected);else if($('#detail').open)$('#detail').close();
 }
 function dialogStatus(dialog){
  const status=node('p',undefined,'dialog-error');
  status.setAttribute('role','status');
  dialog.append(status);
  return status;
 }
 function uploadAvatar(creator,dialog){
  const file=node('input',undefined,'avatar-file');
  file.type='file';file.accept='image/png,image/jpeg,image/webp';
  const imageButton=button('',()=>file.click());
  imageButton.className='avatar-upload av ed';
  imageButton.setAttribute('aria-label','Αλλαγή φωτογραφίας');
  imageButton.append(avatar(creator));
  file.onchange=async()=>{
   const picture=file.files[0];
   if(!picture)return;
   imageButton.disabled=true;
   try{
    if(picture.size>2*1024*1024||!['image/png','image/jpeg','image/webp'].includes(picture.type))throw Error('Επίλεξε εικόνα PNG, JPEG ή WebP έως 2 MB.');
    const bitmap=await createImageBitmap(picture);
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
    const edge=Math.min(bitmap.width,bitmap.height);
    canvas.getContext('2d').drawImage(bitmap,(bitmap.width-edge)/2,(bitmap.height-edge)/2,edge,edge,0,0,256,256);
    bitmap.close();
    const encoded=canvas.toDataURL('image/webp',.82);
    if(!encoded.startsWith('data:image/webp;base64,'))throw Error('Ο browser δεν μπόρεσε να μετατρέψει τη φωτογραφία.');
    await api('PATCH',{entity:'avatar',id:creator.id,image:encoded.split(',')[1]});
    await load();
   }catch(error){dialog.querySelector('.dialog-error').textContent=error.message;}
   finally{imageButton.disabled=false;}
  };
  return [imageButton,file];
 }
 function detail(code){
  const creator=data.creators.find(c=>c.code===code),section=$('#detail');
  if(!creator){if(section.open)section.close();return;}
  selected=code;
  section.replaceChildren();
  const head=node('div',undefined,'detail-heading'),title=node('h2');
  title.append(creatorName(creator));
  head.append(...(canWrite()?uploadAvatar(creator,section):[avatar(creator)]),title);
  section.append(head,node('p',creator.code+' · Ενέργειες επισκεπτών','hint'),node('p','Συνολικές ενέργειες στην επιλεγμένη περίοδο.','hint'));
  const statistics=metrics(creator);
  for(const key of ['landings','quiz_starts','quiz_completions','leads','signups']){
   const row=node('div',undefined,'ds'),name=node('div'),track=node('div',undefined,'tr'),bar=node('i');
   name.append(node('span',labels[key]),node('b',count(statistics[key])));
   bar.style.width=Math.min(100,100*statistics[key]/(statistics.landings||1))+'%';
   track.append(bar);row.append(name,track);section.append(row);
  }
  const efficacy=node('div',undefined,'kp ef');
  for(const [label,value] of [['Επισκέψεις → email',rate(statistics.leads,statistics.landings)],['Τεστ → ολοκλήρωση',rate(statistics.quiz_completions,statistics.quiz_starts)],['Κόστος ανά email',costPerEmail(creator,statistics.leads)]]){
   const cell=node('div',undefined,'kc');cell.append(node('span',label),node('b',value));efficacy.append(cell);
  }
  section.append(efficacy,node('p','Μετατροπή = ποσοστό όσων έφτασαν στο επόμενο βήμα. Μεγαλύτερο ποσοστό = ποιοτικότερη κίνηση.','hint detail-merged-note'));
  const costLabel=node('label','Κόστος συνεργασίας (€)'),cost=node('input');
  cost.type='number';cost.min=0;cost.max=1000000;cost.step='.01';cost.value=creator.cost??'';cost.readOnly=!canWrite();
  cost.onchange=async()=>{
   try{
    if(!cost.reportValidity())return;
    await api('PATCH',{entity:'creator',id:creator.id,values:{cost:cost.value===''?null:Number(cost.value)}});
    await load();
   }catch(error){section.querySelector('.dialog-error').textContent=error.message;}
  };
  costLabel.append(cost);section.append(costLabel);
  const links=data.links.filter(link=>link.creator_id===creator.id),personal=links.find(link=>link.placement==='default');
  const canShare=link=>creator.status==='active'&&link.enabled;
  const unavailableReason=link=>creator.status!=='active'?'Ενεργοποίησε τον δημιουργό πριν κοινοποιήσεις τον σύνδεσμο.':!link.enabled?'Ενεργοποίησε τον σύνδεσμο πριν τον κοινοποιήσεις.':'';
  if(personal){
   const label=node('label','Προσωπικός σύνδεσμος');label.htmlFor='personal-link';
   const row=node('div',undefined,'lk'),address=node('input');
   address.id='personal-link';address.readOnly=true;address.value=linkUrl(creator,personal);
   const copy=button('Αντιγραφή',async()=>{await navigator.clipboard.writeText(address.value);copy.textContent='Αντιγράφηκε ✓';});
   copy.className='soft';copy.disabled=!canShare(personal);row.append(address,copy);section.append(label,row);
   if(copy.disabled)section.append(node('p',unavailableReason(personal),'hint'));
  }
  const record=creator.partner_record||{},catalog=node('details'),list=node('dl');
  catalog.append(node('summary','Στοιχεία καταλόγου'),list);
  const catalogFields={'Πόλη':creator.city,'Email':creator.email,'Κατηγορία':record.niche,'Ακόλουθοι':record.followers,'Εναλλακτικό Instagram':record.alt,'Κατάσταση επικοινωνίας':record.status,'Έλεγχος προφίλ':record.linkcheck,'Έλεγχος ακολούθων':record.countcheck,'Ημερομηνία επικοινωνίας':record.date,'Επανεπικοινωνία':record.followup,'Αιτιολογία':record.reason,'Κωδικός καταλόγου':record.id,'Ομάδα':record.batch,'Σημειώσεις':creator.notes||record.notes};
  for(const [label,value] of Object.entries(catalogFields))if(value)list.append(node('dt',label),node('dd',String(value)));
  if(list.children.length)section.append(catalog);
  if(canWrite()){
   const actions=node('div',undefined,'actions');
   actions.append(button('Επεξεργασία δημιουργού',()=>editCreator(creator)),button(creator.status==='active'?'Απενεργοποίηση':'Ενεργοποίηση',async()=>{await api('PATCH',{entity:'creator',id:creator.id,values:{status:creator.status==='active'?'inactive':'active'}});await load();}),button('Προσθήκη συνδέσμου',()=>editLink(creator)));
   for(const action of actions.children)action.classList.add('soft');
   section.append(actions);
  }
  const tracking=node('details');
  tracking.append(node('summary','Σύνδεσμοι παρακολούθησης'));
  for(const link of links){
   const shareable=canShare(link),url=linkUrl(creator,link);
   const row=node('div',undefined,'link-row'),address=node(shareable?'a':'span',url);
   if(shareable){address.href=url;address.target='_blank';address.rel='noopener';}
   const copy=button('Αντιγραφή συνδέσμου',async()=>{await navigator.clipboard.writeText(url);section.querySelector('.dialog-error').textContent='Ο σύνδεσμος αντιγράφηκε.';});
   copy.disabled=!shareable;
   const m=data.metrics.find(m=>m.link_id===link.id)||{};
   row.append(address,node('span',link.campaign+' · '+link.platform+' · '+(shareable?'Ενεργός':'Μη διαθέσιμος')+' · '+Number(m.landings||0)+' επισκέψεις · '+Number(m.leads||0)+' επαφές'),copy);
   if(canWrite())row.append(button('Επεξεργασία συνδέσμου',()=>editLink(creator,link)),button(link.enabled?'Απενεργοποίηση':'Ενεργοποίηση',async()=>{const values=Object.fromEntries(['creator_id','placement','campaign','platform','content','destination'].map(k=>[k,link[k]]));await api('PATCH',{entity:'link',id:link.id,values:{...values,enabled:!link.enabled}});await load();}));
   tracking.append(row);
  }
  section.append(tracking);
  const footer=node('div',undefined,'actions'),feedback=dialogStatus(section);
  if(canWrite()){
   let deadline=0,timer;
   const remove=button('Διαγραφή δημιουργού',async()=>{
    if(Date.now()>deadline){
     deadline=Date.now()+3000;remove.textContent='Σίγουρα; Πάτα ξανά';
     timer=setTimeout(()=>{remove.textContent='Διαγραφή δημιουργού';},3000);return;
    }
    clearTimeout(timer);
    deadline=0;remove.disabled=true;
    try{await api('DELETE',{entity:'creator',id:creator.id});section.close();await load();say('Ο δημιουργός διαγράφηκε.');}
    catch(error){feedback.textContent=error.message;remove.textContent='Διαγραφή δημιουργού';}
    finally{remove.disabled=false;}
   });
   remove.classList.add('danger','creator-delete');footer.append(remove);
  }
  const close=button('Κλείσιμο',()=>section.close());close.className='ghost';footer.append(close);section.append(footer);
  if(!section.open)section.showModal();
 }
 function openDetail(code){
  const url=new URL(location.href);url.pathname='/admin/creators/'+code;url.hash='';
  if(url.href!==location.href)history.pushState({},'',url);
  detail(code);
 }
 function fill(form,record){form.reset();for(const[k,v]of Object.entries(record||{})){const input=form.elements.namedItem(k);if(input){if(input.type==='checkbox')input.checked=Boolean(v);else input.value=v??'';}}}
 function editCreator(creator){
  const form=$('#creator-form'),dialog=$('#editor');
  fill(form,creator);
  form.elements.id.value=creator?.id||'';
  $('#editor-title').textContent=creator?'Επεξεργασία δημιουργού':'Νέος δημιουργός';
  form.querySelectorAll('.edit-only').forEach(field=>{field.hidden=!creator;field.querySelector('input,select').disabled=!creator;});
  $('#creator-affiliate-options').disabled=!creator;
  const preview=$('#creator-link-preview');
  preview.value=creator?linkUrl(creator,{placement:'default'}):'';
  preview.placeholder='Ο σύνδεσμος δημιουργείται στην αποθήκευση.';
  form.querySelectorAll('[data-existing]').forEach(option=>{option.hidden=!creator&&option.value!==form.elements.status.value;});
  if(!dialog.open)dialog.showModal();
 }
 function editLink(creator,link){
  const form=$('#link-form');
  fill(form,link||{creator_id:creator.id,placement:'default',campaign:'prelaunch',platform:creator.platform,content:creator.code+'_default',destination:'quiz',enabled:true});
  form.elements.id.value=link?.id||'';form.elements.placement.readOnly=Boolean(link);
  if(!$('#link-editor').open)$('#link-editor').showModal();
 }
 const day=86400000;
 const iso=date=>new Date(date).toISOString().slice(0,10);
 const dateParam=(params,key,fallback)=>{
  const value=params.get(key);
  return /^\d{4}-\d{2}-\d{2}$/.test(value||'')&&Number.isFinite(Date.parse(value))&&iso(Date.parse(value))===value?value:fallback;
 };
 const filterForm=$('#filters'),initial=new URLSearchParams(location.search);
 const today=Date.now();
 filterForm.elements.from.value=dateParam(initial,'from',iso(today-29*day));
 filterForm.elements.to.value=dateParam(initial,'to',iso(today));
 if(filterForm.elements.from.value>filterForm.elements.to.value||Date.parse(filterForm.elements.to.value)-Date.parse(filterForm.elements.from.value)>366*day){
  filterForm.elements.from.value=iso(today-29*day);filterForm.elements.to.value=iso(today);
 }
 async function load(){
  say('Φόρτωση…');
  const filters=Object.fromEntries(new FormData(filterForm));
  const live=await api();
  data=initial.get('demo')==='1'?creatorDemo(filters.from,filters.to):live;
  appliedFilters=filters;
  render();say('Τα στοιχεία ενημερώθηκαν.');
 }
 $('#report-period').onclick=()=>$('#period-dialog').showModal();
 $('#cancel-period').onclick=()=>{
  Object.assign(filterForm.elements.from,{value:appliedFilters.from});
  Object.assign(filterForm.elements.to,{value:appliedFilters.to});
  $('#period-dialog').close();
 };
 $('#period-dialog').addEventListener('close',()=>{
  if(appliedFilters){filterForm.elements.from.value=appliedFilters.from;filterForm.elements.to.value=appliedFilters.to;}
 });
 for(const control of document.querySelectorAll('#period-dialog [data-days]'))control.onclick=()=>{
  const now=new Date(),year=now.getUTCFullYear(),month=now.getUTCMonth(),kind=control.dataset.days;
  let from,to=Date.parse(iso(now));
  if(kind==='month')from=Date.UTC(year,month,1);
  else if(kind==='previous'){from=Date.UTC(year,month-1,1);to=Date.UTC(year,month,1)-day;}
  else from=to-(Number(kind)-1)*day;
  filterForm.elements.from.value=iso(from);filterForm.elements.to.value=iso(to);
 };
 $('#detail').addEventListener('close',()=>{
  selected=null;
  const url=new URL(location.href);url.pathname='/admin/creators';url.hash='';
  history.replaceState({},'',url);
 });
 let resizeTimer;
 window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(data&&!$('#campaign-view').hidden)drawTrend();},150);});
 $('#forgot-password').onclick=()=>{$('#recovery-panel').hidden=false;$('#recovery-request').elements.email.value=$('#login').elements.email.value;$('#recovery-request').elements.email.focus();};
 $('#recovery-request').onsubmit=async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;const email=e.target.elements.email.value.trim();try{await api('POST',{action:'request_reset',email});$('#recovery-finish').hidden=false;$('#recovery-finish').elements.email.value=email;say('Αν το email ανήκει σε ενεργό διαχειριστή, στάλθηκε κωδικός επαναφοράς. Έλεγξε τα εισερχόμενα και τα ανεπιθύμητα.');}catch(error){say(error.message);}finally{button.disabled=false;}};
 $('#recovery-finish').onsubmit=async e=>{e.preventDefault();const f=e.target;if(f.elements.password.value!==f.elements.confirmation.value){say('Οι νέοι κωδικοί δεν ταιριάζουν.');return;}const button=e.submitter;button.disabled=true;try{await api('POST',{action:'finish_reset',email:f.elements.email.value,code:f.elements.code.value,password:f.elements.password.value});f.reset();f.hidden=true;$('#recovery-panel').hidden=true;$('#login').reset();say('Ο κωδικός ενημερώθηκε. Συνδέσου με τον νέο σου κωδικό.');$('#login').elements.email.focus();}catch(error){say(error.message);}finally{button.disabled=false;}};
 $('#login').onsubmit=async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;try{await api('POST',{action:'login',email:e.target.elements.email.value.trim(),password:e.target.elements.password.value,remember:e.target.elements.remember.checked});e.target.reset();await load();}catch(error){say(error.message);}finally{button.disabled=false;}};
 $('#logout').onclick=async()=>{try{await api('POST',{action:'logout'});}catch{}data=null;selected=null;$('#dashboard').hidden=true;$('#login-panel').hidden=false;$('#logout').hidden=true;$('#new-creator').hidden=true;say('Αποσυνδέθηκες.');};
 const renderPartners=mountCreatorPartners($('#directory-view'),{
  edit:code=>openDetail(code),
  add:()=>editCreator(),
  update:async(id,field,value)=>{
   const response=await api('PATCH',{entity:'outreach',id,field,value});
   const index=data.creators.findIndex(creator=>creator.id===id);
   if(index!==-1)data.creators[index]=response.record;
   return response.record;
  }
 });
 $('#dashboard-help').onclick=()=>$('#dashboard-help-dialog').showModal();
 $('#close-help').onclick=()=>$('#dashboard-help-dialog').close();
 $('#campaign-search').oninput=$('#campaign-status').onchange=()=>{expanded=false;drawCampaignCreators();};
 document.addEventListener('click',event=>{
  const control=event.target.closest('#dashboard .i'),tip=$('#tip');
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
 $('#expand-creators').onclick=()=>{expanded=!expanded;drawCampaignCreators();};
 $('#ranking-metric').onchange=()=>render();
 filterForm.onsubmit=async event=>{
  event.preventDefault();
  const error=$('#period-error');
  if(filterForm.elements.from.value>filterForm.elements.to.value){error.textContent='Έλεγξε τις ημερομηνίες.';return;}
  try{
   await load();
   const url=new URL(location.href);
   url.searchParams.set('from',appliedFilters.from);url.searchParams.set('to',appliedFilters.to);
   history.replaceState({},'',url);
   error.textContent='';
   $('#period-dialog').close();
  }catch(e){error.textContent=e.message;}
 };
 $('#new-creator').onclick=()=>editCreator();
 $('#cancel-edit').onclick=()=>$('#editor').close();
 $('#cancel-link').onclick=()=>$('#link-editor').close();
 $('#link-form [name=placement]').addEventListener('input',e=>{const creator=data.creators.find(c=>c.id===$('#link-form').elements.creator_id.value);if(creator&&!$('#link-form').elements.id.value)$('#link-form').elements.content.value=creator.code+'_'+e.target.value;});
 for(const [selector,entity] of [['#creator-form','creator'],['#link-form','link']])$(selector).onsubmit=async event=>{
  event.preventDefault();
  const form=event.target,id=form.elements.id.value,values=Object.fromEntries(new FormData(form)),dialog=form.closest('dialog');
  const feedback=dialog.querySelector('.dialog-error');
  feedback.textContent='';
  delete values.id;
  if(entity==='creator'){
   const raw=values.instagram.trim();
   const handle=raw.replace(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\//i,'').replace(/^@/,'').split(/[/?#]/,1)[0];
   if(raw&&!/^[A-Za-z0-9._]{1,30}$/.test(handle)){feedback.textContent='Έλεγξε τον λογαριασμό Instagram.';return;}
   values.instagram=handle;
   for(const key of ['commission_bps','discount_percent','cost'])if(Object.hasOwn(values,key))values[key]=values[key]===''?null:Number(values[key]);
  }else values.enabled=form.elements.enabled.checked;
  event.submitter.disabled=true;
  try{
   const result=await api(id?'PATCH':'POST',{entity,...(id?{id}:{}),values});
   dialog.close();
   await load();
   if(entity==='creator'&&!id&&result.record?.code)openDetail(result.record.code);
   say('Αποθηκεύτηκε.');
  }catch(error){feedback.textContent=error.message;}
  finally{event.submitter.disabled=false;}
 };
 $('#export').onclick=()=>{const clean=v=>{let s=String(v??'');if(/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};const columns=['row_type','code','name','status','link_id','placement','campaign',...fields,'cost','cost_per_email'];const records=rows().map(c=>({...c,row_type:'creator',cost_per_email:costPerEmail(c,c.leads)}));const byId=new Map(data.creators.map(c=>[c.id,c]));for(const m of data.metrics){const c=byId.get(m.creator_id);if(c)records.push({...c,...m,row_type:'link'});}const csvLabels={row_type:'Τύπος γραμμής',code:'Κωδικός',name:'Όνομα',status:'Κατάσταση',link_id:'ID συνδέσμου',placement:'Θέση δημοσίευσης',campaign:'Καμπάνια',cost:'Κόστος €',cost_per_email:'€ / email',...labels};const csv=[columns.map(k=>csvLabels[k]||k),...records.map(c=>columns.map(k=>c[k]))].map(row=>row.map(clean).join(',')).join('\r\n');const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download='primal-core-creators.csv';a.click();URL.revokeObjectURL(url);};
 window.addEventListener('popstate',()=>{selected=null;if(data)render();});void load().catch(e=>say(e.message));
})();
