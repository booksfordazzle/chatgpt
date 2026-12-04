import {settings} from './core.mjs';
export function store({env=process.env,fetchImpl=fetch,config:providedConfig}={}){
 const config=providedConfig||settings(env);
 const headers={apikey:config.key,...(config.key.startsWith('ey')?{Authorization:'Bearer '+config.key}:{})};
 async function request(path,{method='GET',body,token}={}){
  const response=await fetchImpl(config.url+path,{method,headers:{...headers,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(2500)});
  if(!response.ok)throw Object.assign(Error('creator_storage'),{status:response.status});return response.status===204?null:response.json();
 }
 async function listAll(table,token){const rows=[];for(let offset=0;offset<20000;offset+=1000){const page=await request('/rest/v1/'+table+'?order=created_at.desc&limit=1000&offset='+offset,{token});rows.push(...page);if(page.length<1000)return rows;}throw Error('Explicit pagination required above 20000 records');}
 async function avatar(id,image){
  const response=await fetchImpl(config.url+'/storage/v1/object/creator-avatars/'+id+'.webp',{
   method:image?'POST':'GET',headers:{...headers,Authorization:'Bearer '+config.key,...(image?{'Content-Type':'image/webp','x-upsert':'true'}:{})},
   body:image,redirect:'error',signal:AbortSignal.timeout(3000)
  });
  if(!response.ok)throw Object.assign(Error('creator_storage'),{status:response.status});
  return image?null:Buffer.from(await response.arrayBuffer());
 }
 return {config,request,listAll,avatar,rpc:(name,body)=>request('/rest/v1/rpc/'+name,{method:'POST',body}),
  async link(code,placement,id){const rows=await request('/rest/v1/creator_links_public?creator_code=eq.'+encodeURIComponent(code)+(id?'&id=eq.'+encodeURIComponent(id):'&placement=eq.'+encodeURIComponent(placement||'default'))+'&limit=1');return rows[0]||null;},
  async activeTouch(t){if(!t)return null;const link=await this.link(t.creator_code,null,t.link_id);return link&&link.creator_id===t.creator_id?t:null;}
 };
}
