import {deliverBooking} from './booking-mail.mjs';
import {randomUUID} from 'node:crypto';
import {record,fail,day,time,choice,activities,Problem,today,shift} from './domain.mjs';
import {reservations,saveReservation,changeReservation,trips,readTrip,changeTrip,home,audit,allow} from './operations.mjs';
import {meta,saveSetting,deleteStaff} from './settings.mjs';
import {finance,financeChange} from './finance.mjs';
import {exportWorkbook} from './exports.mjs';
import {cookie,issue,sessionUser,changeTemporary,login,invite,recover,redeem,editAccount,manageAccess,accountNotice} from './accounts.mjs';

export const json=(status,body,headers={})=>({status,body:JSON.stringify(body),headers:{'content-type':'application/json; charset=utf-8',...headers}});
function filters(url) {
  const q=url.searchParams,f={};
  for(const key of ['from','to','week']) if(q.has(key)) f[key]=day(q.get(key));
  if(f.from&&f.to&&f.from>f.to) fail('El rango de fechas está invertido.');
  if(q.has('activity')) f.activity=choice(q.get('activity'),Object.keys(activities),'Actividad');
  if(q.has('time')) f.time=time(q.get('time'));
  if(q.has('status')) f.status=q.get('status').slice(0,20);
  return f;
}
export function api(repo,config) {
  const attempts=new Map();
  function limit(key,max) {
    const now=Date.now();
    if(attempts.size>3000) for(const [id,v] of attempts) {if(now>v.reset) attempts.delete(id);}
    if(!attempts.has(key)&&attempts.size>=10000) fail('Demasiadas solicitudes. Intenta más tarde.',429);
    let bucket=attempts.get(key);
    if(!bucket||now>bucket.reset) bucket={count:0,reset:now+600000};
    attempts.set(key,bucket);
    if(++bucket.count>max) fail('Demasiados intentos. Intenta en unos minutos.',429);
  }
  return async(request)=>{
    try {
      const url=new URL(request.url,config.origin);
      const [resource,id,action,extra]=url.pathname.split('/').slice(2);
      if(extra) fail('Ruta no encontrada.',404);
      const verb=request.method;
      const mutation=verb!=='GET';
      if(mutation&&request.headers.origin!==config.origin) fail('Origen de solicitud inválido.',403);
      if(mutation&&!String(request.headers['content-type']).startsWith('application/json')) fail('Se requiere JSON.',415);
      const body=mutation?record(request.body):{};
      const session=await repo.read(tx=>sessionUser(tx,request));
      const user=session.user;
      const setSession=({token,user})=>json(200,{user,demo:config.demo},{'set-cookie':cookie(token,config.production)});
      if(resource==='health'&&!id&&verb==='GET') {
        if(!await repo.read(tx=>tx.one('SELECT id FROM app_lock WHERE id=1'))) fail('Base de datos sin inicializar.',503);
        return json(200,{ok:true,version:'0.3.6'});
      }
      if(user?.temporary && !(resource==='auth'&&!action&&['session','logout','password'].includes(id))) fail('Cambia la contraseña temporal para continuar.',403);
      if(resource==='auth'&&!action) {
        if(id==='session'&&verb==='GET') return json(200,{user:user??null,demo:config.demo,date:today()});
        if(id==='password'&&verb==='POST'&&user) return json(200,await repo.write(async tx=>changeTemporary(tx,(await sessionUser(tx,request)).user,body)),{'set-cookie':cookie('',config.production)});
        if(id==='login'&&verb==='POST') {
          limit('auth:'+request.ip,15);
          limit('login:'+String(body.email).toLowerCase().slice(0,190),8);
          return setSession(await login(repo,body,session));
        }
        if(id==='demo'&&verb==='POST'&&config.demo) {
          const role=choice(body.role,['admin','leader','office'],'Perfil');
          const demoUser=await repo.read(tx=>tx.one('SELECT * FROM users WHERE id=?','demo-'+role));
          return setSession(await issue(repo,demoUser,session.key));
        }
        if(id==='logout'&&verb==='POST') {
          if(user) await repo.write(async tx=>{
            await tx.run('DELETE FROM sessions WHERE id=?',session.key);
            await audit(tx,user,'Cerrar sesión',user.id);
          });
          return json(200,{ok:true},{'set-cookie':cookie('',config.production)});
        }
        if(id==='recover'&&verb==='POST') {
          limit('auth:'+request.ip,15);
          limit('recover:'+String(body.email).toLowerCase().slice(0,190),3);
          return json(200,await recover(repo,body,config));
        }
        if(id==='redeem'&&verb==='POST') {
          limit('auth:'+request.ip,15);
          return json(200,await redeem(repo,body));
        }
      }
      if(!user) fail('Inicia sesión para continuar.',401);
      const read=fn=>repo.read(tx=>fn(tx,user));
      const write=fn=>repo.write(async tx=>{
        const current=await sessionUser(tx,request);
        if(!current.user) fail('La sesión ya no está activa.',401);
        return fn(tx,current.user);
      });
      if(verb==='GET') {
        let result;
        const query=filters(url);
        if(resource==='home'&&!id) result=await read(home);
        else if(resource==='meta'&&!id) result=await read(meta);
        else if(resource==='reservations'&&!id) result=await read((tx,u)=>reservations(tx,u,query));
        else if(resource==='trips'&&!action) result=await read((tx,u)=>id?readTrip(tx,u,id):trips(tx,u,query));
        else if(resource==='finance'&&!id) result=await read((tx,u)=>finance(tx,u,query));
        else if(resource==='audit'&&!id) result=await read(async(tx,u)=>{
          allow(u,'admin');return tx.rows('SELECT a.*,u.name FROM audit_logs a LEFT JOIN users u ON u.id=a.actor ORDER BY a.at DESC LIMIT 100');
        });
        else if(resource==='export'&&id&&!action) {
          const file=await read((tx,u)=>exportWorkbook(tx,u,id,query));
          return {status:200,body:file,headers:{'content-type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'content-disposition':'attachment; filename="fuy-'+id+'.xlsx"'}};
        } else fail('Ruta no encontrada.',404);
        return json(200,result);
      }
      let result, status=200;
      if(resource==='reservations') {
        allow(user,'admin','leader','office');
        if(verb==='POST'&&!id) {
          status=201;
          result=await write((tx,u)=>saveReservation(tx,u,body));
          if(result.email&&result.mailState==='pending') Object.assign(result,await deliverBooking(repo,config,user,result.id));
        } else if(verb==='POST'&&id&&action==='email') result=await deliverBooking(repo,config,user,id,true);
        else if(verb==='PATCH'&&id&&!action) result=await write((tx,u)=>saveReservation(tx,u,body,id));
        else if(verb==='POST'&&id&&['payment','cancel','passengers','preview-passengers'].includes(action)) result=await write((tx,u)=>changeReservation(tx,u,id,action,body));
        else fail('Ruta no encontrada.',404);
      } else if(resource==='trips'&&verb==='POST'&&id&&['logistics','status','edit','approve'].includes(action)) {
        result=await write((tx,u)=>changeTrip(tx,u,id,action,body));
      } else if(resource==='settings'&&id&&verb==='POST') {
        result=await write((tx,u)=>saveSetting(tx,u,id,action,body));
      } else if(resource==='settings'&&id==='staff'&&action&&verb==='DELETE') {
        result=await write((tx,u)=>deleteStaff(tx,u,action));
      } else if(resource==='finance'&&id&&verb==='POST') {
        result=await write((tx,u)=>financeChange(tx,u,id,action,body));
      } else if(resource==='accounts'&&id==='invite'&&!action&&verb==='POST') {
        result=await invite(repo,user,body,config,request);
      } else if(resource==='accounts'&&id&&!action&&verb==='PATCH') {
        result=await accountNotice(config,await write((tx,u)=>editAccount(tx,u,id,body)));
      } else if(resource==='accounts'&&id&&verb==='POST'&&['suspend','restore','delete','reset-password'].includes(action)) {
        result=await accountNotice(config,await write((tx,u)=>manageAccess(tx,u,id,action)));
      } else fail('Ruta no encontrada.',404);
      return json(status,result);
    } catch(error) {
      if(error instanceof Problem) return json(error.status,{error:error.message,fields:error.fields});
      const incident=randomUUID();
      console.error('Error interno',incident,error.code||error.name,config.demo?error.stack:'');
      return json(500,{error:'No se pudo completar la solicitud. Referencia '+incident+'.'});
    }
  };
}
export const securityHeaders={
  'cache-control':'no-store', 'x-content-type-options':'nosniff','x-frame-options':'DENY',
  'referrer-policy':'no-referrer','content-security-policy':"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'",
};
