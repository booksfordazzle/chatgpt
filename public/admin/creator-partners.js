const statuses=['Not contacted','Contacted','Follow-up','Replied','Agreed','Declined','Archived'];
const colors=new Map(Object.entries({
 'Male UGC / Production':['#245D63','#E0F2F1'],
 'Male fitness / UGC prospects':['#334E80','#E5EBF8'],
 'Men’s grooming / Barber':['#4B435E','#ECE8F3'],
 'Beauty / Skincare / UGC':['#78517F','#F4EAF6'],
 'Aesthetics / Skin professionals':['#376A58','#E5F3EA'],
 'Face yoga / Well-aging':['#856B30','#F7F1DE'],
 'Ancestral nutrition / Keto':['#72583C','#F2E9DD'],
 'Fitness / Training':['#3B6C88','#E7F1F6'],
 'Wellness / Lifestyle':['#697A3E','#EDF2DE'],
 'Travel / Outdoor':['#3F7472','#E7F3F0'],
 'Nutrition / Wellness educators':['#7B654E','#F3EDE5'],
 'Unknown / Προς ταξινόμηση':['#606A75','#EDF0F4']
}));
const fallback='Unknown / Προς ταξινόμηση';

function element(tag,text,className){
 const el=document.createElement(tag);
 if(text!==undefined)el.textContent=text;
 if(className)el.className=className;
 return el;
}
function profile(value,linkAllowed=true){
 const raw=String(value||'').trim();
 const handle=raw.replace(/^@/,'');
 if(!linkAllowed||!/^[-A-Za-z0-9._]+$/.test(handle))return element('span',raw||'—');
 const anchor=element('a','@'+handle);
 anchor.href='https://www.instagram.com/'+encodeURIComponent(handle)+'/';
 anchor.target='_blank';anchor.rel='noopener noreferrer';
 return anchor;
}
function project(creator){
 const source=creator.partner_record||{};
 const followers=source.followers===''||source.followers==null?null:Number(source.followers);
 const mapped={prospect:'Not contacted',contacted:'Contacted',interested:'Replied',active:'Agreed',inactive:'Archived'};
 const status=statuses.includes(source.status)?source.status:mapped[creator.status]||'Not contacted';
 return {...source,uid:creator.id,code:creator.code,name:creator.name,city:creator.city||source.city,instagram:creator.instagram||source.instagram,
  notes:creator.notes??source.notes??'',followers:Number.isFinite(followers)?followers:null,niche:source.niche||fallback,status,linkcheck:source.linkcheck||'Unconfirmed'};
}
function filterOptions(select,values,label){
 const value=select.value;
 select.replaceChildren(new Option(label,''),...values.map(item=>new Option(item,item)));
 if(values.includes(value))select.value=value;
}

export function mountCreatorPartners(root,{edit,add,update}){
 const find=name=>root.querySelector('#partner-'+name);
 const saveState=root.querySelector('#saveState');
 let creators=[],canEdit=false;
 const searchable=value=>String(value??'').normalize('NFD').replace(/\p{Mark}/gu,'').toLocaleLowerCase();
 function editControl(control,record,field){
  control.disabled=!canEdit;
  control.onchange=async()=>{
   const value=control.value,previous=record[field]??'';
   control.disabled=true;
   saveState.textContent='Saving…';
   try{
    const saved=project(await update(record.uid,field,value));
    Object.assign(record,saved);
    if(field==='status')render();
    saveState.textContent='Saved';
   }catch(error){
    control.value=previous;
    saveState.textContent=error.message;
   }finally{control.disabled=!canEdit;}
  };
  return control;
 }
 function createRow(record,readOnly){
  const tr=element('tr'),person=element('td'),instagram=element('td'),links=element('div',undefined,'links');
  person.append(element('span',record.name,'name'),element('span',record.city||'—','small'));
  person.append(element('span',[record.linkcheck,record.countcheck].filter(Boolean).join(' • '),'verification'));
  if(record.reason)person.append(element('span',record.reason,'archive-reason'));
  links.append(profile(record.instagram,!['Not found','Mismatch / review'].includes(record.linkcheck)));
  if(record.alt){const alt=element('span','Alt: ','small');alt.append(profile(record.alt));links.append(alt);}
  instagram.append(links);
  const number=element('td');number.append(element('strong',record.followers?.toLocaleString('en-US')??'—'));
  const status=element('td'),follow=element('td'),notes=element('td'),actions=element('td');
  if(readOnly){
   status.textContent=record.status;follow.textContent=record.followup||'';notes.textContent=record.notes||'';
  }else{
   const select=element('select',undefined,'status');
   select.setAttribute('aria-label','Outreach status');
   select.dataset.state=record.status;
   select.replaceChildren(...statuses.map(value=>new Option(value,value,false,value===record.status)));
   status.append(editControl(select,record,'status'));
   const date=element('input',undefined,'follow');date.type='date';date.value=record.followup||'';date.setAttribute('aria-label','Follow-up date');
   follow.append(editControl(date,record,'followup'));
   const textarea=element('textarea',undefined,'notes');textarea.value=record.notes||'';textarea.maxLength=4000;
   textarea.placeholder='Write feedback…';textarea.setAttribute('aria-label','Feedback / notes');
   notes.append(editControl(textarea,record,'notes'));
   const action=element('button','Edit','edit');action.type='button';action.onclick=()=>edit(record.code);
   actions.append(action);
  }
  tr.append(person,instagram,number,status,follow,notes,actions);
  return tr;
 }
 function makeGroups(records,readOnly=false){
  const sections=[],groups=new Map();
  for(const record of records){
   if(!groups.has(record.niche))groups.set(record.niche,[]);
   groups.get(record.niche).push(record);
  }
  const categories=[...new Set([...colors.keys(),...groups.keys()])];
  for(const name of categories){
   const group=groups.get(name);
   if(!group)continue;
   const section=element('section',undefined,'group'),title=element('h2',name);
   const [accent,tint]=colors.get(name)||colors.get(fallback);
   section.style.setProperty('--group-accent',accent);section.style.setProperty('--group-tint',tint);
   title.append(element('span',group.length));
   const wrap=element('div',undefined,'tablewrap');
   wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label',name);
   const table=element('table'),layout=element('colgroup'),thead=element('thead'),header=element('tr'),tbody=element('tbody');
   for(const width of [20,23,12,12,11,17,5]){const col=element('col');col.style.width=width+'%';layout.append(col);}
   for(const name of ['Creator / City','Instagram','Followers','Status','Follow-up','Feedback / Notes','']){
    const th=element('th',name);th.scope='col';header.append(th);
   }
   thead.append(header);
   group.forEach(record=>tbody.append(createRow(record,readOnly)));
   table.append(layout,thead,tbody);wrap.append(table);section.append(title,wrap);sections.push(section);
  }
  return sections;
 }
 function render(){
  const q=searchable(find('search').value.trim()),niche=find('niche').value,status=find('status').value,
   verification=find('verification').value,size=find('size').value;
  const showArchived=find('archived').checked||status==='Archived';
  const visible=creators.filter(record=>(showArchived||record.status!=='Archived')
    &&(!find('new').checked||record.batch)
    &&(!niche||record.niche===niche)&&(!status||record.status===status)
    &&(!verification||(verification==='review'?record.linkcheck!=='Manually confirmed':record.linkcheck===verification))
    &&(!size||(size==='unknown'?record.followers===null:record.followers!==null&&(size==='under'?record.followers<=4000:record.followers>4000)))
    &&(!q||searchable(Object.values(record).join(' ')).includes(q)));
  const active=creators.filter(record=>record.status!=='Archived').length;
  const tiles=[[creators.length,'Instagram profiles'],[active,'Active prospects'],
   [creators.filter(r=>['Male UGC / Production','Male fitness / UGC prospects'].includes(r.niche)).length,'Male UGC / prospects'],[creators.length-active,'Archived']];
  find('stats').replaceChildren(...tiles.map(([value,label])=>{
   const tile=element('div',undefined,'stat');tile.append(element('strong',value),element('span',label));return tile;
  }));
  find('results').textContent=visible.length+' creators shown';
  find('groups').replaceChildren(...(visible.length?makeGroups(visible):[element('div','No matching creators.','empty')]));
 }
 for(const field of ['search','niche','status','new','size','verification','archived'])
  find(field).addEventListener(field==='search'?'input':'change',render);
 find('add').onclick=add;
 find('export').onclick=async()=>{
  try{
   const response=await fetch('/admin/creator-partners.css?v=partners-directory');
   if(!response.ok)throw Error('Export styles unavailable.');
   const doc=document.implementation.createHTMLDocument('PRIMAL CORE — Creator Partners');
   doc.documentElement.lang='en';
   const style=doc.createElement('style');style.textContent=await response.text();doc.head.append(style);
   const directory=element('div');directory.id='directory-view';
   const header=element('header');header.append(element('h1','Creator Partners'));
   const content=element('div',undefined,'partner-content');
   content.append(...makeGroups(creators,true));directory.append(header,content);doc.body.append(directory);
   const url=URL.createObjectURL(new Blob(['<!doctype html>\n',doc.documentElement.outerHTML],{type:'text/html;charset=utf-8'}));
   const link=element('a');link.href=url;link.download='PRIMAL-CORE-Creator-Partners.html';
   link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
   saveState.textContent='HTML copy exported';
  }catch(error){saveState.textContent=error.message;}
 };
 return (records,writable)=>{
  creators=records.map(project);
  canEdit=writable;
  find('add').hidden=!writable;
  filterOptions(find('niche'),[...new Set([...colors.keys(),...creators.map(record=>record.niche)])],'All niches');
  filterOptions(find('status'),statuses,'All statuses');
  render();
 };
}
