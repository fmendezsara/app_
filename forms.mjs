import {escape as e,field,select,choices,grid,fieldset,textArea,check,action,table,empty,stateBadge,activityBadge,clp,formatDate,roles,staffTypes,duties,states,modes,activityNames,panel,content} from './ui.mjs';

const origins=['TikTok','Instagram','Facebook','Ads','Tour operador','Base','Promoción en terreno','Otro'];
const methods=['Transferencia','Efectivo','Tarjeta','Otro'];
const vals=data=>Object.fromEntries(data);
const amount=(name,label,value='',max=100000000,attrs='required')=>field(name,label,value,'number',attrs+' min="0" max="'+max+'" step="1"');
const dataRows=obj=>'<dl>'+Object.entries(obj).map(([label,value])=>'<dt>'+e(label)+'</dt><dd>'+e(value??'—')+'</dd>').join('')+'</dl>';
const uniq=()=>crypto.randomUUID();

export function reservationModal(ctx,r,readOnly=false) {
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
export function recordPayment(ctx,r) {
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
export function tripModal(ctx,t,key) {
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
export function settingsModal(ctx,section,id) {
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
export function financeModal(ctx,section,id) {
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
