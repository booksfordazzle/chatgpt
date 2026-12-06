export function creatorDemo(from,to){
 const day=86400000,length=Math.round((Date.parse(to)-Date.parse(from))/day)+1;
 const samples=[
  ['marios',80,0,[12,-5],700,9,40,[620,300,170,82,48]],
  ['eleni',50,8,[3,18],450,6,22,[400,190,110,64,30]],
  ['nikos',120,1,[-9,7],250,4,12,[220,120,62,41,18]]
 ];
 const factor=length/29,at=value=>Math.round(value*factor);
 const creators=[],links=[],metrics=[];
 for(const [index,[name,cost,days,delta,clicks,bots,surveys,stats]] of samples.entries()){
  const code='pc00'+(index+1),id='demo-'+index,link=id+'-default';
  creators.push({id,code,name,cost,instagram:'instagram',status:'active',platform:'instagram',demoDelta:delta});
  links.push({id:link,creator_id:id,placement:'default',campaign:'prelaunch',platform:'instagram',enabled:true});
  const [landings,quiz_starts,quiz_completions,leads,signups]=stats.map(at);
  metrics.push({link_id:link,creator_id:id,landings,quiz_starts,quiz_completions,leads,signups,redirects:at(clicks),previews:at(bots),surveys:at(surveys)});
 }
 const series=[40,95,120,210,180,260,190,145];
 const landingSeries=series.map((value,i)=>({day:new Date(Date.parse(from)+Math.round((length-1)*i/7)*day).toISOString().slice(0,10),landings:at(value)}));
 const allVisits=metrics.reduce((sum,row)=>sum+row.landings,0),allLeads=metrics.reduce((sum,row)=>sum+row.leads,0);
 return {ok:true,role:'viewer',creators,links,metrics,landingSeries,demo:true,alerts:[
  {kind:'inactive',code:'pc002',name:'eleni',count:8},
  {kind:'conversion',code:'pc003',name:'nikos',ratio:metrics[2].leads/metrics[2].landings,average:allLeads/allVisits}
 ]};
}
