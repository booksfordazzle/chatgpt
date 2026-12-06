const day=86400000;

export function previousPeriod(report){
 const from=Date.parse(report.p_from),to=Date.parse(report.p_to);
 return {...report,p_from:new Date(from-(to-from)).toISOString(),p_to:report.p_from};
}

export function creatorAlerts(creators,metrics,activity,report,now=Date.now()){
 const totals=new Map();
 let allVisits=0,allLeads=0;
 for(const row of metrics){
  const values=totals.get(row.creator_id)||{clicks:0,visits:0,leads:0};
  values.clicks+=Number(row.redirects)||0;
  values.visits+=Number(row.landings)||0;
  values.leads+=Number(row.leads)||0;
  allVisits+=Number(row.landings)||0;
  allLeads+=Number(row.leads)||0;
  totals.set(row.creator_id,values);
 }
 const activityById=new Map((activity||[]).map(row=>[row.creator_id,Date.parse(row.last_at)]));
 const at=Math.min(now,Date.parse(report.p_to));
 const noVisits=[],inactive=[];
 let best=null;
 for(const creator of creators){
  const values=totals.get(creator.id)||{clicks:0,visits:0,leads:0};
  if(values.clicks>0&&!values.visits)noVisits.push({kind:'clicks',code:creator.code,name:creator.name,count:values.clicks});
  if(activity&&creator.status==='active'){
   const last=Math.max(activityById.get(creator.id)||0,Date.parse(creator.created_at)||at);
   const days=Math.floor((at-last)/day);
   if(days>=7)inactive.push({kind:'inactive',code:creator.code,name:creator.name,count:days});
  }
  if(values.visits>=50){
   const ratio=values.leads/values.visits;
   if(!best||ratio>best.ratio)best={kind:'conversion',code:creator.code,name:creator.name,ratio};
  }
 }
 const average=allVisits?allLeads/allVisits:0;
 const exceptional=best&&average>0&&best.ratio>=1.15*average?[{...best,average}]:[];
 return [...noVisits.sort((a,b)=>b.count-a.count).slice(0,1),...inactive.sort((a,b)=>b.count-a.count).slice(0,1),...exceptional];
}
