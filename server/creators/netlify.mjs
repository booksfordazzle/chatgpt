export function adapter(handler){return async event=>{
 const headers=Object.fromEntries(Object.entries(event.headers||{}).map(([k,v])=>[k.toLowerCase(),v]));
 const query=event.queryStringParameters||{};let result;
 const req={method:event.httpMethod,headers,url:event.rawUrl||event.path||'/',query,body:event.isBase64Encoded?Buffer.from(event.body||'','base64'):event.body};
 const res={headers:{},setHeader(k,v){this.headers[k]=v;},end(body=''){result={statusCode:this.statusCode||200,headers:this.headers,body};}};
 await handler(req,res);return result;
};}
