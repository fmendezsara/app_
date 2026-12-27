import * as ui from './ui.mjs';
import {reservationModal,tripModal,recordPayment,settingsModal,financeModal} from './forms.mjs';
import {settingsPage,financePage} from './pages.mjs';

const {escape:e,icon,formatDate,clp,number,roles,states,activityNames,stateBadge,activityBadge,action,empty,panel,heading,table,content,stat,field,select,choices,download}=ui;
const app=document.querySelector('#app'), dialog=document.querySelector('#dialog'), notice=document.querySelector('#notice');
const nav=[
  ['','Inicio','home','admin leader office'],['calendario','Calendario','calendar','admin leader office'],['reservas','Reservas','book','admin leader office'],
  ['viajes','Viajes','trip','admin leader'],['logistica','Logística','logistics','admin leader'],
  ['finanzas','Finanzas','money','admin'],['reportes','Reportes','graph','admin'],['configuracion','Configuración','settings','admin'],
];
const state={user:null,demo:false,date:'',page:'',meta:null,data:null,calendar:'month',cursor:'',financeTab:'panel',reportTab:'canales',settingsTab:'activities',filters:{},menu:false,error:''};
let renderSequence=0, noticeTimer;
export async function request(path,method='GET',body) {
  const options={method,headers:method==='GET'?{}:{'Content-Type':'application/json'},body:method==='GET'?undefined:JSON.stringify(body??{})};
  const controller=method==='GET'?new AbortController():null;
  const timeout=controller?setTimeout(()=>controller.abort(),12000):null;
  let response,data;
  try {
    response=await fetch('/api'+path,{...options,signal:controller?.signal});
    if(!response.headers.get('content-type')?.includes('application/json')) throw Error('El servidor devolvió una respuesta inesperada (HTTP '+response.status+').');
    data=await response.json();
  } catch(error) {
    if(controller?.signal.aborted) throw Error('El servidor tardó demasiado en responder.');
    throw error;
  } finally {
    if(timeout!==null) clearTimeout(timeout);
  }
  if(!response.ok) throw Object.assign(Error(data.error||'No se pudo completar la solicitud.'),{fields:data.fields});
  return data;
}
function notify(message) {
  notice.textContent=message;
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>notice.textContent='',4300);
}
export function modal(title,body,onSubmit,after) {
  if(!dialog.open) dialog.showModal();
  dialog.innerHTML='<div class="dialog-head"><h2 id="dialog-title">'+e(title)+'</h2><button type="button" class="btn" data-action="close" aria-label="Cerrar">Cerrar</button></div><div class="dialog-body">'+
    (onSubmit?'<form class="form"><div class="error" role="alert" id="form-error"></div>'+body+'<div class="actions"><button class="btn primary" type="submit">Guardar</button></div></form>':body)+'</div>';
  if(onSubmit) {
    const form=dialog.querySelector('form');
    after?.(form);
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      const submit=form.querySelector('[type=submit]'), error=form.querySelector('#form-error');
      if(submit.disabled) return;
      submit.disabled=true;error.textContent='';
      for(const field of form.querySelectorAll('[data-field-error]')) field.textContent='';
      try {
        const result=await onSubmit(new FormData(form),form);
        if(result?.temporaryPassword) {
          modal(result.reset?'Clave restablecida':'Cuenta creada','<p>Entrega esta contraseña temporal al usuario. Se muestra una sola vez.</p><code id="temporary-secret">'+e(result.temporaryPassword)+'</code> <button class="btn" id="copy-secret">Copiar</button>');
          dialog.querySelector('#copy-secret').onclick=()=>navigator.clipboard.writeText(dialog.querySelector('#temporary-secret').textContent);
          dialog.addEventListener('close',()=>dialog.replaceChildren(),{once:true});
        } else if(result?.link) {
          modal('Invitación creada', '<p>Enlace de demostración</p><p><a href="'+e(result.link)+'">'+e(result.link)+'</a></p>');
        } else {dialog.close();notify(result?.message||'Cambios guardados.');}
        await refresh();
      } catch(problem){
        const fields=Array.from(form.querySelectorAll('[data-field-error]'));
        let first;
        for(const field of fields) {
          field.textContent=[...new Set(problem.fields?.[field.dataset.fieldError]??[])].join(' ');
          if(!first&&field.textContent) first=field;
        }
        if(!first) error.textContent=problem.message;
        (first??error).scrollIntoView({block:'nearest'});
      }
      finally {submit.disabled=false;}
    });
  }
  dialog.querySelector('[data-action=close]').focus({preventScroll:true});
}
export function context() {
  return {state,modal,request,notify,refresh};
}
const current=()=>nav.find(([path])=>path===state.page)||nav[0];
function shell(main) {
  const allowed=nav.filter(n=>n[3].split(' ').includes(state.user.role));
  return '<div class="layout"><aside class="sidebar '+(state.menu?'open':'')+'"><a class="brand" href="/" data-nav><img src="/marca.svg" alt=""><span>Fuy Aventura<small>Gestión de operaciones</small></span></a>'+
    '<nav class="nav" aria-label="Menú principal">'+allowed.map(([path,title,glyph])=>'<a href="/'+path+'" data-nav '+(path===state.page?'aria-current="page"':'')+'>'+icon(glyph)+e(title)+'</a>').join('')+'</nav>'+
    '<div class="sidebar-foot"><div class="profile"><span class="avatar">'+e(state.user.name.split(' ').slice(0,2).map(x=>x[0]).join('').toUpperCase())+'</span><div>'+e(state.user.name)+'<small>'+e(roles[state.user.role])+'</small></div></div></div></aside>'+
    '<div class="workspace"><header class="top"><div class="crumb">'+action('Menú','','menu','menu-btn')+icon(current()[2])+'<span>Operaciones /</span><strong>'+e(current()[1])+'</strong></div><div class="top-right">'+
    (state.demo?'<span class="badge demo-label">Demostración</span><label><select aria-label="Perfil de demostración" id="demo-role">'+ui.options(Object.entries(roles),state.user.role)+'</select></label>':'')+
    action('Salir','','logout')+'</div></header><main id="view">'+main+'</main></div></div>';
}
const dateAt=(date,offset)=>{
  const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10);
};
function calendarRange() {
  const cursor=state.cursor;
  const weekday=(date)=>(new Date(date+'T12:00:00Z').getUTCDay()+6)%7;
  if(state.calendar==='day') return {from:cursor,to:cursor};
  if(state.calendar==='week') {
    const from=dateAt(cursor,-weekday(cursor));return {from,to:dateAt(from,6)};
  }
  const first=cursor.slice(0,7)+'-01',from=dateAt(first,-weekday(first));
  return {from,to:dateAt(from,41)};
}
const moveCalendar=step=>{
  if(state.calendar==='month') {
    const date=new Date(state.cursor.slice(0,7)+'-01T12:00:00Z');
    date.setUTCMonth(date.getUTCMonth()+step);state.cursor=date.toISOString().slice(0,10);
  } else state.cursor=dateAt(state.cursor,step*(state.calendar==='week'?7:1));
};
function query(includeCalendar=false) {
  const data={...(state.filters[state.page]??{}),...(includeCalendar?calendarRange():{})};
  return new URLSearchParams(Object.entries(data).filter(([,v])=>v)).toString();
}
const financeLinks=()=>state.user.role==='admin'?'<a href="/finanzas" class="btn" data-nav>Ver finanzas</a>':'';
const createButton=()=>'<button class="btn primary" type="button" data-action="new-reservation">'+icon('plus')+' Nueva reserva</button>';
function tripTable(rows,{quick=false}={}) {
  return table(['Salida','Fecha','Pasajeros','Estado','Asignaciones','Acciones'],rows.map(t=>[
    activityBadge(t.activity)+'<small>'+e(t.code)+'</small>', '<strong>'+e(formatDate(t.day))+'</strong><small>'+e(t.time)+'</small>',
    e(t.pax)+'<small>'+e(t.reservationCount)+' reservas</small>',stateBadge(t.status),
    '<strong>'+e(t.assignments.filter(a=>a.role==='guia').map(a=>a.name).join(', ')||'Sin guías')+'</strong><small>'+e(t.vehicles.map(v=>v.name).join(', ')||'Sin vehículos')+'</small>',
    '<div class="actions">'+action(state.user.role==='office'?'Ver salida':'Ver logística',t.id,'view-trip')+
      (!quick&&state.user.role!=='office'&&!['done','cancelled','running'].includes(t.status)?action('Editar viaje',t.id,'edit-trip')+action('Preparar logística',t.id,'plan-trip','primary'):'')+'</div>',
  ]));
}
function homePage(data) {
  const glyphs=['trip','users','check','clock','users','van','map'];
  const cards=Object.entries(data.stats).map(([label,value],i)=>stat(label,number(value),glyphs[i]));
  if(Object.hasOwn(data,'sales')) cards.push(stat('Ventas reservadas del día',clp(data.sales),'money'));
  const picks=data.upcoming.filter(t=>t.day===data.date).flatMap(t=>t.picks.map(p=>({...p,trip:t.id})));
  const feed=picks.length?'<div class="feed">'+picks.map(p=>'<article><strong>'+e(p.time)+'</strong><div><strong>'+e(p.place)+'</strong><small>'+e(p.name)+' · '+e(p.pax)+' pasajeros</small></div>'+action('Ver salida',p.trip,'view-trip')+'</article>').join('')+'</div>':empty('No hay recogidas especiales para hoy.');
  return '<header class="hero"><div><div class="date">'+icon('calendar')+e(formatDate(data.date,{weekday:'long',day:'numeric',month:'long',year:'numeric'}))+'</div><h1>Operaciones del día</h1><p>Salidas, pasajeros y recogidas en Choshuenco.</p></div>'+createButton()+'</header>'+
    '<div class="cards">'+cards.join('')+'</div>'+panel('Próximas salidas',tripTable(data.upcoming,{quick:true}),'<div class="actions">'+financeLinks()+'<a class="btn" href="/calendario" data-nav>Calendario</a></div>')+
    '<div style="height:16px"></div>'+panel('Recogidas de hoy',picks.length?content(feed):feed);
}
function filterControls(kind,{dates=true}={}) {
  const filters=state.filters[state.page]??{};
  const opts=kind==='reservas'?[['active','Activas'],['cancelled','Canceladas']]:Object.entries(states);
  return '<form class="filters" id="data-filters">'+(dates?field('from','Desde',filters.from,'date','')+field('to','Hasta',filters.to,'date',''):'')+
    select('activity','Actividad',[['','Todas'],...Object.entries(activityNames)],filters.activity)+field('time','Horario',filters.time,'time','')+
    select('status','Estado',[['','Todos'],...opts],filters.status)+'<button class="btn" type="submit">Filtrar</button>'+action('Limpiar','','clear-filters')+'</form>';
}
function reservationsPage(rows) {
  const hasMoney=state.user.role!=='leader';
  return heading('Reservas','Clientes, cupos y abonos por salida.',download('reservas',query())+createButton())+filterControls('reservas')+
    panel('Listado de reservas',table(['Reserva','Titular','Salida','Pasajeros','Origen',...(hasMoney?['Abonado / Saldo']:[]),'Acciones'],rows.map(r=>[
      '<strong>'+e(r.code)+'</strong><small>'+e(r.cancelled?'Cancelada':'Activa')+'</small>','<strong>'+e(r.name)+'</strong>'+(r.verifyContact?'<small>Verificar contacto histórico</small>':'')+'<small>'+'<a href="tel:'+e((r.phoneE164||r.phone).replace(/\s/g,''))+'">'+e(r.phone)+'</a></small>',
      activityBadge(r.activity)+'<small>'+e(formatDate(r.day))+' · '+e(r.time)+'</small>',e(r.pax)+'<small>'+e(r.pickup?'Recogida':'Agencia')+'</small>',e(r.origin),
      ...(hasMoney?[e(clp(r.paid))+' / '+e(clp(r.balance))]:[]),
      '<div class="actions">'+action('Ver',r.id,'view-reservation')+
        (!r.cancelled&&(r.tripStatus==='done'?state.user.role==='admin':hasMoney||state.user.can_edit)?action(r.tripStatus==='done'?'Corregir pasajeros':'Editar',r.id,'edit-reservation'):'')+
        (!r.cancelled&&hasMoney&&r.balance>0?action('Abono',r.id,'payment'):'')+'</div>',
    ])));
}
function calendarPage(rows) {
  const {from,to}=calendarRange(), count=state.calendar==='month'?42:state.calendar==='week'?7:1;
  const title=state.calendar==='month'?formatDate(state.cursor,{month:'long',year:'numeric'}):
    state.calendar==='week'?formatDate(from)+' – '+formatDate(to):formatDate(from,{weekday:'long',day:'numeric',month:'long'});
  const header=['lun','mar','mié','jue','vie','sáb','dom'].map(w=>'<div class="cal-title">'+w+'</div>').join('');
  const days=Array.from({length:count},(_,i)=>{
    const date=dateAt(from,i), list=rows.filter(t=>t.day===date);
    const classes=(date===state.date?' today':'')+(state.calendar==='month'&&date.slice(0,7)!==state.cursor.slice(0,7)?' outside':'');
    return '<div class="cal-day'+classes+'" aria-label="'+e(formatDate(date,{day:'numeric',month:'long'}))+'"><span class="cal-number">'+e(date.slice(-2))+'</span>'+
      list.map(t=>'<button class="event '+e(t.activity.toLowerCase())+'" data-action="view-trip" data-id="'+e(t.id)+'"><strong>'+e(t.time)+'</strong> '+e(t.activity==='RAF'?'Rafting':t.activity==='FLO'?'Flotada':'Pesca')+' · '+e(t.pax)+' pax</button>').join('')+'</div>';
  }).join('');
  return heading('Calendario','Viajes y reservas agrupadas por salida.',createButton())+filterControls('calendario',{dates:false})+
    panel(title,'<div class="calendar-wrap">'+(state.calendar==='day'?tripTable(rows,{quick:true}):'<div class="calendar cal-'+state.calendar+'">'+header+days+'</div>')+'</div>',
      '<div class="segmented">'+action('Anterior','','calendar-prev')+action('Hoy','','calendar-now')+action('Siguiente','','calendar-next')+
      ['month','week','day'].map((v,i)=>action(['Mes','Semana','Día'][i],v,'calendar-mode',state.calendar===v?'primary':'')).join('')+'</div>');
}
function tripsPage(rows) {
  const logistics=state.page==='logistica';
  return heading(logistics?'Logística':'Viajes',logistics?'Dotación, vehículos y recogidas por salida.':'Salidas agrupadas por actividad, modalidad y horario.',
    download(logistics?'logistica':'viajes',query())+(logistics?download('recogidas',query()):createButton()))+
    filterControls(state.page)+panel(logistics?'Salidas para preparar':'Salidas',tripTable(rows));
}
function view() {
  if(state.error) return '<p class="error" role="alert">'+e(state.error)+'</p>';
  if(!state.data||!state.meta) return '<p class="empty">Cargando…</p>';
  if(state.page==='') return homePage(state.data);
  if(state.page==='reservas') return reservationsPage(state.data);
  if(state.page==='calendario') return calendarPage(state.data);
  if(['viajes','logistica'].includes(state.page)) return tripsPage(state.data);
  if(state.page==='configuracion') return settingsPage(context());
  return financePage(context(),query());
}
function authView() {
  const params=new URLSearchParams(location.search);
  const purpose=params.has('invite')?'invite':params.has('reset')?'reset':'';
  const screen=state.user?.temporary?'temporary':purpose?'redeem':state.recover?'recover':'login';
  const titles={temporary:'Elige tu contraseña definitiva (mínimo 12 caracteres)',redeem:'Configurar contraseña',recover:'Recuperar acceso',login:'Iniciar sesión'};
  app.innerHTML='<div class="auth"><section class="panel"><img src="/marca.svg" alt=""><h1>Fuy Aventura</h1><h2>'+titles[screen]+'</h2>'+
    '<form class="form" id="auth-form" data-screen="'+screen+'"><div class="error" role="alert"></div>'+
    (!['redeem','temporary'].includes(screen)?field('email','Correo electrónico','','email','required autocomplete="username"'):'')+
    (screen!=='recover'?field('password','Contraseña','','password','required autocomplete="'+(purpose||screen==='temporary'?'new-password':'current-password')+'" maxlength="128"'):'')+
    '<button class="btn primary" type="submit">'+(screen==='recover'?'Enviar enlace':['redeem','temporary'].includes(screen)?'Guardar contraseña':'Ingresar')+'</button></form>'+
    (state.demo&&!purpose?'<div class="actions">'+Object.entries(roles).map(([id,label])=>action(label,id,'demo')).join('')+'</div>':'')+
    (!purpose&&screen!=='temporary'?action(state.recover?'Volver al ingreso':'Olvidé mi contraseña','','recover'):'')+'</section></div>';
}
function render() {
  if(!state.user||state.user.temporary) {authView();return;}
  app.innerHTML=shell(view());
}
async function refresh({quiet=false}={}) {
  if(!state.user||state.user.temporary) {render();return;}
  const version=++renderSequence;
  const page=state.page;
  if(!quiet&&!state.data) render();
  const q=query(page==='calendario');
  const route=page===''?'/home':page==='reservas'?'/reservations':page==='calendario'||page==='viajes'||page==='logistica'?'/trips':
    ['reportes','finanzas'].includes(page)?'/finance':'/meta';
  try {
    const [meta,data]=await Promise.all([request('/meta'),request(route+(q?'?'+q:''))]);
    if(version!==renderSequence||!state.user) return;
    if(quiet&&JSON.stringify([meta,data])===JSON.stringify([state.meta,state.data])) return;
    Object.assign(state,{meta,data,error:''});
  } catch(problem) {
    if(version!==renderSequence) return;
    if(quiet) return;
    state.error=problem.message;
  }
  render();
}
function navigate(path,push=true) {
  const match=nav.find(n=>n[0]===path&&n[3].split(' ').includes(state.user?.role));
  const page=match?.[0]??'';
  if(push&&location.pathname!=='/'+page) history.pushState({},'','/'+page);
  Object.assign(state,{page,menu:false,error:'',data:null});
  return refresh();
}
async function switchDemo(role) {
  const {user}=await request('/auth/demo','POST',{role});
  state.user=user;
  await navigate(location.pathname.slice(1));
}
async function operate(key,id,button) {
  if(key==='menu'){state.menu=!state.menu;document.querySelector('.sidebar').classList.toggle('open',state.menu);return;}
  if(key==='close'){dialog.close();return;}
  if(key==='demo') return switchDemo(id);
  if(key==='logout') {
    await request('/auth/logout','POST');Object.assign(state,{user:null,meta:null,data:null});render();return;
  }
  if(key==='recover') {state.recover=!state.recover;render();return;}
  if(key==='clear-filters') {state.filters[state.page]={};return refresh();}
  if(key.startsWith('calendar-')) {
    if(key==='calendar-mode') state.calendar=id;
    if(key==='calendar-now') state.cursor=state.date;
    if(key==='calendar-prev'||key==='calendar-next') moveCalendar(key==='calendar-prev'?-1:1);
    return refresh();
  }
  if(key==='new-reservation') return reservationModal(context());
  if(['view-reservation','edit-reservation','payment','cancel-reservation'].includes(key)) {
    const row=state.data.find(r=>r.id===id);
    if(key==='payment') return recordPayment(context(),row);
    return reservationModal(context(),row,key==='view-reservation');
  }
  if(['view-trip','plan-trip','edit-trip','transition-trip','cancel-trip','approve-trip'].includes(key)) {
    button.disabled=true;
    try {return tripModal(context(),await request('/trips/'+id),key);}
    finally {button.disabled=false;}
  }
  if(key==='settings-tab') {state.settingsTab=id;return render();}
  if(key==='finance-tab') {state.financeTab=id;return render();}
  if(key==='report-tab') {state.reportTab=id;return render();}
  if(key.startsWith('settings-')) return settingsModal(context(),key.slice(9),id);
  if(key.startsWith('finance-')) return financeModal(context(),key.slice(8),id);
}
document.addEventListener('click',event=>{
  const link=event.target.closest('[data-nav]');
  if(link){event.preventDefault();void navigate(new URL(link.href).pathname.slice(1));return;}
  const button=event.target.closest('[data-action]');
  if(button) void operate(button.dataset.action,button.dataset.id,button).catch(problem=>notify(problem.message));
});
document.addEventListener('change',event=>{
  if(event.target.id==='demo-role') void switchDemo(event.target.value).catch(problem=>notify(problem.message));
});
document.addEventListener('submit',async event=>{
  const form=event.target;
  if(form.id==='data-filters'||form.id==='finance-filters') {
    event.preventDefault();state.filters[state.page]=Object.fromEntries(new FormData(form));await refresh();return;
  }
  if(form.id!=='auth-form') return;
  event.preventDefault();
  const values=Object.fromEntries(new FormData(form)), screen=form.dataset.screen, query=new URLSearchParams(location.search);
  const error=form.querySelector('.error'),submit=form.querySelector('[type=submit]');
  error.textContent='';submit.disabled=true;
  try {
    if(screen==='redeem') {
      const purpose=query.has('invite')?'invite':'reset';
      await request('/auth/redeem','POST',{...values,purpose,token:query.get(purpose)});
      history.replaceState({},'','/');render();notify('Contraseña actualizada.');
    } else if(screen==='recover') {
      await request('/auth/recover','POST',values);state.recover=false;render();notify('Si la cuenta está activa, recibirá un correo.');
    } else if(form.dataset.screen==='temporary') {
      await request('/auth/password','POST',values);state.user=null;render();notify('Contraseña guardada. Ingresa con tu nueva contraseña.');
    } else {state.user=(await request('/auth/login','POST',values)).user;await navigate(location.pathname.slice(1));}
  } catch(problem) {error.textContent=problem.message;}
  finally {submit.disabled=false;}
});
addEventListener('popstate',()=>void navigate(location.pathname.slice(1),false));
try {
  const session=await request('/auth/session');
  Object.assign(state,session,{cursor:session.date});
  if(new URLSearchParams(location.search).has('invite')||new URLSearchParams(location.search).has('reset')) state.user=null;
  if(state.user) await navigate(location.pathname.slice(1),false);
  else render();
  setInterval(()=>{if(state.user&&!state.user.temporary&&state.page===''&&!dialog.open&&!state.menu&&!document.hidden) void refresh({quiet:true});},20000);
} catch(problem) {
  app.innerHTML='<div class="loading"><section class="panel startup-error" role="alert"><h2>No se pudo cargar Fuy Aventura</h2><p>'+e(problem.message)+'</p><div class="actions"><a class="btn" href="/">Volver a intentar</a><a href="/api/health">Comprobar servidor</a></div></section></div>';
}
