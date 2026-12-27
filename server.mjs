import {fileURLToPath} from 'node:url';
import {basename} from 'node:path';
import {openDatabase,migrate,repository} from './db.mjs';
import {seed,seedProductionStaff,seedProductionFleet} from './settings.mjs';
import {reconcileTrips} from './operations.mjs';
import {bootstrap,recoverHostOnce} from './accounts.mjs';
import {api,json,securityHeaders} from './api.mjs';

const env=process.env;
const origin=new URL(env.APP_ORIGIN||'https://app.fuyaventura.cl').origin;
if(!origin.startsWith('https://')) throw new Error('APP_ORIGIN debe ser HTTPS.');
const db=await openDatabase({env});
const {default:express}=await import('express');
if(env.DB_AUTO_MIGRATE==='1') await migrate(db,true);
const repo=repository(db,true);
await repo.write(async tx=>{await seed(tx);await seedProductionStaff(tx);await seedProductionFleet(tx);});
await bootstrap(repo,env);
if(env.HOST_RECOVERY_PASSWORD) {
  try {
    const message=await recoverHostOnce(repo,env);
    if(message) console.log(message);
  } catch(error) {
    console.error('Recuperación de Host pendiente.',error.status===422?error.message:'Revisa la configuración.');
  }
}

await repo.write(tx=>reconcileTrips(tx));
setInterval(()=>repo.write(tx=>reconcileTrips(tx)).catch(err=>console.error('Actualización de viajes',err.code||err.name)),60000).unref();
const handle=api(repo,{origin, production:true, demo:false, env});
const app=express();
app.disable('x-powered-by');
app.set('trust proxy',1);
app.use((req,res,next)=>{
  res.set({...securityHeaders,'strict-transport-security':'max-age=31536000'});
  next();
});
app.use('/api',express.json({limit:'96kb'}),async(req,res)=>{
  const result=await handle({url:req.originalUrl,method:req.method,headers:req.headers,ip:req.ip,body:req.body});
  res.set(result.headers).status(result.status).send(result.body);
});
const pub=fileURLToPath(new URL('../public',import.meta.url));
app.use(express.static(pub,{index:false,setHeaders:(res,path)=>{
  if(basename(path)==='fuy-web.js') res.setHeader('Content-Type','text/javascript; charset=utf-8');
}}));
app.get(/^\/(?:calendario|reservas|viajes|logistica|personal|finanzas|reportes|configuracion)?$/,(_,res)=>res.sendFile('index.html',{root:pub}));
app.use((err,req,res,next)=>{
  if(res.headersSent) return next(err);
  const response=json(err.status===413?413:400,{error:'Solicitud inválida.'});
  res.set(response.headers).status(response.status).send(response.body);
});
app.listen(Number(env.PORT||3000),'0.0.0.0',()=>console.log('Fuy Aventura · servidor iniciado'));
