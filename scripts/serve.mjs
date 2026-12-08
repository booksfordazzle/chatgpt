import castingAdmin from '../api/casting-admin.js';
import http from 'node:http';
import creatorReferral from '../api/creator-referral.js';
import creatorAttribution from '../api/creator-attribution.js';
import paidCampaign from '../api/paid-campaign.js';
import casting from '../api/casting.js';
import creatorAdmin from '../api/creator-admin.js';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import {createSkinProfileHandler} from '../server/skin-profile.mjs';
const skinProfileHandler=createSkinProfileHandler();
import { handler } from '../netlify/functions/waitlist.mjs';
const root = path.resolve('public');
const mime = { '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.mp4':'video/mp4','.webm':'video/webm','.woff2':'font/woff2','.txt':'text/plain' };
http.createServer(async(req,res)=>{
 try {
  const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(pathname==='/api/casting-admin')return await castingAdmin(req,res);
  if(pathname==='/api/casting')return await casting(req,res);
  if(pathname==='/api/creator-attribution')return await creatorAttribution(req,res);
  if(pathname==='/api/paid-campaign')return await paidCampaign(req,res);
  if(pathname==='/admin/campaign'||pathname==='/admin/campaign.html'){res.writeHead(308,{Location:'/admin/creators'+new URL(req.url,'http://localhost').search});return res.end();}
  if(pathname==='/admin/paid-campaign'){res.setHeader('Content-Type','text/html');return res.end(await readFile(path.join(root,'admin/paid-campaign.html')));}
  if(pathname==='/api/creator-admin')return await creatorAdmin(req,res);
  if(/^\/c\//.test(pathname)){const parts=pathname.split('/');req.query={code:parts[2],placement:parts[3]||'default'};return await creatorReferral(req,res);}
  if(/^\/admin\/creators(?:\/pc\d+)?$/.test(pathname)){res.setHeader('Content-Type','text/html');return res.end(await readFile(path.join(root,'admin/creators.html')));}
  if(pathname === '/api/skin-profile')return await skinProfileHandler(req,res);
  if(pathname === '/skin-profile'){const body=await readFile(path.join(root,'skin-profile.html'));res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(body);return;}
  if(pathname === '/api/waitlist') {
   let body=''; for await (const chunk of req) { body+=chunk; if(Buffer.byteLength(body)>16384){res.writeHead(413);res.end();return;} }
   const result=await handler({httpMethod:req.method,headers:req.headers,body}); res.writeHead(result.statusCode,result.headers);res.end(result.body);return;
  }
  let file=path.resolve(root,'.'+(['/casting','/casting-terms','/admin/casting'].includes(pathname)?pathname+'.html':pathname));if(!file.startsWith(root+path.sep)&&file!==root){res.writeHead(403);res.end();return;}
  try { if((await stat(file)).isDirectory())file=path.join(file,'index.html'); } catch {}
  let status=200,body;try{body=await readFile(file)}catch{status=404;file=path.join(root,'404.html');body=await readFile(file)}
  if(path.basename(file)==='site.js' && process.env.NODE_ENV==='development') body=Buffer.concat([Buffer.from('window.PRIMAL_DEV = true;\n'),body]);
  const headers={'Content-Type':mime[path.extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Accept-Ranges':'bytes'};
  if(status===200 && req.headers.range){
   const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
   let start=0,end=body.length-1;
   if(range){
    if(range[1]){start=Number(range[1]);if(range[2])end=Math.min(Number(range[2]),end);}
    else if(range[2])start=Math.max(0,body.length-Number(range[2]));
   }
   if(!range||(!range[1]&&!range[2])||start>end||start>=body.length){res.writeHead(416,{...headers,'Content-Range':`bytes */${body.length}`});res.end();return;}
   headers['Content-Range']=`bytes ${start}-${end}/${body.length}`;
   body=body.subarray(start,end+1);status=206;
  }
  headers['Content-Length']=body.length;
  res.writeHead(status,headers);res.end(req.method==='HEAD'?undefined:body);
 } catch {res.writeHead(500);res.end('Server error');}
}).listen(Number(process.env.PORT||8080),'0.0.0.0',()=>console.log(`Development server on port ${process.env.PORT||8080}`));
