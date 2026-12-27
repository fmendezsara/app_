import {argon2, randomBytes, randomUUID, timingSafeEqual, createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {choice,email,fail,record,roles,string} from './domain.mjs';
import {allow,audit} from './operations.mjs';

const derive=promisify(argon2);
const hour=3600000;
const newToken=()=>randomBytes(32).toString('hex');
const digest=token=>createHash('sha256').update(token).digest('hex');
export const accountView=({id,name,email,role,active,historical,can_edit})=>({id,name,email,role,active,historical,can_edit});
const tokenValid=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
async function hashPassword(value,salt=randomBytes(16)) {
  const bytes=await derive('argon2id',{message:value,nonce:salt,parallelism:1,tagLength:32,memory:19456,passes:2});
  return salt.toString('hex')+':'+bytes.toString('hex');
}
export async function verifyPassword(value,password) {
  const computed=await hashPassword(value,password?Buffer.from(password.split(':')[0],'hex'):Buffer.alloc(16));
  return Boolean(password&&timingSafeEqual(Buffer.from(password),Buffer.from(computed)));
}
async function mail(config,recipient,purpose,token) {
  if(config.demo) return config.origin+'/?'+purpose+'='+token;
  const link=config.origin+'/?'+purpose+'='+token;
  const subject=purpose==='invite'?'Invitación a Fuy Aventura':'Restablecer contraseña de Fuy Aventura';
  await sendAccountMail(config,{to:recipient,subject,text:subject+'\n\n'+link+'\n\nEl enlace vence en 24 horas y sirve una sola vez.'});
}
async function sendAccountMail(config,message) {
  if(config.sendAccountMail) return config.sendAccountMail(message);
  const {default: nodemailer}=await import('nodemailer');
  const {SMTP_HOST,SMTP_PORT,SMTP_USER,SMTP_PASSWORD,MAIL_FROM}=config.env;
  if(!SMTP_HOST||!SMTP_USER||!SMTP_PASSWORD||!MAIL_FROM) fail('El correo de cuentas aún no está configurado.',503);
  const port=Number(SMTP_PORT||465);
  const smtp=nodemailer.createTransport({host:SMTP_HOST,port,secure:port===465,requireTLS:port!==465,
    auth:{user:SMTP_USER,pass:SMTP_PASSWORD},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000});
  await smtp.sendMail({from:MAIL_FROM,...message});
}
export async function accountNotice(config,result) {
  if(!result.notice) return result;
  const {email,state}=result.notice;
  const subject='Cuenta '+state;
  try {
    if(config.demo&&!config.sendAccountMail) return {ok:true,message:subject+'. Correo simulado en la demo.'};
    await sendAccountMail(config,{to:email,subject:'Fuy Aventura · '+subject,text:'Tu cuenta de Fuy Aventura ha sido '+state+'. Si tienes preguntas, contacta al Host.'});
    return {ok:true,message:subject+'. Aviso enviado.'};
  } catch {return {ok:true,message:subject+'. El aviso por correo no pudo enviarse.'};}
}
export async function manageAccess(tx,actor,id,action) {
  allow(actor,'admin');
  if(actor.id===id) fail('Mantén activa tu propia cuenta Host.');
  const user=await tx.one('SELECT * FROM users WHERE id=? AND active>=0',id);
  if(!user) fail('Cuenta no encontrada.',404);
  if(action==='reset-password') {
    if(user.active!==1) fail('Reactiva la cuenta antes de restablecer su clave.');
    const temporaryPassword=randomBytes(18).toString('base64url');
    await tx.run('UPDATE users SET password=? WHERE id=?',await hashPassword(temporaryPassword),id);
    await tx.run('DELETE FROM temporary_accounts WHERE user_id=?',id);
    await tx.run('INSERT INTO temporary_accounts VALUES (?)',id);
    await tx.run('DELETE FROM sessions WHERE user_id=?',id);
    await tx.run('DELETE FROM account_tokens WHERE user_id=?',id);
    await audit(tx,actor,'Restablecer clave de cuenta',id);
    return {temporaryPassword,reset:true};
  }
  const active=action==='restore'?1:action==='suspend'?0:-1;
  if(user.active===active) return {ok:true};
  if(active===-1) {
    await tx.run("UPDATE users SET active=-1,email=?,password=NULL WHERE id=?",'eliminada-'+id,id);
    await tx.run('DELETE FROM temporary_accounts WHERE user_id=?',id);
  } else await tx.run('UPDATE users SET active=? WHERE id=?',active,id);
  if(active!==1) {
    await tx.run('DELETE FROM sessions WHERE user_id=?',id);
    await tx.run('DELETE FROM account_tokens WHERE user_id=?',id);
  }
  const state=active===1?'reactivada':active===0?'suspendida':'eliminada';
  await audit(tx,actor,'Cuenta '+state,id);
  return {ok:true,notice:{email:user.email,state}};
}
export async function sessionUser(tx,request) {
  const token=request.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith('fuy_session='))?.slice(12);
  if(!tokenValid(token)) return {};
  const key=digest(token);
  const user=await tx.one('SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.id=? AND s.expires>? AND u.active=1',key,Date.now());
  return {user:user?{...accountView(user),temporary:Boolean(await tx.one("SELECT user_id FROM temporary_accounts WHERE user_id=?",user.id))}:undefined,key};
}
export function cookie(token,secure) {
  return 'fuy_session='+token+'; Path=/; Max-Age='+(token?28800:0)+'; HttpOnly; SameSite=Lax'+(secure?'; Secure':'');
}
export async function login(repo,body,demo) {
  const mail=email(body.email), password=string(body.password,'Contraseña',128);
  const user=await repo.read(tx=>tx.one('SELECT * FROM users WHERE email=?',mail));
  const match=await verifyPassword(password,user?.password);
  if(!match||!user?.active) fail('Correo o contraseña incorrectos.',401);
  return issue(repo,user,demo?.key,user.password);
}
export async function issue(repo,user,previousKey,expectedPassword) {
  const token=newToken();
  return repo.write(async tx=>{
    const current=await tx.one('SELECT * FROM users WHERE id=?',user.id);
    if(!current?.active||(expectedPassword!==undefined&&current.password!==expectedPassword)) fail('La cuenta ya no está disponible.',401);
    if(previousKey) await tx.run('DELETE FROM sessions WHERE id=?',previousKey);
    await tx.run('DELETE FROM sessions WHERE expires<=?',Date.now());
    await tx.run('INSERT INTO sessions VALUES (?,?,?)',digest(token),user.id,Date.now()+8*hour);
    await audit(tx,user,'Iniciar sesión',user.id);
    return {token,user:{...accountView(current),temporary:Boolean(await tx.one("SELECT user_id FROM temporary_accounts WHERE user_id=?",current.id))}};
  });
}
function password(value) {
  const clean=string(value,'Contraseña',128);
  if(clean.length<12) fail('La contraseña debe tener al menos 12 caracteres.');
  return clean;
}
async function tokenFor(tx,user,purpose) {
  const token=newToken();
  await tx.run('DELETE FROM account_tokens WHERE user_id=? AND purpose=?',user.id,purpose);
  await tx.run('INSERT INTO account_tokens VALUES (?,?,?,?)',digest(token),user.id,Date.now()+24*hour,purpose);
  return token;
}
export async function invite(repo,actor,input,config,request) {
  allow(actor,'admin');
  input=record(input);
  const address=email(input.email),name=string(input.name,'Nombre'),role=choice(input.role,roles,'Perfil');
  const pending=await repo.write(async tx=>{
    const session=await sessionUser(tx,request);
    allow(session.user,'admin');
    const account=await tx.one('SELECT * FROM users WHERE email=?',address);
    if(account&&(account.password||!account.active)) fail('La cuenta ya existe o está desactivada.');
    const id=account?.id??randomUUID();
    if(!account) await tx.run('INSERT INTO users (id,name,email,role,active) VALUES (?,?,?,?,1)',id,name,address,role);
    else await tx.run('UPDATE users SET name=?,role=? WHERE id=?',name,role,id);
    const temporaryPassword=randomBytes(18).toString('base64url');
    await tx.run('UPDATE users SET password=? WHERE id=?',await hashPassword(temporaryPassword),id);
    await tx.run('INSERT INTO temporary_accounts VALUES (?)',id);
    await tx.run('DELETE FROM account_tokens WHERE user_id=?',id);
    await audit(tx,actor,'Crear cuenta',id);
    return {temporaryPassword};
  });
  return pending;
}
export async function changeTemporary(tx,user,input) {
  if(!user?.temporary) fail('La sesión temporal ha vencido.',401);
  const value=password(input.password);
  const current=await tx.one('SELECT password FROM users WHERE id=?',user.id);
  if(await verifyPassword(value,current.password)) fail('Elige una contraseña distinta de la temporal.');
  await tx.run('UPDATE users SET password=? WHERE id=?',await hashPassword(value),user.id);
  await tx.run('DELETE FROM temporary_accounts WHERE user_id=?',user.id);
  await tx.run('DELETE FROM sessions WHERE user_id=?',user.id);
  await tx.run('DELETE FROM account_tokens WHERE user_id=?',user.id);
  return {ok:true};
}
export async function recover(repo,input,config) {
  const address=email(record(input).email);
  const token=await repo.write(async tx=>{
    const user=await tx.one('SELECT * FROM users WHERE email=?',address);
    if(user?.active&&user.password) return tokenFor(tx,user,'reset');
    return null;
  });
  if (token) {
    try {await mail(config,address,'reset',token);}
    catch(error) {console.error('No se pudo entregar el correo de recuperación.',error.code||error.name);}
  }
  return {ok:true};
}
export async function redeem(repo,input) {
  input=record(input);
  if(!tokenValid(input.token)) fail('Enlace inválido o vencido.');
  const purpose=choice(input.purpose,['invite','reset'],'Tipo de enlace');
  const key=digest(input.token);
  const candidate=await repo.read(tx=>tx.one('SELECT id FROM account_tokens WHERE id=? AND expires>? AND purpose=?',key,Date.now(),purpose));
  if(!candidate) fail('Enlace inválido o vencido.');
  const secret=await hashPassword(password(input.password));
  return repo.write(async tx=>{
    const user=await tx.one('SELECT u.* FROM account_tokens t JOIN users u ON u.id=t.user_id WHERE t.id=? AND t.expires>? AND t.purpose=? AND u.active=1',key,Date.now(),purpose);
    if(!user || (purpose==='invite'&&user.password)) fail('Enlace inválido o vencido.');
    await tx.run('UPDATE users SET password=? WHERE id=?',secret,user.id);
    await tx.run('DELETE FROM temporary_accounts WHERE user_id=?',user.id);
    await tx.run('DELETE FROM sessions WHERE user_id=?',user.id);
    await tx.run('DELETE FROM account_tokens WHERE user_id=?',user.id);
    await audit(tx,user,'Actualizar contraseña',user.id);
    return {ok:true};
  });
}
export async function editAccount(tx,actor,id,input) {
  allow(actor,'admin');
  input=record(input);
  const user=await tx.one('SELECT * FROM users WHERE id=?',id);
  if(!user||user.active<0) fail('Cuenta no encontrada.',404);
  const role=choice(input.role,roles,'Perfil');
  const active=input.active===true?1:0;
  if (actor.id===id && (role!=='admin'||!active)) fail('Mantén activa tu cuenta de Host y cambia otros perfiles desde ella.');
  await tx.run('UPDATE users SET role=?, active=?, historical=?, can_edit=? WHERE id=?',role,active,
    input.historical===true?1:0,input.canEdit===true?1:0,id);
  if(!active) {
    await tx.run('DELETE FROM sessions WHERE user_id=?',id);
    await tx.run('DELETE FROM account_tokens WHERE user_id=?',id);
  }
  await audit(tx,actor,'Editar cuenta',id);
  if(user.active!==active) return {ok:true,notice:{email:user.email,state:active?'reactivada':'suspendida'}};
  return {ok:true};
}
export async function bootstrap(repo,env) {
  if(!env.BOOTSTRAP_EMAIL&&!env.BOOTSTRAP_PASSWORD) return;
  const exists=await repo.read(tx=>tx.one("SELECT id FROM users WHERE role='admin' AND password IS NOT NULL"));
  if(exists) return;
  const secret=await hashPassword(password(env.BOOTSTRAP_PASSWORD));
  const address=email(env.BOOTSTRAP_EMAIL);
  await repo.write(async tx=>{
    if(await tx.one("SELECT id FROM users WHERE role='admin' AND password IS NOT NULL")) return;
    const identifier=randomUUID();
    await tx.run("INSERT INTO users VALUES (?,?,?,'admin',1,1,1,?)",identifier,string(env.BOOTSTRAP_NAME||'Host','Nombre'),address,secret);
    await audit(tx,null,'Administrador inicial',identifier);
  });
}

export async function recoverHostOnce(repo,env) {
  if(!env.HOST_RECOVERY_PASSWORD) return;
  const address=email(env.BOOTSTRAP_EMAIL);
  return repo.write(async tx=>{
    const host=await tx.one("SELECT id FROM users WHERE role='admin' AND active=1 AND email=?",address);
    if(!host) return 'No se encontró una cuenta Host activa con el correo configurado.';
    const marker='host_reset_'+host.id;
    if(await tx.one('SELECT id FROM settings WHERE id=?',marker)) return;
    const value=password(env.HOST_RECOVERY_PASSWORD);
    await tx.run('UPDATE users SET password=? WHERE id=?',await hashPassword(value),host.id);
    await tx.run('DELETE FROM sessions WHERE user_id=?',host.id);
    await tx.run('DELETE FROM account_tokens WHERE user_id=?',host.id);
    await tx.run('DELETE FROM temporary_accounts WHERE user_id=?',host.id);
    await tx.run('INSERT INTO temporary_accounts VALUES (?)',host.id);
    await tx.run('INSERT INTO settings VALUES (?,?)',marker,'true');
    await audit(tx,null,'Recuperación de Host',host.id);
    return 'Contraseña temporal del Host preparada.';
  });
}
