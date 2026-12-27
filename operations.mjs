import {randomUUID as id,createHash} from 'node:crypto';
import {activities,origins,methods,duties,states,transitions,record,string,integer,choice,list,contactPhone,email,day,time,today,fail,money,staffing,requirements,overlaps,shift,matchResourceName} from './domain.mjs';

export const json = (row) => JSON.parse(row.data);
export const audit = (tx, user, action, target) => tx.run('INSERT INTO audit_logs VALUES (?,?,?,?,?)',id(),new Date().toISOString(),user?.id??null,action,target);
const parseTrip = row => ({...row, reviewed: row.reviewed ? JSON.parse(row.reviewed) : null});
const active = (row) => row && row.active === 1;
const tripLocked = trip => ['running','done','cancelled'].includes(trip.status);
const month = () => today().slice(0,7);
const admin = user => user.role === 'admin';
export function allow(user, ...roles) {
  if (!roles.includes(user?.role)) fail('Tu perfil no tiene acceso a esta acción.',403);
}
function checkTrip(user, trip) {
  if (user.role==='leader' && !user.historical && trip.day.slice(0,7)<month()) fail('Viaje fuera del período autorizado.',403);
}
function checkReservation(user, trip, edit) {
  if (user.role!=='leader') return;
  if ((!user.historical && trip.day<today()) || (edit && !user.can_edit)) fail('Reserva fuera del alcance autorizado.',403);
}
async function getTrip(tx, tripId) {
  const row = await tx.one('SELECT * FROM trips WHERE id=?',tripId);
  if (!row) fail('Viaje no encontrado.',404);
  return parseTrip(row);
}
async function config(tx, key) {
  const row=await tx.one('SELECT * FROM activities WHERE id=?',key);
  if (!row) fail('Actividad inválida.');
  return json(row);
}
const reservationSql = 'SELECT r.*, c.name, n.first_name AS firstName,n.surname,m.state AS mailState,m.payload AS confirmation, c.email, c.phone, t.status AS tripStatus, t.day, t.time, t.activity, t.river, t.modality FROM reservations r JOIN clients c ON c.id=r.client_id LEFT JOIN passenger_names n ON n.client_id=c.id LEFT JOIN booking_mail m ON m.reservation_id=r.id JOIN trips t ON t.id=r.trip_id';
function passenger(row) {
  const contact=json(row).contact;
  const {confirmation,...base}=row;
  if(!contact) {
    const saved=confirmation?JSON.parse(confirmation):null;
    if(saved?.name&&saved.name!==base.name) {
      return {...base,name:saved.name,firstName:null,surname:null,verifyContact:true};
    }
    return {...base,verifyContact:!saved?.name};
  }
  return {...base,...contact,phone:contact.display,phoneE164:contact.phone};
}
async function reservationView(tx, row, user) {
  const {gross,net,vat,vat_rate,discount,data,...safe}=passenger(row);
  const {pricing,contact,passengerChanges,...visible}=JSON.parse(data);
  Object.assign(safe,visible);
  if(/^s[0-9]{13}$/.test(safe.mailState)) safe.mailState=Date.now()-Number(safe.mailState.slice(1))>300000?'unknown':'sending';
  if (user.role==='leader') {
    delete safe.deposit;
    delete safe.method;
    return safe;
  }
  const payments=await tx.rows('SELECT id, amount, day, method FROM reservation_payments WHERE reservation_id=? ORDER BY day,id',row.id);
  const paid=payments.reduce((sum,p)=>sum+p.amount,0);
  return {...safe,discount,gross,paid,balance:gross===null?null:gross-paid,payments,...(admin(user)?{net,vat,vat_rate}:{})};
}
export async function reservations(tx,user,filters={}) {
  const rows=await tx.rows(reservationSql+' WHERE t.day >= ? AND t.day <= ? ORDER BY t.day,t.time,r.code',filters.from||'0001-01-01',filters.to||'9999-12-31');
  return Promise.all(rows.filter(row => (user.role!=='leader'||user.historical||row.day>=today()) &&
    (!filters.activity||row.activity===filters.activity) && (!filters.time||row.time===filters.time) &&
    (!filters.status||filters.status===(row.cancelled?'cancelled':'active'))).map(row=>reservationView(tx,row,user)));
}
async function tripFor(tx, input, options) {
  const key=[input.activity,input.modality,input.river,input.day,input.time];
  const existing=await tx.one('SELECT * FROM trips WHERE activity=? AND modality=? AND river=? AND day=? AND time=?',...key);
  if (existing) return parseTrip(existing);
  const identifier=id();
  const prefix='FA-'+input.activity+'-'+input.day.replaceAll('-','')+'-';
  const used=await tx.rows('SELECT code FROM trips WHERE code LIKE ?',prefix+'%');
  const codes=new Set(used.map(row=>row.code));
  let index=1;
  while(codes.has(prefix+String(index).padStart(3,'0'))) index++;
  const code=prefix+String(index).padStart(3,'0');
  const duration=input.activity==='PES'&&input.modality==='full'?540:options.duration;
  await tx.run('INSERT INTO trips VALUES (?,?,?,?,?,?,?,?,?,?,?)',identifier,code,...key,'pending',duration,'',null);
  return getTrip(tx,identifier);
}
async function resetTrip(tx, trip) {
  if (tripLocked(trip)) return;
  if(await tx.one('SELECT staff_id FROM trip_assignments WHERE trip_id=?',trip.id)) {
    const view=await tripView(tx,trip,{role:'admin'});
    let status='created';
    try {
      await plan(tx,trip,{assignments:view.assignments,vehicles:view.vehicles.map(v=>v.vehicleId)});
    } catch(error) {
      if(error.status!==422) throw error;
      status='review';
    }
    await tx.run('UPDATE trips SET status=? WHERE id=?',status,trip.id);
    return;
  }
  const {total}=await tx.one('SELECT COALESCE(SUM(pax),0) AS total FROM reservations WHERE trip_id=? AND cancelled=0',trip.id);
  const options=await config(tx,trip.activity);
  await tx.run('UPDATE trips SET status=?,reviewed=NULL WHERE id=?',Number(total)>options.max?'review':'pending',trip.id);
}
export async function saveReservation(tx,user,input,identifier) {
  input=record(input);
  const requestId=identifier||input.requestId===undefined?null:string(input.requestId,'Identificador de solicitud',36);
  const fingerprint=requestId?createHash('sha256').update(JSON.stringify(input)).digest('hex'):null;
  if(requestId) {
    if(!/^[a-f0-9-]{36}$/i.test(requestId)) fail('Identificador de solicitud inválido.');
    const existing=await tx.one('SELECT * FROM reservation_requests WHERE user_id=? AND request_id=?',user.id,requestId);
    if(existing) {
      if(existing.fingerprint!==fingerprint) fail('La solicitud ya se usó para otra reserva.',409);
      const row=await tx.one(reservationSql+' WHERE r.id=?',existing.reservation_id);
      checkReservation(user,row,false);
      return reservationView(tx,row,user);
    }
  }
  const stored=identifier?await tx.one(reservationSql+' WHERE r.id=?',identifier):null;
  const old=stored&&passenger(stored);
  if (identifier && (!old || old.cancelled)) fail('Reserva activa no encontrada.',404);
  const source=old?await getTrip(tx,old.trip_id):null;
  const omitEmail=input.withoutEmail==='1'||input.withoutEmail===true||!(input.email??'').trim();
  if (source) {
    if(omitEmail&&old.email&&['sending','unknown'].includes(old.mailState)) fail('Hay un envío sin confirmar. Revisa su estado antes de quitar el correo.');
    checkReservation(user,source,true);
    if (tripLocked(source)||await tx.one("SELECT trip_id FROM settlement_items WHERE trip_id=? AND state IN ('approved','paid')",source.id)) fail('Salida cerrada. Solicita una corrección administrativa auditada.');
    if(input.day!==old.day && input.day<today()) fail('La nueva fecha ya pasó.');
    const linked=await tx.one('SELECT service_id FROM service_reservations WHERE reservation_id=?',old.id);
    if (linked && (old.day!==input.day||old.time!==input.time||old.activity!==input.activity||old.modality!==input.modality||
      old.river!==(input.activity==='PES'?input.river:'')||input.transport?.type!=='pickup')) fail('Retira primero la reserva del traslado compartido.');
  }
  const activity=choice(input.activity,Object.keys(activities),'Actividad');
  const options=await config(tx,activity);
  const modality=choice(input.modality??(activity==='PES'?undefined:'normal'),Object.keys(options.schedules),'Modalidad');
  const river=activity==='PES'?choice(input.river,['Fuy','Enco'],'Río'):'';
  const when={activity,modality,river,day:day(input.day),time:time(input.time)};
  checkReservation(user,when,false);
  const pax=integer(input.pax,'Pasajeros',1,activity==='PES'?2:200);
  const minors=integer(input.minors??0,'Menores',0,pax);
  if (activity==='PES' && minors) fail('La tarifa de pesca se define por participantes.');
  const selected=choice(input.origin,origins,'Origen');
  const origin=selected==='Otro'?string(input.customOrigin,'Origen personalizado',100):selected;
  const previous=old?JSON.parse(old.data):{};
  const deposit=user.role==='leader'?(previous.deposit??'50'):choice(input.deposit,['50','100'],'Estado de abono');
  const method=user.role==='leader'?(previous.method??'Transferencia'):choice(input.method,methods,'Medio de pago');
  const transport=record(input.transport??{type:'agency'});
  const type=choice(transport.type,['agency','pickup'],'Transporte');
  let pickup=null;
  if (type==='pickup') {
    const location=string(transport.place,'Punto de recogida');
    const place=transport.locationId ? await tx.one('SELECT * FROM pickup_locations WHERE id=?',string(transport.locationId,'Punto')):null;
    if (transport.locationId && !active(place) && previous.pickup?.locationId!==transport.locationId) fail('El punto de recogida está inactivo.');
    pickup={place:place?.name??location,locationId:place?.id??'',address:string(transport.address,'Dirección o referencia',200),
      time:time(transport.time),pax:integer(transport.pax,'Pasajeros de recogida',1,pax),notes:string(transport.notes,'Observaciones de recogida',500,true)};
    if(source && JSON.stringify(previous.pickup)!==JSON.stringify(pickup) &&
      await tx.one('SELECT service_id FROM service_reservations WHERE reservation_id=?',old.id)) fail('Retira primero la reserva del traslado compartido.');
  }
  const data=JSON.stringify({originType:selected,deposit,method,transport:type,pickup,notes:string(input.notes,'Observaciones',1000,true)});
  const discount=user.role==='leader'?(old?.discount??0):integer(input.discount??0,'Descuento',0,100);
  const tariff=await tx.one('SELECT * FROM activity_tariffs WHERE activity=? AND modality=? AND river=? AND pax=?',
    activity,modality,river,activity==='PES'?pax:0);
  const snapshot=previous.pricing;
  const tariffKey=[activity,modality,river,activity==='PES'?pax:0].join('|');
  const pricing=snapshot?.key===tariffKey?snapshot:tariff?{key:tariffKey,adult:tariff.adult,minor:tariff.minor,vat:tariff.vat}:null;
  
  const amounts=pricing?money(activity==='PES'?pricing.adult:pricing.adult*(pax-minors)+pricing.minor*minors,discount,pricing.vat):
    {gross:null,net:null,vat:null,vat_rate:null};
  if (old) {
    const {paid}=await tx.one('SELECT COALESCE(SUM(amount),0) AS paid FROM reservation_payments WHERE reservation_id=?',old.id);
    if (Number(paid) > (amounts.gross??0)) fail('El total queda por debajo de los abonos registrados.');
  }
  const firstName=input.firstName===undefined?null:string(input.firstName,'Nombre');
  const surname=firstName?string(input.surname,'Apellido',120,Boolean(old&&!old.surname)):null;
  const name=string(firstName?[firstName,surname].filter(Boolean).join(' '):input.name,'Nombre y apellido');
  if (name.split(/\s+/).length<2) fail('Ingresa nombre y apellido.');
  const mail=omitEmail?'':email(input.email);
  const unchanged=old&&input.phone===old.phone&&(!input.phoneCountry||input.phoneCountry===old.phoneCountry||(!old.phoneCountry&&input.phoneCountry==='CL'));
  const mobile=unchanged && !old.phoneCountry && !/^\+?56[ ]?9/.test(old.phone)
    ? {phone:old.phone,display:old.phone}
    : contactPhone(input.phone,input.phoneCountry);
  const contact={name,firstName,surname,email:mail,...mobile};
  const savedData=JSON.stringify({...JSON.parse(data),pricing,contact,passengerChanges:previous.passengerChanges});
  const client=mail ? await tx.one('SELECT id FROM clients WHERE email=?',mail)
    : old&&!old.email ? {id:old.client_id} : null;
  const clientId=client?.id??id();
  if(!client) await tx.run('INSERT INTO clients VALUES (?,?,?,?)',clientId,name,mail||'sin-correo:'+clientId,mobile.phone);
  const trip=await tripFor(tx,when,options);
  if (tripLocked(trip)) fail('No se puede incorporar una reserva a una salida cerrada.');
  const {total}=await tx.one('SELECT COALESCE(SUM(pax),0) AS total FROM reservations WHERE trip_id=? AND cancelled=0 AND id<>?',trip.id,old?.id??'');
  if (activity==='PES'&&Number(total)+pax>2) fail('La salida de pesca supera dos participantes.');
  if(old&&source.id!==trip.id&&Number(total)+pax>options.boats.reduce((sum,n)=>sum+n,0)) fail('La salida no tiene cupos suficientes.');
  const key=old?.id??id();
  const values=[clientId,trip.id,pax,minors,origin,savedData,amounts.gross,amounts.net,amounts.vat,amounts.vat_rate,discount];
  if (old) await tx.run('UPDATE reservations SET client_id=?,trip_id=?,pax=?,minors=?,origin=?,data=?,gross=?,net=?,vat=?,vat_rate=?,discount=? WHERE id=?',...values,key);
  else await tx.run('INSERT INTO reservations (client_id,trip_id,pax,minors,origin,data,gross,net,vat,vat_rate,discount,id,code,cancelled) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,0)',...values,key,'R-'+key.slice(0,12).toUpperCase());
  if(old&&!mail) await tx.run("DELETE FROM booking_mail WHERE reservation_id=? AND state IN ('pending','failed')",key);
  if(mail&&(!old||(!old.email&&!old.mailState))) await tx.run('INSERT INTO booking_mail VALUES (?,?,?)',key,'pending',JSON.stringify({to:mail,name,activity:activities[activity].name,day:when.day,time:when.time,code:'R-'+key.slice(0,12).toUpperCase()}));
  if(requestId) await tx.run('INSERT INTO reservation_requests VALUES (?,?,?,?)',user.id,requestId,fingerprint,key);
  if (!old || source.id!==trip.id || old.pax!==pax || JSON.stringify(previous.pickup)!==JSON.stringify(pickup)) {
    await resetTrip(tx,trip);
    if(source&&source.id!==trip.id) await resetTrip(tx,source);
  }
  if(old) {
    if(source.id!==trip.id) await audit(tx,user,'Reprogramar reserva',key+'|'+old.day+' '+old.time+'|'+when.day+' '+when.time);
    if(mail) await tx.run("UPDATE booking_mail SET payload=? WHERE reservation_id=? AND state IN ('failed','pending')",JSON.stringify({to:mail,name,activity:activities[activity].name,day:when.day,time:when.time,code:old.code}),key);
  }
  await audit(tx,user,old?'Editar reserva':'Crear reserva',key);
  return reservationView(tx,await tx.one(reservationSql+' WHERE r.id=?',key),user);
}
async function correctPassengers(tx,user,row,trip,input,preview) {
  allow(user,'admin');
  if(trip.status!=='done') fail('La corrección administrativa es para viajes finalizados.');
  if(row.pax!==input.previousPax||row.minors!==input.previousMinors) fail('La reserva cambió. Actualiza la página.',409);
  const fishing=trip.activity==='PES';
  const pax=integer(input.pax,'Pasajeros',1,fishing?2:200);
  const minors=integer(input.minors,'Menores',0,fishing?0:pax);
  const data=json(row);
  if(data.pickup?.pax>pax) fail('El total es menor que los pasajeros registrados en la recogida.');
  if(pax>row.pax) {
    const others=await tx.one('SELECT COALESCE(SUM(pax),0) AS total FROM reservations WHERE trip_id=? AND id<>? AND cancelled=0',trip.id,row.id);
    const rules=await config(tx,trip.activity);
    const capacity=fishing?2:rules.boats.reduce((sum,n)=>sum+n,0);
    if(Number(others.total)+pax>capacity) fail('El viaje supera su capacidad.');
  }
  let rate=data.pricing;
  if(fishing&&pax!==row.pax) {
    const tariff=await tx.one('SELECT adult,minor,vat FROM activity_tariffs WHERE activity=? AND modality=? AND river=? AND pax=?',trip.activity,trip.modality,trip.river,pax);
    if(!tariff) fail('Falta configurar la tarifa de pesca para esa cantidad.');
    rate={...tariff,key:[trip.activity,trip.modality,trip.river,pax].join('|')};
  }
  if(!rate&&row.gross!==null) fail('Falta la tarifa original para recalcular esta reserva.');
  const amounts=rate?money(fishing?rate.adult:rate.adult*(pax-minors)+rate.minor*minors,row.discount,rate.vat):{gross:null,net:null,vat:null,vat_rate:null};
  const payments=await tx.one('SELECT COALESCE(SUM(amount),0) AS paid FROM reservation_payments WHERE reservation_id=?',row.id);
  const paid=Number(payments.paid);
  if(paid>(amounts.gross??0)) fail('El nuevo total queda por debajo de lo abonado. Revisa los pagos.');
  const balance=amounts.gross===null?null:amounts.gross-paid;
  if(preview) return {gross:amounts.gross,balance};
  if(input.gross!==amounts.gross||input.balance!==balance) fail('El importe cambió. Revisa el total antes de guardar.',409);
  if(pax===row.pax&&minors===row.minors) fail('Modifica la cantidad de pasajeros o menores.');
  const reason=string(input.reason,'Motivo de la corrección',300);
  data.passengerChanges??=[];
  data.passengerChanges.push({at:new Date().toISOString(),actor:user.id,reason,
    before:{pax:row.pax,minors:row.minors,gross:row.gross,pricing:data.pricing},after:{pax,minors,gross:amounts.gross}});
  data.pricing=rate;
  await tx.run('UPDATE reservations SET pax=?,minors=?,gross=?,net=?,vat=?,vat_rate=?,data=? WHERE id=?',
    pax,minors,amounts.gross,amounts.net,amounts.vat,amounts.vat_rate,JSON.stringify(data),row.id);
  await audit(tx,user,'Corregir pasajeros',row.code+' · total '+row.pax+' → '+pax+' · menores '+row.minors+' → '+minors);
  return {ok:true,message:'Pasajeros y saldo actualizados.'};
}

export async function changeReservation(tx,user,identifier,action,input) {
  const row=await tx.one(reservationSql+' WHERE r.id=?',identifier);
  if (!row || row.cancelled) fail('Reserva activa no encontrada.',404);
  const trip=await getTrip(tx,row.trip_id);
  checkReservation(user,trip,true);
  if(action==='passengers'||action==='preview-passengers') return correctPassengers(tx,user,row,trip,input,action==='preview-passengers');
  if (action==='cancel') {
    if(tripLocked(trip)) fail('El viaje ya está cerrado.');
    if(await tx.one('SELECT service_id FROM service_reservations WHERE reservation_id=?',identifier)) fail('Retira primero la reserva del traslado compartido.');
    await tx.run('UPDATE reservations SET cancelled=1 WHERE id=?',identifier);
    await resetTrip(tx,trip);
    await audit(tx,user,'Cancelar reserva',identifier);
  } else {
    allow(user,'admin','office');
    input=record(input);
    const amount=integer(input.amount,'Monto del abono',1);
    const paymentDay=day(input.day), method=choice(input.method,methods,'Medio de pago');
    if(paymentDay>today()) fail('La fecha del abono no puede ser futura.');
    const key=string(input.id,'Identificador de abono',36);
    if (!/^[a-f0-9-]{36}$/i.test(key)) fail('Identificador de abono inválido.');
    const existing=await tx.one('SELECT * FROM reservation_payments WHERE id=?',key);
    if(existing) {
      if(existing.reservation_id===identifier&&existing.amount===amount&&existing.day===paymentDay&&existing.method===method) return {ok:true};
      fail('El identificador ya se usó para otro abono.',409);
    }
    const {paid}=await tx.one('SELECT COALESCE(SUM(amount),0) AS paid FROM reservation_payments WHERE reservation_id=?',identifier);
    if(row.gross===null || Number(paid)+amount>row.gross) fail('El abono excede el saldo o falta configurar una tarifa.');
    await tx.run('INSERT INTO reservation_payments VALUES (?,?,?,?,?)',key,identifier,amount,paymentDay,method);
    await audit(tx,user,'Registrar abono',identifier);
  }
  return {ok:true};
}

async function tripView(tx,trip,user,detail=false) {
  const rows=(await tx.rows(reservationSql+' WHERE r.trip_id=? AND r.cancelled=0 ORDER BY r.code',trip.id)).map(passenger);
  const options=await config(tx,trip.activity);
  const pax=rows.reduce((sum,row)=>sum+row.pax,0);
  const assignments=await tx.rows('SELECT staff_id AS staffId,role,name FROM trip_assignments WHERE trip_id=? ORDER BY role,name',trip.id);
  const vehicles=await tx.rows('SELECT vehicle_id AS vehicleId,name,plate,capacity FROM trip_vehicles WHERE trip_id=? ORDER BY name',trip.id);
  const limited=user.role==='leader'&&!user.historical&&trip.day<today();
  const picks=rows.flatMap(row=>{
    const saved=JSON.parse(row.data);
    if(!saved.pickup) return [];
    if(limited) return [{time:saved.pickup.time,pax:saved.pickup.pax,place:saved.pickup.place,address:saved.pickup.address}];
    return [{...saved.pickup,reservationId:row.id,name:row.name,phone:row.phone}];
  });
  const {reviewed,...basic}=trip;
  return {...basic,pax,reservationCount:rows.length,assignments,vehicles,picks,approved:Boolean(reviewed),
    requirements:requirements(trip.activity,options,pax,reviewed),usualMax:options.max,
    ...(detail?{reservations:rows.filter(row=>user.role!=='leader'||user.historical||row.day>=today())
       .map(row=>({id:row.id,code:row.code,name:row.name,phone:row.phone,pax:row.pax,transport:JSON.parse(row.data).transport}))}:{})};
}
export async function trips(tx,user,filters={}) {
  const from=filters.from||'0001-01-01';
  const to=filters.to||'9999-12-31';
  const rows=await tx.rows('SELECT * FROM trips WHERE day>=? AND day<=? ORDER BY day,time,code',from,to);
  const results=await Promise.all(rows.filter(t=>(user.role!=='leader'||user.historical||t.day.slice(0,7)>=month()) &&
    (!filters.activity||filters.activity===t.activity)&&(!filters.time||filters.time===t.time)&&(!filters.status||filters.status===t.status))
    .map(t=>tripView(tx,parseTrip(t),user)));
  return results.filter(t=>t.pax>0||['done','cancelled'].includes(t.status));
}
export async function readTrip(tx,user,identifier) {
  const trip=await getTrip(tx,identifier);
  checkTrip(user,trip);
  return tripView(tx,trip,user,true);
}
function drivingWindow(trip,picks) {
  const earliest=picks.reduce((first,item)=>item?.time<first?item.time:first,trip.time);
  const minutes=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
  return {...trip,time:earliest,duration:trip.duration+minutes(trip.time)-minutes(earliest)};
}
async function addLogisticsResources(tx,user,body) {
  const assignments=list(body.assignments,'Personal',60).slice();
  const vehicles=list(body.vehicles,'Vehículos',30).slice();
  if(body.freelanceName!==undefined) {
    const name=string(body.freelanceName,'Nombre del guía freelance');
    const staff=await tx.rows('SELECT * FROM staff');
    let guide=staff.find(row=>matchResourceName(row.name,name)&&json(row).engagement==='freelance'&&json(row).duties.includes('guia'));
    if(guide&&!active(guide)) fail('El guía freelance está inactivo. Actívalo en Configuración → Guías.');
    if(!guide) {
      guide={id:id()};
      const data={firstName:name,surname:'',engagement:'freelance',duties:['guia'],rates:{},unavailable:[]};
      await tx.run('INSERT INTO staff VALUES (?,?,1,?)',guide.id,name,JSON.stringify(data));
      await audit(tx,user,'Crear guía freelance',guide.id);
    }
    if(!assignments.some(a=>a?.staffId===guide.id&&a.role==='guia')) assignments.push({staffId:guide.id,role:'guia'});
  }
  if(body.otherVehicle!==undefined) {
    const details=record(body.otherVehicle);
    const name=string(details.name,'Nombre del otro vehículo');
    const plate=string(details.plate,'Patente',30,true).toUpperCase();
    const capacity=integer(details.capacity,'Cupos del otro vehículo',1,200);
    const catalog=plate?[await tx.one('SELECT * FROM vehicles WHERE plate=?',plate)].filter(Boolean):await tx.rows('SELECT * FROM vehicles');
    let vehicle=plate?catalog[0]:catalog.find(row=>matchResourceName(row.name,name)&&row.capacity===capacity&&json(row).generatedPlate===true);
    if(vehicle&&(!active(vehicle)||!matchResourceName(vehicle.name,name)||vehicle.capacity!==capacity)) {
      fail('El vehículo ya está registrado con otra información. Selecciónalo o revisa su ficha.');
    }
    if(!vehicle) {
      vehicle={id:id()};
      await tx.run('INSERT INTO vehicles VALUES (?,?,?,?,1,?)',vehicle.id,name,plate||'OTRO-'+vehicle.id.slice(0,12).toUpperCase(),
        capacity,JSON.stringify({cost:0,unavailable:[],generatedPlate:!plate}));
      await audit(tx,user,'Crear vehículo manual',vehicle.id);
    }
    if(!vehicles.includes(vehicle.id)) vehicles.push(vehicle.id);
  }
  return {...body,assignments,vehicles};
}
async function plan(tx,trip,body) {
  const assignments=list(body.assignments,'Personal',60).map(a=>{
    const assignment=record(a);
    return {staffId:string(assignment.staffId,'Trabajador'),role:choice(assignment.role,duties,'Función')};
  });
  const vehicles=list(body.vehicles,'Vehículos',30).map(v=>string(v,'Vehículo'));
  const view=await tripView(tx,trip,{role:'leader'});
  const options=await config(tx,trip.activity);
  const errors={staff:staffing(trip.activity,options,view.pax,assignments,trip.reviewed),fleet:[],pickups:[]};
  const pickupPax=view.picks.reduce((sum,p)=>sum+p.pax,0);
  if(new Set(vehicles).size!==vehicles.length) errors.fleet.push('Hay vehículos duplicados.');
  const candidates=await tx.rows("SELECT * FROM trips WHERE id<>? AND day>=? AND day<=? AND status<>'cancelled'",trip.id,shift(trip.day,-1),shift(trip.day,1));
  const staffConflicts=candidates.filter(t=>overlaps(t,trip));
  const ourDrivingWindow=drivingWindow(trip,view.picks), fleetConflicts=[];
  if(vehicles.length) for(const candidate of candidates) {
    const reservations=await tx.rows('SELECT data FROM reservations WHERE trip_id=? AND cancelled=0',candidate.id);
    if(overlaps(ourDrivingWindow,drivingWindow(candidate,reservations.map(r=>json(r).pickup)))) fleetConflicts.push(candidate);
  }
  const personnel=[];
  for(const item of assignments) {
    const worker=await tx.one('SELECT * FROM staff WHERE id=?',item.staffId);
    if(!active(worker)) {errors.staff.push('Hay personal inactivo o inexistente.');continue;}
    const data=json(worker);
    if(!data.duties.includes(item.role)) errors.staff.push(worker.name+' no tiene autorización para esa función.');
    if(data.unavailable.includes(trip.day)) errors.staff.push(worker.name+' no está disponible en esa fecha.');
    for(const other of staffConflicts) {
      if(await tx.one('SELECT staff_id FROM trip_assignments WHERE trip_id=? AND staff_id=?',other.id,worker.id)) errors.staff.push(worker.name+' tiene un conflicto con '+other.code+'.');
    }
    personnel.push({...item,name:worker.name,rate:data.rates[item.role]??null});
  }
  const fleet=[];
  for(const vehicleId of vehicles) {
    const vehicle=await tx.one('SELECT * FROM vehicles WHERE id=?',vehicleId);
    if(!active(vehicle)) {errors.fleet.push('Hay un vehículo inactivo o inexistente.');continue;}
    const data=json(vehicle);
    if(data.unavailable.includes(trip.day)) errors.fleet.push(vehicle.name+' no está disponible en esa fecha.');
    for(const other of fleetConflicts) {
      if(await tx.one('SELECT vehicle_id FROM trip_vehicles WHERE trip_id=? AND vehicle_id=?',other.id,vehicle.id)) errors.fleet.push(vehicle.name+' tiene un conflicto con '+other.code+'.');
    }
    fleet.push({...vehicle,cost:data.cost});
  }
  if(fleet.reduce((sum,v)=>sum+v.capacity,0)<pickupPax) errors.fleet.push('Capacidad vehicular insuficiente para '+pickupPax+' pasajeros de recogida.');
  if(view.picks.some(p=>p.time>=trip.time)) errors.pickups.push('Los horarios de recogida deben ser anteriores a la salida.');
  const services=await tx.rows('SELECT vehicle_id FROM transport_services WHERE trip_id=?',trip.id);
  if (services.some(service=>!vehicles.includes(service.vehicle_id))) errors.fleet.push('Un traslado compartido usa un vehículo que se intenta retirar.');
  const messages=[...new Set(Object.values(errors).flat())];
  if(messages.length) fail(messages.join(' '),422,errors);
  return {personnel,fleet};
}
export async function changeTrip(tx,user,identifier,action,body) {
  allow(user,'admin','leader');
  body=record(body);
  const trip=await getTrip(tx,identifier);
  checkTrip(user,trip);
  if (action==='approve') {
    allow(user,'admin');
    if (tripLocked(trip)) fail('La salida está cerrada.');
    const view=await tripView(tx,trip,user);
    const options=await config(tx,trip.activity);
    if(!view.requirements.exception || requirements(trip.activity,options,view.pax,true).needsReview) fail('Configura primero parámetros de excepción.');
    const reason=string(body.reason,'Motivo de revisión',500);
    await tx.run('UPDATE trips SET reviewed=? WHERE id=?',JSON.stringify({user:user.id,reason,at:new Date().toISOString()}),identifier);
  } else if(action==='logistics') {
    if (tripLocked(trip)) fail('La salida está cerrada.');
    const {personnel,fleet}=await plan(tx,trip,await addLogisticsResources(tx,user,body));
    const oldStaff=await tx.rows('SELECT * FROM trip_assignments WHERE trip_id=?',identifier);
    const oldFleet=await tx.rows('SELECT * FROM trip_vehicles WHERE trip_id=?',identifier);
    await tx.run('DELETE FROM trip_assignments WHERE trip_id=?',identifier);
    await tx.run('DELETE FROM trip_vehicles WHERE trip_id=?',identifier);
    for(const a of personnel) {
      const old=oldStaff.find(x=>x.staff_id===a.staffId&&x.role===a.role);
      await tx.run('INSERT INTO trip_assignments VALUES (?,?,?,?,?)',identifier,a.staffId,a.role,old?.name??a.name,old?.rate??a.rate);
    }
    for(const v of fleet) {
      const old=oldFleet.find(x=>x.vehicle_id===v.id);
      await tx.run('INSERT INTO trip_vehicles VALUES (?,?,?,?,?,?)',identifier,v.id,v.name,v.plate,v.capacity,old?.cost??v.cost);
    }
    const status=trip.status==='confirmed'?'confirmed':'created';
    await tx.run('UPDATE trips SET status=?, notes=? WHERE id=?',status,string(body.notes,'Observaciones',1000,true),identifier);
  } else if(action==='edit') {
    if(tripLocked(trip)) fail('La salida está cerrada.');
    const duration=integer(body.duration,'Duración',15,1080);
    const nextDay=day(body.day??trip.day);
    const nextTime=time(body.time??trip.time);
    const moved=nextDay!==trip.day||nextTime!==trip.time;
    if(moved) {
      if(nextDay<today()||trip.day<today()||await tx.one('SELECT trip_id FROM settlement_items WHERE trip_id=?',identifier))
        fail('Viaje cerrado o fecha pasada. Solicita una revisión administrativa.');
      const conflict=await tx.one('SELECT code FROM trips WHERE activity=? AND modality=? AND river=? AND day=? AND time=? AND id<>?',trip.activity,trip.modality,trip.river,nextDay,nextTime,identifier);
      if(conflict) fail('Ya existe la salida '+conflict.code+'. Para trasladar pasajeros a ella usa Reservas → Editar.');
      await audit(tx,user,'Reprogramar viaje',identifier+'|'+trip.day+' '+trip.time+'|'+nextDay+' '+nextTime);
      const queued=await tx.rows("SELECT m.* FROM booking_mail m JOIN reservations r ON r.id=m.reservation_id WHERE r.trip_id=? AND m.state IN ('pending','failed')",identifier);
      for(const item of queued) {
        const payload={...JSON.parse(item.payload),day:nextDay,time:nextTime};
        await tx.run('UPDATE booking_mail SET payload=? WHERE reservation_id=?',JSON.stringify(payload),item.reservation_id);
      }
    }
    await tx.run('UPDATE trips SET day=?,time=?,duration=?,notes=? WHERE id=?',nextDay,nextTime,duration,string(body.notes,'Observaciones',1000,true),identifier);
    if(moved||duration!==trip.duration) await resetTrip(tx,await getTrip(tx,identifier));
  } else {
    const status=choice(body.status,transitions[trip.status],'Cambio de estado');
    if(status==='done'&&trip.day>=today()) fail('El viaje se finaliza después de su fecha en Chile.');
    if(['confirmed','running'].includes(status)) {
      const view=await tripView(tx,trip,user);
      await plan(tx,trip,{assignments:view.assignments,vehicles:view.vehicles.map(v=>v.vehicleId)});
    }
    if(status==='cancelled') {
      await tx.run('UPDATE reservations SET cancelled=1 WHERE trip_id=? AND cancelled=0',identifier);
    }
    if(status==='done') {
      const items=await tx.rows('SELECT * FROM trip_assignments WHERE trip_id=?',identifier);
      for(const item of items) await tx.run('INSERT INTO settlement_items VALUES (?,?,?,?,?,?)',identifier,item.staff_id,item.name,item.role,item.rate,'pending');
    }
    await tx.run('UPDATE trips SET status=? WHERE id=?',status,identifier);
  }
  await audit(tx,user,'Viaje '+action,identifier);
  return readTrip(tx,user,identifier);
}

export async function reconcileTrips(tx,date=today()) {
  await tx.run("UPDATE trips SET status='created' WHERE day>=? AND status IN ('confirmed','running')",date);
  await tx.run("UPDATE trips SET status='created' WHERE status='pending' AND EXISTS (SELECT 1 FROM trip_assignments a WHERE a.trip_id=trips.id)");
  await tx.run("UPDATE trips SET status='done' WHERE day<? AND status NOT IN ('cancelled','done') AND EXISTS (SELECT 1 FROM reservations r WHERE r.trip_id=trips.id AND r.cancelled=0)",date);
  await tx.run("INSERT INTO settlement_items (trip_id,staff_id,name,role,amount,state) SELECT a.trip_id,a.staff_id,a.name,a.role,a.rate,'pending' FROM trip_assignments a JOIN trips t ON t.id=a.trip_id LEFT JOIN settlement_items s ON s.trip_id=a.trip_id AND s.staff_id=a.staff_id WHERE t.status='done' AND s.staff_id IS NULL");
  const missing=await tx.rows("SELECT s.trip_id,s.staff_id,s.role,w.data FROM settlement_items s JOIN staff w ON w.id=s.staff_id WHERE s.state='pending' AND s.amount IS NULL");
  for(const row of missing) {
    const rate=json(row).rates?.[row.role];
    if(rate!=null) await tx.run('UPDATE settlement_items SET amount=? WHERE trip_id=? AND staff_id=?',rate,row.trip_id,row.staff_id);
  }
  const vehicles=await tx.rows("SELECT a.trip_id,a.vehicle_id,v.data FROM trip_vehicles a JOIN vehicles v ON v.id=a.vehicle_id WHERE a.cost=0 OR a.cost IS NULL");
  for(const row of vehicles) {
    const cost=json(row).cost;
    if(cost>0) await tx.run('UPDATE trip_vehicles SET cost=? WHERE trip_id=? AND vehicle_id=?',cost,row.trip_id,row.vehicle_id);
  }
}

export async function home(tx,user) {
  const date=today();
  const results=await trips(tx,user,{from:date,to:shift(date,45)});
  const todayTrips=results.filter(t=>t.day===date&&t.status!=='cancelled');
  const finance=admin(user)?await tx.one("SELECT COALESCE(SUM(r.gross),0) AS sales FROM reservations r JOIN trips t ON t.id=r.trip_id WHERE t.day=? AND t.status<>'cancelled' AND r.cancelled=0",date):null;
  return {date,stats:{'Viajes programados':todayTrips.length,'Pasajeros del día':todayTrips.reduce((n,t)=>n+t.pax,0),
    'Viajes preparados':todayTrips.filter(t=>!['pending','review'].includes(t.status)).length,
    'Viajes pendientes':todayTrips.filter(t=>['pending','review'].includes(t.status)).length,
    'Guías asignados':new Set(todayTrips.flatMap(t=>t.assignments.filter(a=>a.role==='guia').map(a=>a.staffId))).size,
    'Vehículos utilizados':new Set(todayTrips.flatMap(t=>t.vehicles.map(v=>v.vehicleId))).size,
    'Recogidas especiales':todayTrips.reduce((n,t)=>n+t.picks.length,0)},...(finance?{sales:Number(finance.sales)}:{}),
    upcoming:results.filter(t=>!['done','cancelled'].includes(t.status)).slice(0,12)};
}
