import {cookie,uuidPattern} from './core.mjs';

const accessName='__Host-pc_admin';
const refreshName='__Host-pc_admin_refresh';
const rememberedSeconds=7*86400;
const header=(name,value,maxAge)=>`${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
export const clearAdminSession=()=>[header(accessName,'',0),header(refreshName,'',0)];
export function adminCookies(session,remember){
 const duration=Math.min(3600,Math.max(1,Number(session.expires_in)||3600));
 return [header(accessName,session.access_token,duration),
  remember&&session.refresh_token?header(refreshName,session.refresh_token,rememberedSeconds):header(refreshName,'',0)];
}

export async function resolveAdminSession(req,db){
 let token=cookie(req,accessName);
 if(token){
  try{return {token,user:await db.request('/auth/v1/user',{token})};}
  catch(error){if(![401,403].includes(error.status))throw error;}
 }
 const refresh=cookie(req,refreshName);
 if(!refresh)return null;
 try{
  const session=await db.request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:refresh}});
  if(!session.access_token||!session.refresh_token||!uuidPattern.test(session.user?.id))return null;
  return {token:session.access_token,user:session.user,cookies:adminCookies(session,true)};
 }catch(error){
  if([400,401,403].includes(error.status))return null;
  throw error;
 }
}
