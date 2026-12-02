import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
const name='primal-creators-test-'+process.pid;
const docker=args=>execFileSync('docker',args,{encoding:'utf8',stdio:['pipe','pipe','pipe']});
const sql=input=>execFileSync('docker',['exec','-i',name,'psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-q'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']});
try{
 docker(['run','--rm','-d','--network','none','--name',name,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine@sha256:a77aa70e641402a21411b92b721c58d10f23b50ae5fdd2333efd22d166e1e5f7']);
 let ready=false;for(let i=0;i<60;i++){try{if(docker(['exec',name,'cat','/proc/1/comm']).trim()!=='postgres')throw Error('initializing');docker(['exec',name,'pg_isready','-U','postgres']);ready=true;break;}catch{await new Promise(r=>setTimeout(r,250));}}if(!ready)throw Error('Local database unavailable');
 sql("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,service_role;grant execute on function auth.uid() to authenticated,service_role;");
 sql(readFileSync('supabase/migrations/202612010001_creators.sql','utf8'));
 sql(readFileSync('supabase/tests/creators.sql','utf8'));
 sql(readFileSync('supabase/migrations/'+readdirSync('supabase/migrations').find(name=>name.endsWith('_paid_campaign_tracking.sql')),'utf8'));
 sql(readFileSync('supabase/tests/paid-campaign.sql','utf8'));
 console.log('PASS isolated PostgreSQL paid campaign: private permissions, atomic dedupe, aggregate reporting and retention');
 console.log('PASS isolated PostgreSQL: creator schema, immutable IDs, RBAC/RLS, deduplication, first/last reporting, disabled links and retention');
}finally{try{docker(['rm','-f',name]);}catch{}}
