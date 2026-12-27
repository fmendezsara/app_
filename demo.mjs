import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {dirname,extname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {openDatabase,migrate,repository} from '../src/db.mjs';
import {seed} from '../src/settings.mjs';
import {reconcileTrips} from '../src/operations.mjs';
import {demoData} from '../src/demo-data.mjs';
import {api,json,securityHeaders} from '../src/api.mjs';

export async function demo({port=3000,filename='local/demo.sqlite',allowFallback=false}={}) {
  if(process.env.NODE_ENV==='production') throw Error('Demostración deshabilitada en producción.');
  if(filename!==':memory:') await mkdir(dirname(resolve(filename)),{recursive:true});
  const db=await openDatabase({filename});
  const repo=repository(db,false);
  await migrate(db,false);
  await repo.write(seed);
  await repo.write(demoData);
  await repo.write(tx=>reconcileTrips(tx));
  let handle;
  const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
  const server=createServer(async(req,res)=>{
    const send=({status,headers,body})=>{res.writeHead(status,{...securityHeaders,...headers});res.end(body);};
    try {
      const path=new URL(req.url,'http://127.0.0.1').pathname;
      if(path.startsWith('/api/')) {
        let body;
        if(req.method!=='GET') {
          const chunks=[];let read=0;
          for await(const chunk of req) {
            read+=chunk.length;
            if(read>98304) {send(json(413,{error:'Solicitud demasiado grande.'}));return;}
            chunks.push(chunk);
          }
          try {body=JSON.parse(Buffer.concat(chunks).toString());}
          catch {send(json(400,{error:'JSON inválido.'}));return;}
        }
        send(await handle({url:req.url,method:req.method,headers:req.headers,ip:req.socket.remoteAddress,body}));
      } else {
        const route=/^\/(?:calendario|reservas|viajes|logistica|personal|finanzas|reportes|configuracion)?$/.test(path);
        const name=route?'index.html':path.slice(1);
        if(!/^[a-z0-9-]+\.(html|js|mjs|css|svg)$/.test(name)) {send(json(404,{error:'Ruta no encontrada.'}));return;}
        const asset=await readFile(new URL('../public/'+name,import.meta.url));
        send({status:200,headers:{'content-type':mime[extname(name)]},body:asset});
      }
    } catch(error){
      if(error.code==='ENOENT') send(json(404,{error:'Ruta no encontrada.'}));
      else {console.error(error);send(json(500,{error:'No se pudo procesar la solicitud.'}));}
    }
  });
  const listen=number=>new Promise((yes,no)=>{
    const onError=error=>{
      server.off('listening',ready);
      no(error);
    };
    const ready=()=>{
      server.off('error',onError);
      yes();
    };
    server.once('error',onError);
    server.once('listening',ready);
    server.listen(number,'127.0.0.1');
  });
  try {
    await listen(port);
  } catch(error){
    if(allowFallback&&error.code==='EADDRINUSE') {
      try {await listen(0);} catch(secondError) {await db.close();throw secondError;}
    } else {
      await db.close();
      throw error;
    }
  }
  const origin='http://127.0.0.1:'+server.address().port;
  handle=api(repo,{origin,production:false,demo:true,env:{}});
  const timer=setInterval(()=>repo.write(tx=>reconcileTrips(tx)).catch(error=>console.error('Cierre de viajes',error.name)),60000);
  timer.unref();
  server.once('close',()=>clearInterval(timer));
  return {origin,repo,close:()=>new Promise((yes,no)=>server.close(error=>error?no(error):(db.close(),yes())))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const runtime=await demo({port:Number(process.env.PORT||3000),filename:process.env.DEMO_DB||'local/demo.sqlite',allowFallback:!process.env.PORT});
    console.log('Fuy Aventura · demostración en '+runtime.origin);
  } catch(error){
    console.error('No se pudo iniciar Fuy Aventura. '+(error.code?error.code+' · ':'')+error.message);
    process.exitCode=1;
  }
}
