(async()=>{
const ui=(()=>{

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const symbols={
  home:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 3h2"/>',
  book:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 9h6m-6 4h6m-6 4h4"/>',
  trip:'<path d="m3 18 6-11 4 6 3-4 5 9H3Z"/><path d="M5 21h14"/>',
  logistics:'<circle cx="6" cy="5" r="2"/><circle cx="18" cy="19" r="2"/><path d="M8 5h8a4 4 0 0 1 0 8H8a3 3 0 1 0 0 6h8"/>',
  users:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m1-15a3 3 0 0 1 0 6m2 3a4 4 0 0 1 3 4v2"/>',
  money:'<rect x="3" y="6" width="18" height="13" rx="2"/><circle cx="12" cy="12.5" r="2.5"/><path d="M6 12h.1m11.9 0h.1"/>',
  graph:'<path d="M3 3v18h18M8 17v-4m5 4V9m5 8V5"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="m9 4 1-2h4l1 2 2 1 2-.1 2 3-1 2v4l1 2-2 3-2-.1-2 1-1 2h-4l-1-2-2-1-2 .1-2-3 1-2v-4l-1-2 2-3 2 .1Z"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  van:'<rect x="3" y="6" width="18" height="11" rx="3"/><path d="M7 17v3m10-3v3M3 12h18m-9-6v6"/>',
  map:'<path d="M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  down:'<path d="M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4"/>',
  left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  exit:'<path d="M10 4H5v16h5m4-13 5 5-5 5m-5-5h10"/>',
};
const icon=(key)=>'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(symbols[key]||'')+'</svg>';
const clp=value=>value===null||value===undefined?'—':new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(value);
const number=value=>new Intl.NumberFormat('es-CL',{maximumFractionDigits:1}).format(value);
const percent=value=>new Intl.NumberFormat('es-CL',{style:'percent',maximumFractionDigits:1}).format(value);
const formatDate=(value,options={day:'numeric',month:'short'})=>new Intl.DateTimeFormat('es-CL',{...options,timeZone:'America/Santiago'}).format(new Date(value+'T12:00:00Z'));
const states={pending:'Por preparar',created:'En proceso',confirmed:'En proceso',running:'En proceso',done:'Finalizado',cancelled:'Cancelado',review:'Requiere revisión logística'};
const roles={admin:'Host',leader:'Trip Leader',office:'Administración'};
const staffTypes={team:'Equipo',freelance:'Freelance'};
const duties={guia:'Guía',seguridad:'Seguridad',fotografo:'Fotógrafo'};
const modes={normal:'Regular',full:'Full Day',morning:'Medio día mañana',afternoon:'Medio día tarde'};
const activityNames={RAF:'Rafting Río Fuy',FLO:'Flotada familiar',PES:'Pesca con mosca'};
const stateBadge=state=>'<span class="badge '+escape(state)+'">'+escape(states[state]||state)+'</span>';
const activityBadge=activity=>'<span class="badge '+escape(activity.toLowerCase())+'">'+escape(activityNames[activity]||activity)+'</span>';
const action=(label,id='',key='',style='')=>'<button class="btn '+style+'" type="button" data-action="'+escape(key)+'" data-id="'+escape(id)+'">'+escape(label)+'</button>';
const empty=(message='No hay registros para este período.')=>'<p class="empty">'+escape(message)+'</p>';
const panel=(title,body,right='')=>'<section class="panel"><div class="section-head"><h2>'+escape(title)+'</h2>'+right+'</div>'+body+'</section>';
const heading=(title,body='',buttons='')=>'<header class="heading"><div><h1>'+escape(title)+'</h1>'+(body?'<p>'+escape(body)+'</p>':'')+'</div><div class="actions">'+buttons+'</div></header>';
const table=(columns,rows)=>rows.length?'<div class="scroll"><table><thead><tr>'+columns.map(t=>'<th scope="col">'+escape(t)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':empty();
const content=body=>'<div class="content">'+body+'</div>';
const stat=(label,value,glyph='graph')=>'<article class="stat"><span class="glyph">'+icon(glyph)+'</span><span class="value">'+escape(value)+'</span><span class="label">'+escape(label)+'</span></article>';
const options=(pairs,chosen)=>pairs.map(([id,label])=>'<option value="'+escape(id)+'"'+(String(id)===String(chosen)?' selected':'')+'>'+escape(label)+'</option>').join('');
const choices=items=>items.map(item=>[item,item]);
const select=(name,label,pairs,chosen,attrs='')=>'<label>'+escape(label)+'<select name="'+name+'" '+attrs+'>'+options(pairs,chosen)+'</select></label>';
const field=(name,label,value='',type='text',attrs='required')=>'<label>'+escape(label)+'<input name="'+name+'" type="'+type+'" value="'+escape(value)+'" '+attrs+'></label>';
const textArea=(name,label,value='')=>'<label>'+escape(label)+'<textarea name="'+name+'" maxlength="1000">'+escape(value)+'</textarea></label>';
const check=(name,label,checked=false,value='1')=>'<label class="checkbox"><input type="checkbox" name="'+name+'" value="'+escape(value)+'"'+(checked?' checked':'')+'>'+escape(label)+'</label>';
const grid=body=>'<div class="grid">'+body+'</div>';
const fieldset=(title,body)=>'<fieldset class="fieldset"><legend>'+escape(title)+'</legend>'+body+'</fieldset>';
const chart=(rows,formatter=number)=>{
  if(!rows.length) return empty();
  const max=Math.max(...rows.map(([,value])=>Math.abs(value)),1);
  return content(rows.map(([title,value])=>'<div class="bar-row"><span>'+escape(title)+'</span><div class="chart-track" aria-hidden="true"><div class="bar-fill" style="width:'+Math.abs(value)/max*100+'%"></div></div><strong>'+escape(formatter(value))+'</strong></div>').join(''));
};
const download=(key,query)=>'<a class="btn" href="/api/export/'+key+(query?'?'+escape(query):'')+'">'+icon('down')+' Excel</a>';

return {escape,icon,clp,number,percent,formatDate,states,roles,staffTypes,duties,modes,activityNames,stateBadge,activityBadge,action,empty,panel,heading,table,content,stat,options,choices,select,field,textArea,check,grid,fieldset,chart,download};
})();
const forms=(()=>{
const {escape:e,field,select,choices,grid,fieldset,textArea,check,action,table,empty,stateBadge,activityBadge,clp,formatDate,roles,staffTypes,duties,states,modes,activityNames,panel,content}=ui;

const origins=['TikTok','Instagram','Facebook','Ads','Tour operador','Base','Promoción en terreno','Otro'];
const methods=['Transferencia','Efectivo','Tarjeta','Otro'];
const vals=data=>Object.fromEntries(data);
const amount=(name,label,value='',max=100000000,attrs='required')=>field(name,label,value,'number',attrs+' min="0" max="'+max+'" step="1"');
const dataRows=obj=>'<dl>'+Object.entries(obj).map(([label,value])=>'<dt>'+e(label)+'</dt><dd>'+e(value??'—')+'</dd>').join('')+'</dl>';
const uniq=()=>crypto.randomUUID();

function reservationModal(ctx,r,readOnly=false) {
  if(readOnly) {
    const {user}=ctx.state;
    const pickup=r.pickup?fieldset('Recogida',dataRows({'Lugar':r.pickup.place,'Referencia':r.pickup.address,'Hora':r.pickup.time,'Pasajeros':r.pickup.pax,'Observaciones':r.pickup.notes})):empty('Llegada a la agencia.');
    ctx.modal(r.code,'<div class="detail">'+activityBadge(r.activity)+dataRows({
      ...(r.firstName?{Nombre:r.firstName,Apellido:r.surname}:{Titular:r.name}),Teléfono:r.phone,Correo:r.email||'Sin correo',Fecha:formatDate(r.day),Horario:r.time,Modalidad:modes[r.modality],Río:r.river||'—',
      Pasajeros:r.pax,Menores:r.minors,Origen:r.origin,Estado:r.cancelled?'Cancelada':'Activa',Observaciones:r.notes||'—',
      ...(user.role==='leader'?{}:{'Abono previsto':r.deposit+'%',Total:clp(r.gross),Recibido:clp(r.paid),Saldo:clp(r.balance)}),
    })+pickup+(r.payments?.length?panel('Abonos registrados',table(['Fecha','Medio','Monto'],r.payments.map(p=>[e(formatDate(p.day)),e(p.method),e(clp(p.amount))]))):'')+
      '<div class="actions">'+action('Ver salida',r.trip_id,'view-trip')+
      (!r.cancelled&&['pending','failed','unknown'].includes(r.mailState)?action(r.mailState==='pending'?'Enviar confirmación':'Reintentar correo',r.id,'retry-mail'):'')+
      (!r.cancelled&&r.tripStatus==='done'?(user.role==='admin'?action('Corregir pasajeros',r.id,'edit-reservation'):''):
        !r.cancelled&&(user.role!=='leader'||user.can_edit)?action('Editar',r.id,'edit-reservation')+action('Cancelar reserva',r.id,'cancel-confirm','danger'):'')+'</div></div>');
    document.querySelector('[data-action=retry-mail]')?.addEventListener('click',()=>ctx.modal('Enviar confirmación '+r.code,'<p>'+e(r.email)+'</p>'+(r.mailState==='unknown'?'<p>El envío anterior quedó sin confirmar. Comprueba si llegó antes de reenviar.</p>':''),()=>ctx.request('/reservations/'+r.id+'/email','POST',{})));
    document.querySelector('[data-action=cancel-confirm]')?.addEventListener('click',()=>{
      ctx.modal('Cancelar '+r.code,'<p>La reserva se conservará en el historial y sus pasajeros se retirarán del viaje.</p>',()=>ctx.request('/reservations/'+r.id+'/cancel','POST',{}));
    });
    return;
  }
  if(r?.tripStatus==='done') {
    const path='/reservations/'+r.id+'/';
    const fishing=r.activity==='PES';
    const counts=form=>({pax:Number(form.elements.pax.value),minors:Number(form.elements.minors.value),
      previousPax:r.pax,previousMinors:r.minors});
    let quote;
    ctx.modal('Corregir pasajeros · '+r.code,
      dataRows({Titular:r.name,Fecha:formatDate(r.day),Horario:r.time,'Total anterior':clp(r.gross)})+
      '<p>Salida finalizada. Incluye a los menores en el total de pasajeros.</p>'+
      grid(field('pax','Pasajeros totales',r.pax,'number','required min="1" max="'+(fishing?2:200)+'"')+
        amount('minors','De los cuales son menores de 12 años',r.minors,fishing?0:200))+
      '<p data-summary aria-live="polite"></p>'+field('reason','Motivo de la corrección','','text','required maxlength="300"'),
      (data,form)=>{
        if(!quote) throw Error('Espera el cálculo del saldo.');
        return ctx.request(path+'passengers','POST',{...counts(form),...quote,reason:data.get('reason')});
      },form=>{
        let revision=0;
        const summary=form.querySelector('[data-summary]');
        async function calculate(){
          const current=++revision;
          quote=null;
          const values=counts(form);
          summary.textContent='Calculando…';
          try {
            const result=await ctx.request(path+'preview-passengers','POST',values);
            if(current!==revision) return;
            quote=result;
            summary.textContent=(values.pax-values.minors)+' adultos · '+values.minors+' menores · Total '+clp(result.gross)+' · Saldo '+clp(result.balance);
          } catch(error) {if(current===revision) summary.textContent=error.message;}
        }
        form.elements.pax.addEventListener('input',calculate);
        form.elements.minors.addEventListener('input',calculate);
        calculate();
      });
    return;
  }
  const row=r??{},p=row.pickup??{};
  const catalog=ctx.state.meta.activities;
  const activity=row.activity||'RAF';
  let requestId=r?null:uniq(), lastAttempt;
  const isLeader=ctx.state.user.role==='leader';
  const regions=new Intl.DisplayNames(['es-CL'],{type:'region'});
  const countries=ctx.state.meta.phoneCountries.map(([code,prefix])=>{
    const flag=String.fromCodePoint(...Array.from(code,c=>127397+c.charCodeAt(0)));
    return [code,flag+' '+regions.of(code)+' +'+prefix];
  }).sort(([a],[b])=>regions.of(a).localeCompare(regions.of(b),'es'));
  const inactiveLocation=p.locationId&&!ctx.state.meta.locations.some(l=>l.id===p.locationId);
  const html=
    fieldset('Titular',grid(field('firstName','Nombre',row.firstName||row.name)+field('surname','Apellido',row.surname,'text',r&&!row.surname?'':'required')+field('email','Correo electrónico (opcional)',row.email,'email','autocomplete="off"')+select('phoneCountry','País / Código telefónico',countries,row.phoneCountry||'CL')+field('phone','Número de teléfono',row.phone,'tel','required autocomplete="tel" placeholder="Ej. +54 9 11 2345 6789"'))+'<p class="field-hint">Pega el número completo con + o 00, o elige el país e ingresa el número local.</p>')+
    fieldset('Salida',grid(select('activity','Actividad',catalog.map(a=>[a.id,a.name]),activity)+
      '<span data-river>'+select('river','Río',choices(['Fuy','Enco']),row.river)+'</span>'+
      field('day','Fecha',row.day||ctx.state.date,'date')+field('time','Horario',row.time||'10:30','time','required list="departure-hours"')+
      '<datalist id="departure-hours"></datalist>'+amount('pax','Pasajeros totales (incluye menores)',row.pax??2,200)+amount('minors','Menores de 12 años',row.minors??0,200))+
      '<div class="actions"><button class="btn" type="button" data-find-trip>Buscar salidas de la fecha</button></div><div data-matching-trips></div>'+
      '<p class="alert" id="pax-warning"></p><p class="field-hint">Selecciona un horario sugerido o ingresa una hora manualmente.</p>')+
    fieldset('Origen y cobro',grid(select('origin','Origen',choices(origins),row.originType||'Instagram')+
      '<span data-origin>'+field('customOrigin','Origen personalizado',row.originType==='Otro'?row.origin:'')+'</span>'+
      (isLeader?'':amount('discount','Descuento (%)',row.discount??0,100)+select('deposit','Estado de abono',[['50','Abono del 50%'],['100','Abono del 100%']],row.deposit)+select('method','Medio de pago previsto',choices(methods),row.method)))+
      (isLeader?'':'<p class="field-hint">Registra el dinero recibido desde la acción Abono.</p>'))+
    fieldset('Transporte',select('transport','Traslado',[['agency','Llega a la agencia'],['pickup','Requiere transporte']],row.transport)+
      '<div class="grid" data-pickup>'+select('locationId','Punto de recogida',[['','Otro lugar'],...ctx.state.meta.locations.filter(l=>l.active).map(l=>[l.id,l.name]),
        ...(inactiveLocation?[[p.locationId,p.place]]:[])],p.locationId)+
      '<span data-place>'+field('place','Nombre del lugar',p.place)+'</span>'+field('address','Dirección o referencia',p.address)+
      field('pickupTime','Hora de recogida',p.time,'time')+amount('pickupPax','Pasajeros de recogida',p.pax??1,200)+textArea('pickupNotes','Observaciones de recogida',p.notes)+'</div>')+
    textArea('notes','Observaciones de la reserva',row.notes);
  ctx.modal(r?'Editar '+r.code:'Nueva reserva',html,(data,form)=>{
    const input=vals(data);
    input.phone=input.phone.trim();
    if(input.activity!=='PES') input.modality='normal';
    const selected=ctx.state.meta.locations.find(l=>l.id===input.locationId);
    const transport=input.transport==='pickup'?{type:'pickup',locationId:input.locationId,place:selected?.name||input.place||p.place,
      address:input.address,time:input.pickupTime,pax:Number(input.pickupPax),notes:input.pickupNotes}:{type:'agency'};
    Object.assign(input,{pax:Number(input.pax),minors:Number(input.minors||0),discount:Number(input.discount||0),transport});
    if(!r) {
      const fingerprint=JSON.stringify(input);
      if(lastAttempt&&fingerprint!==lastAttempt) requestId=uniq();
      lastAttempt=fingerprint;
      input.requestId=requestId;
    }
    return ctx.request('/reservations'+(r?'/'+r.id:''),r?'PATCH':'POST',input);
  },form=>{
    const els=form.elements;
    els.phone.addEventListener('input',()=>{
      const value=els.phone.value.replace(/[\s()\u200b-\u200f-]/g,'').replace(/^00/,'+');
      if(!value.startsWith('+')) return;
      const matches=ctx.state.meta.phoneCountries.filter(([,prefix])=>value.startsWith('+'+prefix));
      if(matches.length===1) els.phoneCountry.value=matches[0][0];
    });


    function toggle(container,enabled) {
      container.hidden=!enabled;
      for(const element of container.querySelectorAll('input,select,textarea')) element.disabled=!enabled;
    }
    function update(event) {
      const options=catalog.find(a=>a.id===els.activity.value);

      const schedule=options.schedules;
      const changed=event?.target===els.activity;
      if(options.id==='PES'&&!els.modality) {
        const choices=Object.keys(schedule).map(key=>[key,modes[key]]);
        els.activity.closest('label').insertAdjacentHTML('afterend',select('modality','Jornada de pesca',choices,row.modality));
      } else if(options.id!=='PES'&&els.modality) {
        els.modality.closest('label').remove();
      }
      const times=schedule[els.modality?.value??'normal']??[];
      form.querySelector('#departure-hours').innerHTML=times.map(t=>'<option value="'+e(t)+'"></option>').join('');
      if((changed||event?.target===els.modality)&&times.length) els.time.value=times[0];
      toggle(form.querySelector('[data-river]'),options.id==='PES');
      els.minors.disabled=options.id==='PES';
      els.pax.max=options.id==='PES'?2:200;
      els.minors.max=els.pax.value||0;
      const warning=form.querySelector('#pax-warning');
      warning.textContent=Number(els.pax.value)>options.max&&options.id!=='PES'?'Supera el máximo habitual. La salida requerirá revisión logística.':'';
      toggle(form.querySelector('[data-origin]'),els.origin.value==='Otro');
      const pick=els.transport.value==='pickup';
      toggle(form.querySelector('[data-pickup]'),pick);
      toggle(form.querySelector('[data-place]'),pick&&!els.locationId.value);
      els.pickupPax.max=els.pax.value||1;
    }
    const matching=form.querySelector('[data-matching-trips]');
    const finder=form.querySelector('[data-find-trip]');
    finder.addEventListener('click',async()=>{
      if(!els.day.value) {els.day.reportValidity();return;}
      finder.disabled=true;
      const date=els.day.value, activity=els.activity.value;
      try {
        const q=new URLSearchParams({from:date,to:date,activity});
        const departures=(await ctx.request('/trips?'+q)).filter(t=>!['running','done','cancelled'].includes(t.status));
        if(els.day.value!==date||els.activity.value!==activity) return;
        if(!departures.length) {matching.innerHTML='<p class="field-hint">Todavía no hay salidas para esta actividad en la fecha seleccionada.</p>';return;}
        matching.innerHTML=select('existing_trip','Sumar a una salida existente',[['','Ingresar horario manualmente'],...departures.map(t=>[t.id,t.time+(t.activity==='PES'?' · '+modes[t.modality]:'')+(t.river?' · Río '+t.river:'')+' · '+t.code])]);
        els.existing_trip.addEventListener('change',()=>{
          const found=departures.find(t=>t.id===els.existing_trip.value);
          if(!found) return;
          if(els.modality) els.modality.value=found.modality;
          els.river.value=found.river||'Fuy';els.time.value=found.time;
          update();
        });
      } catch(error){matching.textContent=error.message;}
      finally {finder.disabled=false;}
    });
    update();
    form.addEventListener('input',update);
    form.addEventListener('change',event=>{
      if([els.day,els.activity].includes(event.target)) matching.textContent='';
      update(event);
    });
  });
}
function recordPayment(ctx,r) {
  const key=uniq();
  ctx.modal('Registrar abono · '+r.code,dataRows({...(r.firstName?{Nombre:r.firstName,Apellido:r.surname}:{Titular:r.name}),Saldo:clp(r.balance)})+
    grid(amount('amount','Monto recibido',r.balance,r.balance)+field('day','Fecha del pago',ctx.state.date,'date')+
      select('method','Medio de pago',choices(methods),r.method)), data=>{
      const input=vals(data);
      return ctx.request('/reservations/'+r.id+'/payment','POST',{...input,amount:Number(input.amount),id:key});
    });
}
const nextStates={pending:['cancelled'],review:['cancelled'],created:['confirmed','cancelled'],confirmed:['running','cancelled'],running:['done','cancelled'],done:['cancelled'],cancelled:[]};
function occupants(t) {
  return table(['Reserva','Titular','Teléfono','Pasajeros','Transporte'],t.reservations.map(r=>[e(r.code),e(r.name),e(r.phone),e(r.pax),e(r.transport==='pickup'?'Recogida':'Agencia')]));
}
function pickups(t) {
  return table(['Hora','Titular','Lugar','Referencia','Pasajeros','Observaciones'],t.picks.map(p=>[e(p.time),e(p.name),e(p.place),e(p.address),e(p.pax),e(p.notes)]));
}
function tripModal(ctx,t,key) {
  const path='/trips/'+t.id;
  const locked=['running','done','cancelled'].includes(t.status);
  const allowed=ctx.state.user.role!=='office';
  if(key==='view-trip') {
    const assignment=t.assignments.map(a=>[e(duties[a.role]),e(a.name)]);
    const vehicles=t.vehicles.map(v=>[e(v.name),e(v.plate),e(v.capacity)]);
    const buttons=(!locked?action('Preparar logística',t.id,'plan-trip','primary')+action('Editar viaje',t.id,'edit-trip'):'')+
      (t.status!=='cancelled'?action('Cancelar viaje',t.id,'cancel-trip','danger'):'')+
      
      (!locked&&ctx.state.user.role==='admin'&&t.requirements.exception?action('Autorizar excepción',t.id,'approve-trip'):'');
    ctx.modal((allowed?'Logística · ':'Salida · ')+t.code,'<div class="detail"><div class="actions">'+activityBadge(t.activity)+stateBadge(t.status)+'</div>'+
      dataRows({Fecha:formatDate(t.day),Hora:t.time,Modalidad:modes[t.modality],Pasajeros:t.pax,Reservas:t.reservationCount,
        'Duración (min)':t.duration,Observaciones:t.notes||'—'})+
      (allowed?'<div class="actions">'+buttons+'</div>':'')+panel('Reservas asociadas',occupants(t))+
      (allowed?panel('Personal asignado',table(['Función','Nombre'],assignment))+panel('Vehículos',table(['Nombre','Patente','Capacidad'],vehicles))+panel('Recogidas',pickups(t)):'')+'</div>');
    return;
  }
  if(key==='edit-trip') {
    ctx.modal('Editar viaje · '+t.code,'<p>El cambio se aplica a todas las reservas de esta salida ('+e(t.reservationCount)+').</p>'+grid(field('day','Fecha del viaje',t.day,'date')+field('time','Hora de salida',t.time,'time'))+amount('duration','Duración en minutos',t.duration,1080)+textArea('notes','Observaciones',t.notes),
      data=>ctx.request(path+'/edit','POST',{...vals(data),duration:Number(data.get('duration'))}));
    return;
  }
  if(key==='cancel-trip') {
    ctx.modal('Cancelar viaje '+t.code,'<p>¿Confirmas la cancelación de '+e(t.code)+' del '+e(formatDate(t.day))+' a las '+e(t.time)+'?</p>',()=>ctx.request(path+'/status','POST',{status:'cancelled'}));
    return;
  }
  if(key==='transition-trip') {
    ctx.modal('Cambiar estado · '+t.code,select('status','Estado siguiente',nextStates[t.status].filter(s=>s!=='cancelled').map(s=>[s,states[s]])),
      data=>ctx.request(path+'/status','POST',vals(data)));
    return;
  }
  if(key==='approve-trip') {
    ctx.modal('Autorizar excepción · '+t.code,'<p class="alert">Salida de '+e(t.pax)+' pasajeros. La dotación excepcional y las capacidades se validan al guardar la logística.</p>'+textArea('reason','Motivo de autorización'),
      data=>ctx.request(path+'/approve','POST',vals(data)));
    return;
  }
  const catalog=ctx.state.meta;
  const availability=item=>item.unavailable.includes(t.day)?' · No disponible':'';
  const dutiesList=t.activity==='RAF'?Object.keys(duties):['guia'];
  const issues=key=>'<p class="error" role="alert" data-field-error="'+key+'"></p>';
  const groups={guia:'Guías',seguridad:'Seguridad',fotografo:'Fotografía'};
  const staff=dutiesList.map(role=>fieldset(groups[role],catalog.staff.filter(s=>s.active&&s.duties.includes(role)).map(s=>
    check('staff_'+s.id,s.name,t.assignments.some(a=>a.staffId===s.id&&a.role===role),role)).join('')||empty('Sin personal disponible.'))).join('');
  const vehicles=catalog.vehicles.filter(v=>v.active).map(v=>check('vehicle',v.name+' · '+(v.capacity?v.capacity+' cupos':'Capacidad por configurar')+availability(v),t.vehicles.some(x=>x.vehicleId===v.id),v.id)).join('');
  const freelance='<details class="resource-add"><summary>Agregar guía freelance</summary>'+
    field('freelanceName','Nombre del guía freelance','','text','maxlength="120"')+'</details>';
  const manualVehicle='<details class="resource-add"><summary>Agregar otro vehículo</summary>'+
    grid(field('otherVehicleName','Nombre del vehículo','','text','maxlength="120"')+
      field('otherVehiclePlate','Patente (opcional)','','text','maxlength="30"')+
      field('otherVehicleCapacity','Cantidad de cupos','','number','min="1" max="200" step="1"'))+'</details>';
  ctx.modal('Preparar logística · '+t.code,
    '<div class="actions">'+activityBadge(t.activity)+stateBadge(t.status)+'</div>'+
    dataRows({Fecha:formatDate(t.day),Hora:t.time,Pasajeros:t.pax,Reservas:t.reservationCount})+
    (t.requirements.needsReview?'<p class="alert">El Host debe configurar y autorizar la excepción antes de preparar el viaje.</p>':'')+
    fieldset('Pasajeros',occupants(t))+
    fieldset('Asignación de personal',issues('staff')+'<p class="field-hint">Mínimo '+e(t.requirements.guides)+' guía(s) y '+e(t.requirements.safety)+' de seguridad. Capacidad de embarcaciones '+e(t.requirements.boats)+'.</p>'+grid(staff||empty('No hay personal activo.'))+freelance)+
    fieldset('Vehículos',issues('fleet')+(vehicles||empty('No hay vehículos activos.'))+manualVehicle)+fieldset('Recogidas',issues('pickups')+pickups(t))+textArea('notes','Observaciones',t.notes),data=>{
      const assignments=[...data].filter(([key,value])=>key.startsWith('staff_')&&value).map(([key,role])=>({staffId:key.slice(6),role}));
      const freelanceName=data.get('freelanceName').trim();
      const name=data.get('otherVehicleName').trim(),plate=data.get('otherVehiclePlate').trim(),capacity=data.get('otherVehicleCapacity');
      return ctx.request(path+'/logistics','POST',{assignments,vehicles:data.getAll('vehicle'),notes:data.get('notes'),
        ...(freelanceName?{freelanceName}:{}),...(name||plate||capacity?{otherVehicle:{name,plate,capacity:Number(capacity)}}:{})});
    });
}
const splitList=value=>value.split(',').map(s=>s.trim()).filter(Boolean);
const numericList=value=>splitList(value).map(Number);
const labels={staff:'Trabajador',vehicles:'Vehículo',locations:'Punto de recogida',tariffs:'Tarifa de actividad',activities:'Reglas de actividad',users:'Cuenta','transport-tariffs':'Tarifa de transporte'};
function settingsModal(ctx,section,id) {
  if(section==='reset-password') {
    const account=ctx.state.meta.users.find(row=>row.id===id);
    ctx.modal('Restablecer clave','<p>¿Generar una clave temporal para '+e(account.email)+'? Su clave anterior dejará de funcionar.</p>',()=>ctx.request('/accounts/'+id+'/reset-password','POST',{}));
    return;
  }
  if(['remove','suspend','restore'].includes(section)) {
    const account=ctx.state.meta.users.find(row=>row.id===id);
    const verb={remove:'Eliminar',suspend:'Suspender',restore:'Reactivar'}[section];
    ctx.modal(verb+' cuenta','<p>¿Confirmas que quieres '+verb.toLowerCase()+' la cuenta de '+e(account.name)+' ('+e(account.email)+')?</p>'+(section==='remove'?'<p>La eliminación es definitiva. Se conserva el historial operativo.</p>':''),()=>ctx.request('/accounts/'+id+'/'+(section==='remove'?'delete':section),'POST',{}));
    return;
  }
  const isGuide=section==='guide', resource=isGuide?'staff':section;
  const entry=ctx.state.meta[resource]?.find(row=>row.id===id)??{};
  if(section==='delete') {
    ctx.modal('Eliminar trabajador','<p>El registro se elimina si carece de historial.</p>',()=>ctx.request('/settings/staff/'+id,'DELETE'));
    return;
  }
  if(section==='audit') {
    void ctx.request('/audit').then(rows=>ctx.modal('Registro de acciones',table(['Fecha','Usuario','Acción','Registro'],rows.map(r=>[e(r.at),e(r.name||'Sistema'),e(r.action),e(r.target)]))))
      .catch(error=>ctx.notify(error.message));
    return;
  }
  const active=check('active','Activo',entry.active!==0);
  const unavailable=field('unavailable','Fechas no disponibles (AAAA-MM-DD, separadas por comas)',entry.unavailable?.join(', '),'text','');
  let html,transform=vals;
  if(resource==='staff') {
    const authorized=Object.entries(duties).filter(([role])=>!isGuide||role!=='guia');
    const rateRoles=Object.keys(duties);
    html=grid(field('name',isGuide?'Nombre del guía':'Nombre',entry.firstName||entry.name)+field('surname','Apellido (opcional)',entry.surname,'text',''))+
      select('engagement',isGuide?'Tipo de guía':'Tipo de personal',Object.entries(staffTypes),entry.engagement??'team')+active+
      fieldset(isGuide?'Otras funciones':'Funciones autorizadas',authorized.map(([role,label])=>check('duties',label,entry.duties?.includes(role),role)).join(''))+
      fieldset('Tarifas CLP por bajada',grid(rateRoles.map(role=>amount('rate_'+role,duties[role],entry.rates?.[role]??'',100000000,'')).join('')))+unavailable;
    transform=data=>({...vals(data),active:data.has('active'),duties:[...(isGuide?['guia']:[]),...data.getAll('duties')],unavailable:splitList(data.get('unavailable')),
      rates:Object.fromEntries(rateRoles.filter(role=>data.get('rate_'+role)).map(role=>[role,Number(data.get('rate_'+role))]))});
  }
  if(section==='vehicles') {
    html=grid(field('name','Nombre',entry.name)+field('plate','Patente',entry.plate)+amount('capacity','Capacidad',entry.capacity??1,200)+amount('cost','Costo operativo habitual',entry.cost??0))+active+unavailable;
    transform=data=>({...vals(data),active:data.has('active'),capacity:Number(data.get('capacity')),cost:Number(data.get('cost')),unavailable:splitList(data.get('unavailable'))});
  }
  if(section==='locations') {
    html=field('name','Nombre',entry.name)+active;
    transform=data=>({...vals(data),active:data.has('active')});
  }
  if(section==='tariffs') {
    html=grid(select('activity','Actividad',Object.entries(activityNames),entry.activity)+select('modality','Modalidad',Object.entries(modes),entry.modality)+
      select('river','Río (pesca)',choices(['Fuy','Enco']),entry.river)+amount('pax','Participantes (pesca)',entry.pax||1,2)+
      amount('adult','CLP adulto o precio total de pesca',entry.adult??0,50000000)+amount('minor','CLP menor',entry.minor??0,50000000)+amount('vat','IVA (%)',entry.vat??19,100));
    if(!id) html+='<p class="field-hint">Referencias de pesca por persona / pareja. Fuy $160.000 / $180.000 y Enco $200.000 / $220.000. Selecciona la modalidad exacta.</p>';
    transform=data=>({...vals(data),pax:Number(data.get('pax')),adult:Number(data.get('adult')),minor:Number(data.get('minor')),vat:Number(data.get('vat'))});
  }
  if(section==='activities') {
    html=grid(amount('min','Mínimo habitual',entry.min,21)+amount('max','Máximo habitual',entry.max,21)+amount('duration','Duración (minutos)',entry.duration,1080)+
      field('boats','Cupos por embarcación (separados por comas)',entry.boats.join(', ')))+
      fieldset('Horarios sugeridos',Object.entries(entry.schedules).map(([key,times])=>field('schedule_'+key,modes[key],times.join(', '),'text','')).join(''))+
      (entry.id==='PES'?'':fieldset('Dotación',textArea('bands','Un tramo por línea: límite, guías, seguridad',entry.bands.map(b=>b.join(', ')).join('\n'))+
        (entry.id==='RAF'?field('ratios','Guías por cada persona de seguridad',entry.ratios.join(', ')):'')+
        grid(amount('extraGuides','Guías totales para excepción',entry.extraGuides,60)+(entry.id==='RAF'?amount('extraSafety','Seguridad total para excepción',entry.extraSafety,60):''))));
    transform=data=>({min:Number(data.get('min')),max:Number(data.get('max')),duration:Number(data.get('duration')),boats:numericList(data.get('boats')),
      schedules:Object.fromEntries(Object.keys(entry.schedules).map(key=>[key,splitList(data.get('schedule_'+key))])),
      bands:(data.get('bands')||'').split('\n').map(s=>s.trim()).filter(Boolean).map(numericList),
      ratios:numericList(data.get('ratios')||''),extraGuides:Number(data.get('extraGuides')),extraSafety:Number(data.get('extraSafety'))});
  }
  if(section==='users') {
    html=(id?dataRows({Nombre:entry.name,Correo:entry.email}):grid(field('name','Nombre')+field('email','Correo electrónico','','email')))+
      select('role','Perfil',Object.entries(roles),entry.role||'office')+
      (id?active+check('historical','Trip Leader: acceso al historial',Boolean(entry.historical))+check('canEdit','Trip Leader: puede editar reservas',Boolean(entry.can_edit)):'');
    transform=data=>({...vals(data),active:data.has('active'),historical:data.has('historical'),canEdit:data.has('canEdit')});
  }
  if(section==='transport-tariffs') {
    const tariff=ctx.state.meta.transportTariffs?.find(t=>t.id===id)??{};
    html=grid(field('name','Nombre',tariff.name)+amount('price','Precio del servicio',tariff.price??0)+amount('cost','Costo de referencia',tariff.cost??0))+check('active','Activa',tariff.active!==0);
    transform=data=>({...vals(data),active:data.has('active'),price:Number(data.get('price')),cost:Number(data.get('cost'))});
  }
  if(!html) return;
  ctx.modal(isGuide?(id?'Editar guía':'Agregar guía'):(id?'Editar ':'Crear ')+labels[section],html,data=>{
    if(section==='users') return ctx.request('/accounts/'+(id||'invite'),id?'PATCH':'POST',transform(data));
    return ctx.request('/settings/'+resource+(id?'/'+id:''),'POST',transform(data));
  });
}
function financeModal(ctx,section,id) {
  const data=ctx.state.data;
  if(section==='settlement') {
    const item=data.settlements.find(x=>x.trip_id+'/'+x.staff_id===id);
    if(!item) return;
    const states={pending:[['pending','Pendiente'],['approved','Autorizado']],approved:[['approved','Autorizado'],['paid','Pagado']],paid:[['paid','Pagado']]};
    ctx.modal('Revisar bajada · '+item.name,dataRows({Salida:item.code,Función:duties[item.role],Fecha:formatDate(item.day)})+
      amount('amount','Tarifa CLP',item.amount??'',100000000,item.state!=='pending'?'readonly':'required')+select('state','Estado',states[item.state],item.state),
      f=>ctx.request('/finance/settlements/'+item.trip_id,'POST',{state:f.get('state'),staffId:item.staff_id,amount:Number(f.get('amount'))}));
    return;
  }
  if(section==='remove-transport') {
    ctx.modal('Retirar traslado especial','<p>Se desvincularán las reservas y el costo dejará de incluirse en los totales.</p>',()=>ctx.request('/finance/transport/'+id,'POST',{remove:true}));
    return;
  }
  const tripChoices=data.tripChoices;
  if(section==='cost') {
    const key=uniq();
    ctx.modal('Registrar costo',select('tripId','Viaje',tripChoices.map(t=>[t.id,t.code]))+field('name','Concepto')+
      grid(amount('gross','Costo bruto CLP')+amount('vat','IVA incluido en el costo',0))+check('recoverable','Crédito fiscal recuperable'),f=>
      ctx.request('/finance/costs','POST',{...vals(f),id:key,gross:Number(f.get('gross')),vat:Number(f.get('vat')),recoverable:f.has('recoverable')}));
    return;
  }
  if(section==='transport') {
    const existing=id?data.services.find(s=>s.id===id):null;
    const eligible=tripChoices.filter(t=>t.picks.length&&t.vehicles.length);
    const ship=(form)=>{
      const trip=eligible.find(t=>t.id===form.elements.tripId.value);
      form.querySelector('[data-service-fields]').innerHTML=trip?select('vehicleId','Vehículo',trip.vehicles.map(v=>[v.vehicleId,v.name+' · '+v.capacity+' cupos']),existing?.vehicle_id)+
        fieldset('Reservas que comparten el traslado',trip.picks.map(p=>check('reservation',p.name+' · '+p.pax+' pasajeros',existing?.reservations.includes(p.reservationId),p.reservationId)).join('')):empty('Asigna un vehículo y una recogida al viaje.');
    };
    const tariffs=ctx.state.meta.transportTariffs?.filter(t=>t.active)??[];
    ctx.modal(id?'Editar traslado especial':'Registrar traslado especial',
      select('tripId','Viaje',eligible.map(t=>[t.id,t.code]),existing?.trip_id,(existing?'disabled':''))+
      select('tariff','Tarifa de referencia',[['','Ingreso y costo manual'],...tariffs.map(t=>[t.id,t.name])])+field('name','Nombre del servicio',existing?.name)+
      grid(amount('cost','Costo adicional CLP',existing?.cost??0)+amount('revenue','Ingreso CLP',existing?.revenue??0))+'<div class="stack" data-service-fields></div>',
      f=>ctx.request('/finance/transport'+(id?'/'+id:''),'POST',{...vals(f),tripId:existing?.trip_id||f.get('tripId'),cost:Number(f.get('cost')),revenue:Number(f.get('revenue')),reservations:f.getAll('reservation')}),
      form=>{
        ship(form);
        form.elements.tripId.addEventListener('change',()=>ship(form));
        form.elements.tariff.addEventListener('change',()=>{
          const tariff=tariffs.find(t=>t.id===form.elements.tariff.value);
          if(!tariff) return;
          form.elements.name.value=tariff.name;form.elements.cost.value=tariff.cost;form.elements.revenue.value=tariff.price;
        });
      });
  }
}

return {reservationModal,recordPayment,tripModal,settingsModal,financeModal};
})();
const pages=(()=>{
const {escape:e,action,heading,panel,table,stat,chart,download,field,select,clp,number,percent,formatDate,roles,staffTypes,duties,modes,activityNames,stateBadge,activityBadge}=ui;

const settlementStates={pending:'Pendiente',approved:'Autorizado',paid:'Pagado'};
const active=row=>row.active?'Activo':'Inactivo';
const edit=(id,key)=>action('Editar',id,'settings-'+key);
function settingsPage({state}) {
  const meta=state.meta;
  const tabs={activities:'Reglas operativas',guides:'Guías',tariffs:'Tarifas',vehicles:'Vehículos',locations:'Recogidas','transport-tariffs':'Tarifas de transporte',users:'Cuentas'};
  const key=state.settingsTab;
  const toolbar='<div class="filters" aria-label="Secciones de configuración">'+Object.entries(tabs).map(([id,label])=>action(label,id,'settings-tab',id===key?'primary':'')).join('')+'</div>';
  const addLabels={tariffs:'Nueva tarifa',vehicles:'Nuevo vehículo',locations:'Nuevo punto',users:'Crear cuenta','transport-tariffs':'Nueva tarifa'};
  let body;
  if(key==='activities') body=table(['Actividad','Pasajeros habituales','Cupos de embarcaciones','Horarios','Acciones'],meta.activities.map(row=>[
    activityBadge(row.id),e(row.min+'–'+row.max),e(row.boats.reduce((a,b)=>a+b,0)),e(Object.entries(row.schedules).map(([k,hours])=>modes[k]+' '+hours.join(', ')).join(' · ')),edit(row.id,key),
  ]));
  if(key==='guides') body=table(['Nombre','Tipo de guía','Estado','Acciones'],meta.staff.filter(row=>!row.duties.length||row.duties.includes('guia')).map(row=>[
    e(row.name),e(staffTypes[row.engagement]??staffTypes.team),e(active(row)),edit(row.id,'guide'),
  ]));
  if(key==='tariffs') body=table(['Actividad','Modalidad','Río','Pax','Tarifa adulto / total','Tarifa menor','IVA','Acciones'],meta.tariffs.map(row=>[
    activityBadge(row.activity),e(modes[row.modality]),e(row.river||'—'),e(row.pax||'—'),e(clp(row.adult)),e(row.activity==='PES'?'—':clp(row.minor)),e(row.vat+'%'),edit(row.id,key),
  ]));
  if(key==='vehicles') body=table(['Vehículo','Patente','Capacidad','Costo habitual','Estado','Acciones'],meta.vehicles.map(row=>[
    e(row.name),e(row.plate),e(row.capacity||'Por configurar'),e(clp(row.cost)),e(active(row)),edit(row.id,key),
  ]));
  if(key==='locations') body=table(['Lugar','Estado','Acciones'],meta.locations.map(row=>[e(row.name),e(active(row)),edit(row.id,key)]));
  if(key==='transport-tariffs') body=table(['Servicio','Precio','Costo de referencia','Estado','Acciones'],(meta.transportTariffs??[]).map(row=>[
    e(row.name),e(clp(row.price)),e(clp(row.cost)),e(active(row)),edit(row.id,key),
  ]));
  if(key==='users') body=table(['Nombre','Correo','Perfil','Estado','Acciones'],meta.users.map(row=>[
    e(row.name),e(row.email),e(roles[row.role]),e(row.active?'Activo':'Suspendido'),edit(row.id,key)+(row.id===state.user.id?'':(row.active?action('Restablecer clave',row.id,'settings-reset-password'):'')+action(row.active?'Suspender':'Reactivar',row.id,row.active?'settings-suspend':'settings-restore')+action('Eliminar',row.id,'settings-remove','danger')),
  ]));
  return heading('Configuración','Actividades, guías, vehículos y tarifas.',action('Registro de acciones','','settings-audit'))+toolbar+
    panel(tabs[key],body,'<div class="actions">'+(key==='vehicles'?download('vehiculos'):'')+
      (key==='guides'?action('Agregar guía','','settings-guide','primary'):'')+
      (addLabels[key]?action(addLabels[key],'','settings-'+key,'primary'):'')+'</div>');
}
function filters(state) {
  const q=state.filters[state.page]??{};
  return '<form class="filters" id="finance-filters">'+field('from','Desde',q.from,'date','')+field('to','Hasta',q.to,'date','')+
    select('activity','Actividad',[['','Todas'],...Object.entries(activityNames)],q.activity)+
    field('week','Semana de liquidación',q.week||state.date,'date','')+'<button class="btn" type="submit">Filtrar</button>'+action('Limpiar','','clear-filters')+'</form>';
}
function settlements(data,query) {
  return '<div class="stack"><div class="split">'+
    panel('Bajadas por trabajador',chart(data.byStaff.map(s=>[s.name,s.rides])))+
    panel('Totales semanales',table(['Trabajador','Total','Pagado','Pendiente'],data.byStaff.map(s=>[e(s.name),e(clp(s.total)),e(clp(s.paid)),e(clp(s.pending))])))+
    '</div>'+panel('Liquidaciones · '+formatDate(data.week.start)+' al '+formatDate(data.week.end),table(['Fecha','Viaje','Trabajador','Función','Tarifa','Estado','Acciones'],data.settlements.map(s=>[
      e(formatDate(s.day))+'<small>'+e(s.time)+'</small>',activityBadge(s.activity)+'<small>'+e(s.code)+'</small>',e(s.name),e(duties[s.role]),e(clp(s.amount)),
      e(settlementStates[s.state]),s.state==='paid'?'':action('Revisar',s.trip_id+'/'+s.staff_id,'finance-settlement'),
    ])),download('liquidaciones',query))+'</div>';
}
function transport(data) {
  const tripId=new Map(data.tripChoices.map(t=>[t.id,t]));
  const t=data.transport;
  return '<div class="cards">'+stat('Recogidas realizadas',number(t.pickups),'map')+stat('Pasajeros transportados',number(t.pax),'users')+
    stat('Ingresos del servicio',clp(t.gross),'money')+stat('Costos del servicio',clp(t.opex),'van')+stat('Resultado del servicio',clp(t.profit),'graph')+'</div>'+
    panel('Traslados especiales compartidos',table(['Viaje','Servicio','Reservas','Ingreso','Costo','Acciones'],data.services.map(s=>[
      e(tripId.get(s.trip_id)?.code),e(s.name),e(s.reservations.length),e(clp(s.revenue)),e(clp(s.cost)),
      '<div class="actions">'+action('Editar',s.id,'finance-transport')+action('Retirar',s.id,'finance-remove-transport','danger')+'</div>',
    ])),action('Registrar traslado','','finance-transport','primary'));
}
function finances(data,query) {
  const t=data.totals;
  const entries=[['Ventas brutas',clp(t.gross),'money'],['Ingresos netos',clp(t.net),'money'],['IVA débito',clp(t.vat),'book'],
    ['Crédito fiscal registrado',clp(t.credit),'book'],['Costos operativos',clp(t.opex),'van'],['Utilidad operativa',clp(t.profit),'graph'],
    ['Margen operativo',percent(t.margin),'graph'],['Pasajeros',number(t.pax),'users'],['Viajes realizados',number(t.done),'check'],
    ['Ticket promedio',clp(t.ticket),'money'],['Descuento promedio',percent(t.discount),'graph'],['Costo por pasajero',clp(t.costPerPax),'money'],
    ['Ocupación promedio',percent(t.occupancy),'users']];
  return '<div class="stack">'+(t.unpriced||t.missingRates?'<p class="alert">'+e(t.unpriced)+' reserva(s) sin tarifa de actividad y '+e(t.missingRates)+' bajada(s) sin tarifa. Los importes faltantes se omiten de los totales.</p>':'')+
    '<div class="cards">'+entries.map(([label,value,icon])=>stat(label,value,icon)).join('')+'</div>'+
    panel('Resultado operativo por salida',table(['Viaje','Fecha','Pasajeros','Ocupación','Venta bruta','Neto','IVA','Costos','Utilidad'],data.perTrip.map(s=>[
      activityBadge(s.activity)+'<small>'+e(s.code)+'</small>',e(formatDate(s.day))+'<small>'+e(s.time)+'</small>',e(s.pax),e(percent(s.occupancy)),
      e(clp(s.gross)),e(clp(s.net)),e(clp(s.vat)),e(clp(s.opex)),e(clp(s.profit)),
    ])),download('finanzas',query))+
    panel('Viajes realizados por vehículos',vehicleRows(data),action('Ver vehículos','vehiculos','finance-tab'))+
    panel('Costos registrados',table(['Viaje','Concepto','Costo bruto','IVA','Crédito recuperable'],data.costs.map(s=>[
      e(data.tripChoices.find(t=>t.id===s.trip_id)?.code),e(s.name),e(clp(s.gross)),e(clp(s.vat)),e(s.recoverable?'Sí':'—'),
    ])),action('Registrar costo','','finance-cost','primary'))+'</div>';
}
function vehicleRows(data) {
  return table(['Fecha','Viaje','Vehículo','Identificador','Costo del viaje'],data.vehicleRides.map(row=>[
    e(formatDate(row.day))+'<small>'+e(row.time)+'</small>',activityBadge(row.activity)+'<small>'+e(row.code)+'</small>',
    e(row.name),e(row.plate||'—'),e(row.cost?clp(row.cost):'Configurar costo en Configuración → Vehículos'),
  ]));
}
function fleetFinances(data) {
  return '<div class="cards">'+stat('Viajes realizados por vehículos',number(data.vehicleRides.length),'van')+
    stat('Vehículos utilizados',number(new Set(data.vehicleRides.map(row=>row.vehicleId)).size),'van')+
    stat('Costo de viajes realizados',clp(data.vehicleRides.reduce((total,row)=>total+row.cost,0)),'money')+'</div>'+
    panel('Viajes realizados por vehículos',vehicleRows(data));
}
function channels(data,query) {
  return '<div class="stack">'+panel('Reservas por origen',chart(data.origins.map(s=>[s.label,s.reservations])))+
    panel('Desempeño por canal',table(['Canal','Reservas','Pasajeros','Ventas','Ticket','Descuento','Participación'],data.origins.map(s=>[
      e(s.label),e(s.reservations),e(s.pax),e(clp(s.gross)),e(clp(s.ticket)),e(percent(s.discount)),e(percent(s.share)),
    ])),download('kpi',query))+'</div>';
}
function operation(data) {
  const t=data.totals;
  return '<div class="cards">'+stat('Viajes',number(t.trips),'trip')+stat('Realizados',number(t.done),'check')+
    stat('Cancelados',number(t.cancelled),'calendar')+stat('Pasajeros por salida',number(t.trips-t.cancelled?t.pax/(t.trips-t.cancelled):0),'users')+'</div>'+
    '<div class="stack">'+panel('Rentabilidad por horario',chart(data.hours.map(s=>[s.label,s.profit]),clp))+
    panel('Operación por horario',table(['Horario','Viajes','Pasajeros','Ocupación','Costo por pasajero','Utilidad'],data.hours.map(s=>[
      e(s.label),e(s.trips),e(s.pax),e(percent(s.occupancy)),e(clp(s.costPerPax)),e(clp(s.profit)),
    ])))+panel('Ocupación por salida',table(['Viaje','Fecha','Estado','Pasajeros','Ocupación'],data.perTrip.map(t=>[
      e(t.code),e(formatDate(t.day)),stateBadge(t.status),e(t.pax),e(percent(t.occupancy)),
    ])))+'</div>';
}
function financePage({state},query) {
  const report=state.page==='reportes', key=report?state.reportTab:state.financeTab;
  const tabs=report?{canales:'Canales',operacion:'Operaciones',liquidaciones:'Liquidaciones',transporte:'Transporte'}:
    {panel:'Panel financiero',vehiculos:'Vehículos',liquidaciones:'Liquidaciones',transporte:'Transporte'};
  const bars='<div class="filters">'+Object.entries(tabs).map(([id,title])=>action(title,id,report?'report-tab':'finance-tab',id===key?'primary':'')).join('')+'</div>';
  const data=state.data;
  const contents={panel:finances,vehiculos:fleetFinances,liquidaciones:settlements,transporte:transport,canales:channels,operacion:operation};
  return heading(report?'Reportes':'Finanzas',report?'Indicadores comerciales y operativos.':'Ventas, IVA, costos y liquidaciones semanales.')+
    bars+filters(state)+contents[key](data,query);
}

return {settingsPage,financePage};
})();
const {reservationModal,tripModal,recordPayment,settingsModal,financeModal}=forms;
const {settingsPage,financePage}=pages;

const {escape:e,icon,formatDate,clp,number,roles,states,activityNames,stateBadge,activityBadge,action,empty,panel,heading,table,content,stat,field,select,choices,download}=ui;
const app=document.querySelector('#app'), dialog=document.querySelector('#dialog'), notice=document.querySelector('#notice');
const nav=[
  ['','Inicio','home','admin leader office'],['calendario','Calendario','calendar','admin leader office'],['reservas','Reservas','book','admin leader office'],
  ['viajes','Viajes','trip','admin leader'],['logistica','Logística','logistics','admin leader'],
  ['finanzas','Finanzas','money','admin'],['reportes','Reportes','graph','admin'],['configuracion','Configuración','settings','admin'],
];
const state={user:null,demo:false,date:'',page:'',meta:null,data:null,calendar:'month',cursor:'',financeTab:'panel',reportTab:'canales',settingsTab:'activities',filters:{},menu:false,error:''};
let renderSequence=0, noticeTimer;
async function request(path,method='GET',body) {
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
function modal(title,body,onSubmit,after) {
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
function context() {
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

})();
