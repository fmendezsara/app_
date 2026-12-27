import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase,migrate,repository} from '../src/db.mjs';
import {seed} from '../src/settings.mjs';
import {demoData} from '../src/demo-data.mjs';
import {api} from '../src/api.mjs';
import {reconcileTrips} from '../src/operations.mjs';
import {money,phone,shift,today} from '../src/domain.mjs';

const origin='http://127.0.0.1:3000';
function client(handle,ip='127.0.0.1') {
  let cookie='';
  return async(path,{method='GET',body={},status=200,headers={}}={})=>{
    const result=await handle({url:'/api'+path,method,body,ip,headers:{origin,cookie,'content-type':'application/json',...headers}});
    if(result.headers['set-cookie']) cookie=result.headers['set-cookie'].split(';')[0];
    assert.equal(result.status,status,typeof result.body==='string'?result.body:'Respuesta binaria');
    return Buffer.isBuffer(result.body)?result.body:JSON.parse(result.body);
  };
}
async function setup(filename=':memory:',mysql=false) {
  const db=await openDatabase(mysql?{}:{filename});
  await migrate(db,mysql);
  const repo=repository(db,mysql);
  await repo.write(seed);
  await repo.write(demoData);
  const handle=api(repo,{origin,demo:true,production:false,env:{}});
  return {db,repo,handle};
}
const date=shift(today(),7);
test('Host suspende, reactiva y elimina la cuenta con aviso',async t=>{
  const {db,repo}=await setup();
  t.after(()=>db.close());
  const sent=[];
  const handle=api(repo,{origin,demo:true,env:{},sendAccountMail:async message=>sent.push(message)});
  const admin=client(handle,'admin'),office=client(handle,'office');
  await admin('/auth/demo',post({role:'admin'}));
  await office('/auth/demo',post({role:'office'}));
  await office('/accounts/demo-admin/reset-password',post({},403));
  const reset=await admin('/accounts/demo-office/reset-password',post({}));
  assert.equal((await office('/auth/session')).user,null);
  assert.equal((await office('/auth/login',post({email:'reservas@example.test',password:reset.temporaryPassword}))).user.temporary,true);
  await office('/meta',{status:403});
  await office('/auth/password',post({password:'Nueva-clave-prueba'}));
  await office('/auth/login',post({email:'reservas@example.test',password:'Nueva-clave-prueba'}));
  await office('/accounts/demo-admin/delete',post({},403));
  await admin('/accounts/demo-admin/delete',post({},422));
  for(const action of ['suspend','restore','delete']) {
    await admin('/accounts/demo-office/'+action,post({}));
    assert.equal(sent.at(-1).to,'reservas@example.test');
    if(action==='suspend') assert.equal((await office('/auth/session')).user,null);
  }
  assert.equal(sent.length,3);
  assert(!(await admin('/meta')).users.some(u=>u.id==='demo-office'));
  await admin('/accounts/demo-office/restore',post({},404));
});
test('recuperación del Host existente de un solo uso',async t=>{
  const {db,repo,handle}=await setup();
  t.after(()=>db.close());
  const {recoverHostOnce}=await import('../src/accounts.mjs');
  const host=client(handle);
  const env={BOOTSTRAP_EMAIL:'direccion@example.test',HOST_RECOVERY_PASSWORD:randomBytes(20).toString('hex')};
  const finalPassword=randomBytes(20).toString('hex');
  await recoverHostOnce(repo,env);
  assert.equal((await host('/auth/login',post({email:env.BOOTSTRAP_EMAIL,password:env.HOST_RECOVERY_PASSWORD}))).user.temporary,true);
  await host('/meta',{status:403});
  await host('/auth/password',post({password:finalPassword}));
  await recoverHostOnce(repo,env);
  await host('/auth/login',post({email:env.BOOTSTRAP_EMAIL,password:env.HOST_RECOVERY_PASSWORD},401));
  assert.equal((await host('/auth/login',post({email:env.BOOTSTRAP_EMAIL,password:finalPassword}))).user.role,'admin');
});
const sample=(extra={})=>({
  name:'Ana Paredes',email:'ana-'+randomUUID()+'@example.test',phone:'982478188',activity:'RAF',modality:'normal',river:'',
  day:date,time:'10:30',pax:4,minors:0,origin:'Instagram',deposit:'50',method:'Transferencia',transport:{type:'agency'},...extra,
});
const plan={assignments:[{staffId:'demo-staff-0',role:'guia'},{staffId:'demo-staff-1',role:'seguridad'}],vehicles:['van'],notes:'Punto de salida confirmado.'};
const post=(body,status=200)=>({method:'POST',body,status});
const pick={type:'pickup',place:'Muelle',address:'Al lado del refugio',time:'09:55',pax:3};
const route=(trip,action)=>'/trips/'+trip+'/'+action;

test('Normaliza celulares y calcula IVA incluido en CLP',()=>{
  for(const format of ['982478188','+56982478188','+569 8247 8188']) assert.equal(phone(format),'+569 8247 8188');
  assert.throws(()=>phone('123456789'),/prefijo internacional/);
  assert.deepEqual(money(38000,0,19),{gross:38000,net:31933,vat:6067,vat_rate:19});
});
test('Flujo integral y autorización del servidor',async t=>{
  const {db,repo,handle}=await setup();
  t.after(()=>db.close());
  const office=client(handle,'office'), leader=client(handle,'leader'), admin=client(handle,'admin');
  await Promise.all([[office,'office'],[leader,'leader'],[admin,'admin']].map(([call,role])=>call('/auth/demo',post({role}))));
  let reservation, second, trip, source, financeData;
  await t.test('Host agrega y renombra guías freelance para logística',async()=>{
    assert.equal((await admin('/auth/session')).user.name,'Host');
    const data={name:'Gabriel',surname:'Mora',duties:['guia'],engagement:'freelance'};
    await admin('/settings/staff',post({...data,engagement:'externo'},422));
    await admin('/settings/staff',post(data));
    const saved=(await admin('/meta')).staff.find(row=>row.name==='Gabriel Mora');
    assert.equal(saved.engagement,'freelance');
    await admin('/settings/staff/'+saved.id,post({name:'Gabo',surname:'Mora',duties:['guia']}));
    const renamed=(await leader('/meta')).staff.find(row=>row.id===saved.id);
    assert.equal(renamed.name,'Gabo Mora');
    assert.equal(renamed.engagement,'freelance');
  });
  await t.test('crea, valida, edita y conserva origen personalizado y recogida',async()=>{
    source=sample({origin:'Otro',customOrigin:'Hostal Cordillera',transport:pick,requestId:randomUUID()});
    await office('/reservations',post({...source,phone:'123'},422));
    await office('/reservations',post({...source,customOrigin:''},422));
    await office('/reservations',post({...source,transport:{...pick,pax:5}},422));
    reservation=await office('/reservations',post(source,201));
    assert.equal((await office('/reservations',post(source,201))).id,reservation.id);
    await office('/reservations',post({...source,pax:5},409));
    assert.equal(reservation.origin,'Hostal Cordillera');
    assert.equal(reservation.pickup.place,'Muelle');
    assert.equal(reservation.balance,152000);
    assert.equal(reservation.paid,0);
    assert.equal(reservation.phone,'+569 8247 8188');
    reservation=await office('/reservations/'+reservation.id,{method:'PATCH',body:{...source,notes:'Confirmada por teléfono',pax:5}});
    assert.equal(reservation.notes,'Confirmada por teléfono');
    assert.equal(reservation.origin,'Hostal Cordillera');
    assert.equal(reservation.pax,5);
  });
  await t.test('agrupa reservas compatibles, actualiza calendario e Inicio',async()=>{
    second=await office('/reservations',post(sample({pax:2,transport:{...pick,pax:2}}),201));
    assert.equal(second.trip_id,reservation.trip_id);
    trip=await leader('/trips/'+reservation.trip_id);
    assert.match(trip.code,/^FA-RAF-\d{8}-\d{3}$/);
    assert.equal(trip.status,'pending');
    assert.equal(trip.pax,7);
    assert.equal(trip.reservations.length,2);
    assert.equal((await office('/trips?from='+date+'&to='+date)).length,1);
    const start=await office('/home');
    const todayTrip=await office('/reservations',post(sample({day:today(),time:'18:30',pax:3}),201));
    assert.equal((await leader('/home')).stats['Pasajeros del día'],start.stats['Pasajeros del día']+3);
    await office('/reservations/'+todayTrip.id+'/cancel',post({}));
    assert.equal((await admin('/reservations?status=cancelled')).some(r=>r.id===todayTrip.id),true);
  });
  await t.test('separa objetivo de abono y pagos; el reintento es idempotente',async()=>{
    const path='/reservations/'+reservation.id+'/payment';
    const body={id:randomUUID(),day:today(),method:'Transferencia',amount:20000};
    await office(path,post(body));
    await office(path,post(body));
    await office(path,post({...body,amount:10000},409));
    await office(path,post({...body,id:randomUUID(),amount:200000},422));
    const updated=(await office('/reservations?from='+date+'&to='+date)).find(r=>r.id===reservation.id);
    assert.equal(updated.paid,20000);assert.equal(updated.balance,170000);
    assert.equal(updated.payments.length,1);
  });
  await t.test('valida rafting, exclusividad, dotación y cupos',async()=>{
    await leader(route(trip.id,'logistics'),post({...plan,assignments:[plan.assignments[0]]},422));
    await leader(route(trip.id,'logistics'),post({...plan,assignments:[plan.assignments[0],{staffId:'demo-staff-0',role:'seguridad'}]},422));
    await leader(route(trip.id,'logistics'),post({...plan,vehicles:[]},422));
    const saved=await leader(route(trip.id,'logistics'),post({...plan,vehicles:['van','truck']}));
    assert.equal(saved.status,'created');
    assert.deepEqual(new Set(saved.vehicles.map(v=>v.vehicleId)),new Set(['van','truck']));
    const detail=await leader('/trips/'+trip.id);
    assert.equal(detail.picks.length,2);
    assert.equal(detail.assignments.length,2);
    assert(!JSON.stringify(detail).includes('"rate"'));
  });
  await t.test('detecta horarios superpuestos para vehículos y personal',async()=>{
    const other=await office('/reservations',post(sample({time:'11:45',activity:'FLO'}),201));
    const result=await leader(route(other.trip_id,'logistics'),post({assignments:[plan.assignments[0]],vehicles:['van']},422));
    assert.match(result.error,/Diego tiene un conflicto/);
    assert.match(result.error,/Transfer tiene un conflicto/);
    assert(result.fields.fleet.some(msg=>msg.includes('Transfer')));
    const pickupOnly=await office('/reservations',post(sample({time:'14:00',activity:'FLO',
      transport:{...pick,time:'13:15'}}),201));
    const transportConflict=await leader(route(pickupOnly.trip_id,'logistics'),post({assignments:[plan.assignments[0]],vehicles:['van']},422));
    assert.equal(transportConflict.fields.staff.length,0);
    assert.match(transportConflict.fields.fleet[0],/conflicto/);
  });
  await t.test('flotada sin seguridad y pesca con un guía y tope de dos',async()=>{
    const floated=await office('/reservations',post(sample({day:shift(date,1),activity:'FLO',pax:4,minors:2}),201));
    assert.equal(floated.gross,110000);
    await leader(route(floated.trip_id,'logistics'),post(plan,422));
    await leader(route(floated.trip_id,'logistics'),post({assignments:[plan.assignments[0]],vehicles:[]}));
    const fishInput=sample({day:shift(date,2),activity:'PES',river:'Fuy',modality:'full',time:'08:00',pax:2});
    const fish=await office('/reservations',post(fishInput,201));
    assert.equal(fish.gross,null);
    await office('/reservations',post({...fishInput,pax:1},422));
    await leader(route(fish.trip_id,'logistics'),post({assignments:[],vehicles:[]},422));
    await leader(route(fish.trip_id,'logistics'),post({assignments:[plan.assignments[0]],vehicles:[]}));
  });
  await t.test('excepción requiere configurar y autorizar',async()=>{
    const large=await office('/reservations',post(sample({day:shift(date,3),pax:22}),201));
    assert.equal((await leader('/trips/'+large.trip_id)).status,'review');
    const attempt={assignments:[],vehicles:[]};
    await leader(route(large.trip_id,'logistics'),post(attempt,422));
    await leader(route(large.trip_id,'approve'),post({reason:'Revisión'},403));
    await admin(route(large.trip_id,'approve'),post({reason:'Revisión'},422));
    const rafting=(await admin('/meta')).activities.find(a=>a.id==='RAF');
    await admin('/settings/activities/RAF',post({...rafting,boats:[8,8,8],extraGuides:2,extraSafety:1},422));
    await admin('/settings/activities/RAF',post({...rafting,boats:[8,8,8],extraGuides:4,extraSafety:2}));
    await admin(route(large.trip_id,'approve'),post({reason:'Recursos adicionales verificados'}));
    await admin('/settings/staff',post({name:'Refuerzo',duties:['seguridad']}));
    const {staff}=await admin('/meta');
    const extra=staff.find(row=>row.name==='Refuerzo');
    const saved=await leader(route(large.trip_id,'logistics'),post({assignments:[...plan.assignments,
      ...['demo-staff-2','demo-staff-3','demo-staff-4'].map(staffId=>({staffId,role:'guia'})),
      {staffId:extra.id,role:'seguridad'}],vehicles:[]}));
    assert.equal(saved.status,'created');
    await leader(route(trip.id,'logistics'),post({...plan,vehicles:['van','truck']}));
  });
  await t.test('finaliza salida, conserva nombres, autoriza y paga bajadas',async()=>{
    await leader(route(trip.id,'status'),post({status:'done'},422));
    await repo.write(tx=>reconcileTrips(tx,shift(date,1)));
    const current=(await admin('/meta')).staff.find(s=>s.id==='demo-staff-0');
    await admin('/settings/staff/'+current.id,post({...current,name:'Diego actualizado'}));
    financeData=await admin('/finance?week='+date);
    const item=financeData.settlements.find(s=>s.trip_id===trip.id&&s.staff_id===current.id);
    assert.equal(item.name,'Diego');assert.equal(item.amount,32000);
    const url='/finance/settlements/'+trip.id;
    await admin(url,post({staffId:current.id,state:'paid'},422));
    await admin(url,post({staffId:current.id,state:'approved'}));
    await admin(url,post({staffId:current.id,state:'paid'}));
    await admin('/settings/staff/'+current.id,{method:'DELETE',status:422});
    assert.equal((await admin('/finance?week='+date)).settlements.find(s=>s.staff_id===current.id&&s.trip_id===trip.id).state,'paid');
  });
  await t.test('contabiliza transporte compartido y costos con IVA una sola vez',async()=>{
    const body={tripId:trip.id,vehicleId:'van',name:'Circuito compartido',revenue:15000,cost:10000,reservations:[reservation.id,second.id]};
    await admin('/finance/transport',post(body));
    await admin('/finance/transport',post(body,422));
    await admin('/finance/costs',post({id:randomUUID(),tripId:trip.id,name:'Repuesto',gross:11900,vat:1900,recoverable:true}));
    const result=await admin('/finance?from='+date+'&to='+date+'&week='+date);
    assert.equal(result.services.length,1);assert.equal(result.transport.opex,10000);
    assert.equal(result.totals.credit,1900);
    assert(result.origins.some(r=>r.label==='Hostal Cordillera'));
  });
  await t.test('logística agrega recursos por nombre y Finanzas lista cada vehículo realizado',async()=>{
    const runDate=shift(date,9);
    const booking=await office('/reservations',post(sample({day:runDate}),201));
    const options=await leader('/meta');
    assert.equal(options.vehicles.find(v=>v.name==='Transfer').capacity,17);
    assert(options.vehicles.some(v=>v.name==='Jeep empresa'));
    const manualVehicle={name:'Minibús de apoyo',capacity:8};
    const details={assignments:[],vehicles:['van'],freelanceName:'Guía Pruebas',otherVehicle:manualVehicle};
    await leader(route(booking.trip_id,'logistics'),post(details,422));
    assert.equal((await admin('/meta')).staff.some(row=>row.name==='Guía Pruebas'),false);
    assert.equal((await admin('/meta')).vehicles.some(row=>row.name===manualVehicle.name),false);
    details.assignments=[plan.assignments[1]];
    const saved=await leader(route(booking.trip_id,'logistics'),post(details));
    assert(saved.assignments.some(a=>a.name==='Guía Pruebas'&&a.role==='guia'));
    assert(saved.vehicles.some(v=>v.name===manualVehicle.name&&v.capacity===8));
    const query='/finance?from='+runDate+'&to='+runDate;
    assert.equal((await admin(query)).vehicleRides.length,0);
    await repo.write(tx=>reconcileTrips(tx,shift(runDate,1)));
    const result=await admin(query);
    assert.deepEqual(new Set(result.vehicleRides.map(v=>v.name)),new Set(['Transfer',manualVehicle.name]));
    assert(result.vehicleRides.every(v=>v.code===saved.code&&v.day===runDate));
    assert.equal(result.vehicleRides.find(v=>v.name==='Transfer').cost,18000);
  });
  await t.test('exporta XLSX con formatos y protege roles',async()=>{
    for(const key of ['reservas','viajes','logistica','personal','vehiculos','recogidas','liquidaciones','finanzas','kpi']){
      const result=await admin('/export/'+key+'?week='+date);
      assert.equal(result.readUInt32LE(0),0x04034b50);
      assert(result.includes(Buffer.from('xl/worksheets/sheet1.xml')));
      assert(result.includes(Buffer.from('<autoFilter ref=')));
    }
    await office('/finance',{status:403});
    await leader('/finance',{status:403});
    await leader('/export/finanzas',{status:403});
    await office('/export/logistica',{status:403});
    await office(route(trip.id,'logistics'),post(plan,403));
    const r=(await leader('/reservations')).find(r=>r.id===reservation.id);
    for(const key of ['gross','net','paid','balance','payments','discount','pricing','deposit','method']) assert(!Object.hasOwn(r,key),key);
    const meta=await leader('/meta');
    assert(!Object.hasOwn(meta.staff[0],'rates'));
    assert(!Object.hasOwn(meta.vehicles[0],'cost'));
    const past=shift(today(),-40);
    const historical=await admin('/reservations',post(sample({day:past}),201));
    await leader('/trips/'+historical.trip_id,{status:403});
  });
  await t.test('crea cuenta con contraseña temporal, exige el cambio y revoca sesiones',async()=>{
    const address='gestion-'+randomUUID()+'@example.test';
    await office('/accounts/invite',post({email:address,name:'Soporte Reserva',role:'office'},403));
    const {temporaryPassword}=await admin('/accounts/invite',post({email:address,name:'Soporte Reserva',role:'office'}));
    const account=client(handle,'new-user');
    assert.equal((await account('/auth/login',post({email:address,password:temporaryPassword}))).user.temporary,true);
    await account('/meta',{status:403});
    await account('/auth/password',post({password:'Password-demo-1'}));
    await account('/auth/login',post({email:address,password:temporaryPassword},401));
    const {user}=await account('/auth/login',post({email:address,password:'Password-demo-1'}));
    assert.equal(user.role,'office');
    const other=client(handle,'other-device');
    await other('/auth/login',post({email:address,password:'Password-demo-1'}));
    await account('/auth/logout',post({}));
    assert.equal((await account('/auth/session')).user,null);
    assert.equal((await other('/auth/session')).user.id,user.id);
    await other('/auth/recover',post({email:address}));
    const stored=await repo.read(tx=>tx.one('SELECT password FROM users WHERE id=?',user.id));
    assert.match(stored.password,/^[a-f0-9]{32}:[a-f0-9]{64}$/);
    assert(await repo.read(tx=>tx.one("SELECT id FROM account_tokens WHERE user_id=? AND purpose='reset'",user.id)));
    const tokenFromMail=randomBytes(32).toString('hex');
    await repo.write(async tx=>{
      await tx.run("DELETE FROM account_tokens WHERE user_id=? AND purpose='reset'",user.id);
      await tx.run('INSERT INTO account_tokens VALUES (?,?,?,?)',createHash('sha256').update(tokenFromMail).digest('hex'),user.id,Date.now()+60000,'reset');
    });
    await account('/auth/redeem',post({token:tokenFromMail,purpose:'reset',password:'Password-demo-2'}));
    assert.equal((await other('/auth/session')).user,null);
    const production=api(repo,{origin,production:true,demo:false,env:{}});
    const valid=await production({url:'/api/auth/login',method:'POST',headers:{origin,'content-type':'application/json'},ip:'prod-https',
      body:{email:address,password:'Password-demo-2'}});
    assert.equal(valid.status,200);
    assert.match(valid.headers['set-cookie'],/HttpOnly; SameSite=Lax; Secure/);
    await other('/auth/login',post({email:address,password:'Password-demo-2'}));
    await admin('/accounts/'+user.id,{method:'PATCH',body:{active:false,role:'office'}});
    assert.equal((await other('/auth/session')).user,null);
  });
  await t.test('rechaza orígenes externos y deshabilita demostración en producción',async()=>{
    await admin('/auth/demo',{...post({role:'admin'},403),headers:{origin:'https://other.example'}});
    const production=api(repo,{origin,production:true,demo:false,env:{}});
    const attempt=await production({url:'/api/auth/demo',method:'POST',headers:{origin,'content-type':'application/json'},body:{role:'admin'}});
    assert.equal(attempt.status,401);
    const user=await repo.read(tx=>tx.one("SELECT email FROM users WHERE role='office' AND password IS NOT NULL"));
    const result=await production({url:'/api/auth/login',method:'POST',headers:{origin,'content-type':'application/json'},ip:'prod',body:{email:user.email,password:'Password-demo-1'}});
    assert.equal(result.status,401);
  });
});
test('persiste reservas al cerrar y reabrir la base de demostración',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'fuy-test-')),file=join(dir,'database.sqlite');
  let runtime;
  try{
    runtime=await setup(file);
    const ui=client(runtime.handle);
    await ui('/auth/demo',post({role:'admin'}));
    const added=await ui('/reservations',post(sample(),201));
    runtime.db.close();runtime=null;
    runtime=await setup(file);
    const client2=client(runtime.handle);
    await client2('/auth/demo',post({role:'office'}));
    assert((await client2('/reservations')).some(r=>r.id===added.id));
  } finally {runtime?.db.close();await rm(dir,{recursive:true,force:true});}
});
test('MySQL: migraciones, escritura y lectura por una conexión nueva', {skip:process.env.FUY_TEST_MYSQL!=='1'},async()=>{
  assert.match(process.env.DB_NAME??'',/fuy.*test/i,'Usa una base de prueba dedicada.');
  let runtime=await setup(undefined,true);
  try {
    const u=client(runtime.handle);
    await u('/auth/demo',post({role:'admin'}));
    const r=await u('/reservations',post(sample({day:shift(date,15)}),201));
    const separate=await openDatabase();
    try {
      const row=await repository(separate,true).read(tx=>tx.one('SELECT id FROM reservations WHERE id=?',r.id));
      assert.equal(row.id,r.id);
    } finally {await separate.close();}
  } finally {await runtime.db.close();}
});

test('Confirmación, casillas, cierre en Chile, liquidaciones y Jeep',async t=>{
  const {db,repo}=await setup();
  t.after(()=>db.close());
  const messages=[];
  let failMail=true;
  const handle=api(repo,{origin,demo:true,env:{},sendBooking:async msg=>{
    if(failMail) throw Error('SMTP desconectado');
    messages.push(msg);
  }});
  const admin=client(handle);
  await admin('/auth/demo',post({role:'admin'}));
  const yesterday=shift(today(),-1);
  const data=sample({firstName:'Ana María',surname:'De la Fuente',day:yesterday,time:'20:00',requestId:randomUUID()});
  const booking=await admin('/reservations',post(data,201));
  assert.equal(booking.mailState,'failed');
  failMail=false;
  await Promise.all([admin('/reservations/'+booking.id+'/email',post({})),admin('/reservations/'+booking.id+'/email',post({}))]);
  assert.equal((await admin('/reservations',post(data,201))).id,booking.id);
  assert.equal(messages.length,1);
  for(const value of ['Ana María De la Fuente','Rafting Río Fuy',yesterday,'20:00',booking.code]) assert(messages[0].text.includes(value));
  assert.equal(messages[0].to,data.email);
  assert.equal(booking.surname,'De la Fuente');
  const current=await admin('/reservations',post(sample({day:today(),time:'21:00'}),201));
  const cancelled=await admin('/reservations',post(sample({day:yesterday,time:'05:00'}),201));
  await admin(route(cancelled.trip_id,'status'),post({status:'cancelled'}));
  const assignments=[...plan.assignments,{staffId:'demo-staff-4',role:'fotografo'}];
  for(const id of [booking.trip_id,current.trip_id]) await admin(route(id,'logistics'),post({assignments,vehicles:['truck'],freelanceName:'Guía Externo'}));
  const trip=await admin('/trips/'+current.trip_id);
  const meta=await admin('/meta');
  const {tripModal}=await import('../public/forms.mjs');
  let title,html;
  const ctx={state:{user:{role:'admin'},meta},modal:(a,b)=>{title=a;html=b;}};
  tripModal(ctx,trip,'view-trip');
  for(const key of ['plan-trip','edit-trip','cancel-trip']) assert(html.includes(key));
  tripModal(ctx,trip,'edit-trip');assert(title.includes(trip.code));assert(html.includes('duration'));
  tripModal(ctx,trip,'plan-trip');assert(title.includes(trip.code));
  for(const role of ['guia','seguridad','fotografo']) assert(html.includes('value="'+role+'" checked'));
  const {reconcileTrips}=await import('../src/operations.mjs');
  for(let i=0;i<2;i++) await repo.write(tx=>reconcileTrips(tx));
  assert.equal((await admin('/trips/'+current.trip_id)).status,'created');
  assert.equal((await admin('/trips/'+booking.trip_id)).status,'done');
  assert.equal((await admin('/trips/'+cancelled.trip_id)).status,'cancelled');
  const report=await admin('/finance?week='+yesterday+'&from='+yesterday+'&to='+yesterday);
  const rides=report.vehicleRides.filter(row=>row.tripId===booking.trip_id);
  assert.equal(rides.length,1);assert.equal(rides[0].cost,12000);
  const settlements=report.settlements.filter(s=>s.trip_id===booking.trip_id);
  assert.equal(settlements.length,4);
  const {financePage}=await import('../public/pages.mjs');
  const state={page:'finanzas',data:report,filters:{},date:yesterday};
  const screen=tab=>financePage({state:{...state,financeTab:tab}},'');
  assert.match(screen('liquidaciones'),/Guía Externo/);assert.match(screen('liquidaciones'),/Diego/);
  assert.match(screen('vehiculos'),/Jeep empresa/);
  await admin(route(booking.trip_id,'status'),post({status:'cancelled'}));
  const after=await admin('/finance?week='+yesterday);
  assert(!after.settlements.some(row=>row.trip_id===booking.trip_id));assert(!after.vehicleRides.some(row=>row.tripId===booking.trip_id));
});

test('Mismo correo, guardado simultáneo, contacto independiente y cambio de salida',async t=>{
  const {db,handle,repo}=await setup();
  t.after(()=>db.close());
  const host=client(handle);
  await host('/auth/demo',post({role:'admin'}));
  const original=sample({requestId:randomUUID(),time:'17:35',firstName:'Jessica',surname:'Schönfeld',phoneCountry:'CL'});
  const save=()=>host('/reservations',post(original,201));
  const [a,b]=await Promise.all([save(),save()]);
  assert.equal(a.id,b.id);
  const next=shift(date,1);
  const second=await host('/reservations',post({...original,requestId:randomUUID(),firstName:'María',day:next,time:'14:40',phoneCountry:'ES',phone:'612345678'},201));
  assert.equal(second.phoneE164,'+34612345678');
  await host('/reservations',post({...original,requestId:randomUUID(),phoneCountry:'ES',phone:'12'},422));
  await host(route(second.trip_id,'logistics'),post(plan));
  const moved=await host('/reservations/'+a.id,{method:'PATCH',body:{...original,day:next,time:'14:40'}});
  assert.equal(moved.id,a.id);
  assert.equal(moved.trip_id,second.trip_id);
  assert.equal((await host('/trips/'+a.trip_id)).pax,0);
  const destination=await host('/trips/'+second.trip_id);
  assert.equal(destination.pax,8);
  assert.equal(destination.status,'review');
  const rows=(await host('/reservations')).filter(r=>r.email===original.email);
  assert.equal(rows.length,2);
  assert.equal(rows.find(r=>r.id===a.id).day,next);
  assert.equal(rows.find(r=>r.id===second.id).name,'María Schönfeld');
  assert.equal(rows.find(r=>r.id===a.id).name,'Jessica Schönfeld');
  const audit=await repo.read(tx=>tx.one("SELECT * FROM audit_logs WHERE action='Reprogramar reserva'"));
  assert(audit.target.includes(date)&&audit.target.includes(next)&&audit.actor);
  const {reservationModal}=await import('../public/forms.mjs');
  const meta=await host('/meta');
  let markup;
  reservationModal({state:{user:{role:'admin'},meta,date},modal:(title,body)=>{markup=body;}},null);
  assert(!markup.includes('Modalidad'));
  assert(!markup.includes('name="modality"'));
  assert(!markup.includes('Jornada de pesca'));
  assert.deepEqual(Object.keys(meta.activities.find(a=>a.id==='PES').schedules).sort(),['afternoon','full','morning']);
});

test('Reservas sin correo independientes, reintento y correo posterior',async t=>{
  const {db,repo}=await setup();
  t.after(()=>db.close());
  const sent=[];
  const host=client(api(repo,{origin,demo:true,env:{},sendBooking:async msg=>sent.push(msg)}));
  await host('/auth/demo',post({role:'admin'}));
  const body=sample({email:undefined,withoutEmail:'1',requestId:randomUUID()});
  const a=await host('/reservations',post(body,201));
  assert.equal(a.email,'');
  assert.equal(a.mailState,null);
  assert.equal((await host('/reservations',post(body,201))).id,a.id);
  const b=await host('/reservations',post({...body,requestId:randomUUID()},201));
  assert.notEqual(a.client_id,b.client_id);
  assert.equal(sent.length,0);
  const path='/reservations/'+a.id;
  const edited=await host(path,{method:'PATCH',body:{...body,withoutEmail:false,email:'ana@example.test'}});
  assert.equal(edited.mailState,'pending');
  await host(path+'/email',post({}));
  assert.equal(sent.length,1);
  assert.equal((await host('/reservations')).find(r=>r.id===b.id).email,'');
});

test('Editar viaje mueve a todos, admite correo vacío y conserva el nombre histórico de la confirmación',async t=>{
  const {db,repo,handle}=await setup();
  t.after(()=>db.close());
  const host=client(handle);
  await host('/auth/demo',post({role:'admin'}));
  const a=await host('/reservations',post(sample({email:'',time:'18:25'}),201));
  const b=await host('/reservations',post(sample({time:'18:25'}),201));
  assert.equal(a.email,'');
  await repo.write(async tx=>{
    const row=await tx.one('SELECT data FROM reservations WHERE id=?',b.id);
    const data=JSON.parse(row.data);
    delete data.contact;
    await tx.run('UPDATE reservations SET data=? WHERE id=?',JSON.stringify(data),b.id);
    await tx.run('UPDATE clients SET name=? WHERE id=?','Otro titular',b.client_id);
  });
  const day=shift(date,2);
  const changed=await host(route(a.trip_id,'edit'),post({day,time:'19:25',duration:180,notes:''}));
  assert.equal(changed.day,day);
  assert.equal(changed.time,'19:25');
  assert.equal(changed.reservationCount,2);
  const rows=await host('/reservations?from='+day+'&to='+day);
  assert.equal(rows.find(r=>r.id===b.id).name,'Ana Paredes');
  assert.equal(rows.find(r=>r.id===a.id).time,'19:25');
  await host('/reservations',post(sample({time:'18:25'}),201));
  await host(route(a.trip_id,'edit'),post({day:date,time:'18:25',duration:180,notes:''},422));
  assert.equal((await host('/trips/'+a.trip_id)).day,day);
});

test('Host corrige pasajeros de una salida finalizada con motivo y conserva abonos',async t=>{
  const {db,handle,repo}=await setup();
  t.after(()=>db.close());
  const host=client(handle,'host'),office=client(handle,'office');
  await host('/auth/demo',post({role:'admin'}));
  await office('/auth/demo',post({role:'office'}));
  const r=await host('/reservations',post(sample({activity:'FLO',day:shift(today(),-1),pax:6,minors:3}),201));
  const path='/reservations/'+r.id+'/';
  await host(path+'payment',post({amount:50000,method:'Efectivo',day:today(),id:randomUUID()}));
  await repo.write(tx=>reconcileTrips(tx));
  const counts={previousPax:6,previousMinors:3,pax:4,minors:2};
  const quote=await host(path+'preview-passengers',post(counts));
  assert.deepEqual(quote,{gross:110000,balance:60000});
  const change={...counts,...quote,reason:'Corrección del grupo'};
  await office(path+'passengers',post(change,403));
  await host(path+'passengers',post({...change,reason:''},422));
  await host(path+'preview-passengers',post({...counts,pax:1,minors:0},422));
  await host(path+'passengers',post(change));
  await host(path+'passengers',post(change,409));
  const row=(await host('/reservations')).find(x=>x.id===r.id);
  assert.equal(row.tripStatus,'done');
  assert.equal(row.paid,50000);
  assert.equal(row.balance,60000);
  assert.equal(row.minors,2);
  assert.equal((await host('/trips/'+r.trip_id)).pax,4);
  assert((await host('/audit')).some(a=>a.action==='Corregir pasajeros'&&a.target.includes(r.code)));
});

test('Reserva y edición con teléfonos internacionales y país predeterminado Chile',async t=>{
  const {db,handle}=await setup();
  t.after(()=>db.close());
  const office=client(handle);
  await office('/auth/demo',post({role:'office'}));
  const body=sample({email:'',phoneCountry:'CL',phone:'+54 9 11 2345 6789'});
  const row=await office('/reservations',post(body,201));
  assert.equal(row.phoneE164,'+5491123456789');
  for(const [country,value,expected] of [
    ['CL','0034 612 345 678','+34612345678'],
    ['BR','11 91234-5678','+5511912345678'],
    ['CL','+1 416 555 0123','+14165550123'],
    ['MX','55 1234 5678','+525512345678'],
    ['AR','9 294 412 3456','+5492944123456'],
    ['CL','982478188','+56982478188']
  ]) {
    await office('/reservations/'+row.id,{method:'PATCH',body:{...body,phoneCountry:country,phone:value}});
    const saved=(await office('/reservations')).find(r=>r.id===row.id);
    assert.equal(saved.phoneE164,expected);
  }
});
