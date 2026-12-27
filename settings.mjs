import {randomUUID as uuid} from 'node:crypto';
import {phoneCountries,activities,duties,staffEngagements,choice,day,fail,integer,list,record,string,time} from './domain.mjs';
import {allow,audit,json} from './operations.mjs';
import {accountView} from './accounts.mjs';

export async function seed(tx) {
  for(const [id,{name,...data}] of Object.entries(activities)) {
    if(!await tx.one('SELECT id FROM activities WHERE id=?',id)) await tx.run('INSERT INTO activities VALUES (?,?,?)',id,name,JSON.stringify(data));
  }
  if(await tx.one('SELECT id FROM settings WHERE id=?','catalog_seed')) return;
  for(const [activity,adult,minor] of [['RAF',38000,38000],['FLO',30000,25000]]) {
    await tx.run('INSERT INTO activity_tariffs VALUES (?,?,?, ?,0,?,?,19)',uuid(),activity,'normal','',adult,minor);
  }
  await tx.run('INSERT INTO settings VALUES (?,?)','catalog_seed','true');
}
export async function seedProductionStaff(tx) {
  if(await tx.one('SELECT id FROM settings WHERE id=?','staff_seed')) return;
  for(const name of ['Diego','Hannah','Ignacio','Francisco','Jesu']) {
    if(await tx.one('SELECT id FROM staff WHERE name=?',name)) continue;
    const data=JSON.stringify({firstName:name,surname:'',duties:[],rates:{},unavailable:[]});
    await tx.run('INSERT INTO staff VALUES (?,?,0,?)',uuid(),name,data);
  }
  await tx.run('INSERT INTO settings VALUES (?,?)','staff_seed','true');
}
export async function seedProductionFleet(tx) {
  if(await tx.one('SELECT id FROM settings WHERE id=?','fleet_seed')) return;
  const data=JSON.stringify({cost:0,unavailable:[]});
  for(const [id,name,plate,capacity] of [['transfer','Transfer','TRANSFER',17],['jeep','Jeep empresa','JEEP-EMPRESA',0]]) {
    if(await tx.one('SELECT id FROM vehicles WHERE id=? OR name=? OR plate=?',id,name,plate)) continue;
    await tx.run('INSERT INTO vehicles VALUES (?,?,?,?,1,?)',id,name,plate,capacity,data);
  }
  await tx.run('INSERT INTO settings VALUES (?,?)','fleet_seed','true');
}
export async function meta(tx,user) {
  const isAdmin=user.role==='admin';
  const catalog=(await tx.rows('SELECT * FROM activities ORDER BY id')).map(row=>{
    const {schedules,min,max,...rest}=json(row);
    return {id:row.id,name:row.name,schedules,min,max,...(isAdmin?rest:{})};
  });
  const locations=await tx.rows('SELECT * FROM pickup_locations ORDER BY name');
  if(user.role==='office') return {phoneCountries,activities:catalog,locations:locations.filter(x=>x.active)};
  const staff=(await tx.rows('SELECT * FROM staff ORDER BY name')).map(({data,...row})=>{
    const {rates,...info}=JSON.parse(data);
    return {...row,...info,engagement:info.engagement??'team',...(isAdmin?{rates}:{})};
  });
  const vehicles=(await tx.rows('SELECT * FROM vehicles ORDER BY name')).map(({data,...row})=>{
    const {cost,...info}=JSON.parse(data);
    return {...row,...info,...(isAdmin?{cost}:{})};
  });
  return {phoneCountries,activities:catalog,locations:isAdmin?locations:locations.filter(x=>x.active),staff,vehicles,
    ...(isAdmin?{tariffs:await tx.rows('SELECT * FROM activity_tariffs ORDER BY activity,modality,river,pax'),
      transportTariffs:await tx.rows('SELECT * FROM transport_tariffs ORDER BY name'),
      users:(await tx.rows('SELECT * FROM users WHERE active>=0 ORDER BY name')).map(accountView)}:{})};
}
const dates=input=>[...new Set(list(input??[],'Disponibilidad',366).map(day))];
export async function saveSetting(tx,user,section,key,body) {
  allow(user,'admin');
  body=record(body);
  const id=key||uuid();
  const active=body.active===false?0:1;
  if(section==='staff') {
    const exists=key&&await tx.one('SELECT data FROM staff WHERE id=?',id);
    if(key&&!exists) fail('Trabajador no encontrado.',404);
    const name=string(body.name,'Nombre');
    const surname=string(body.surname,'Apellido',70,true);
    const authorized=[...new Set(list(body.duties,'Funciones',3).map(role=>choice(role,duties,'Función')))];
    if(!authorized.length) fail('Selecciona al menos una función.');
    const rates={};
    for(const role of authorized) {
      if(body.rates?.[role]!==undefined&&body.rates[role]!==null) rates[role]=integer(body.rates[role],'Tarifa de '+role,0);
    }
    const engagement=choice(body.engagement??(exists?json(exists).engagement:undefined)??'team',staffEngagements,'Tipo de guía');
    const data=JSON.stringify({firstName:name,surname,engagement,duties:authorized,rates,unavailable:dates(body.unavailable)});
    if(exists) await tx.run('UPDATE staff SET name=?,active=?,data=? WHERE id=?',[name,surname].filter(Boolean).join(' '),active,data,id);
    else await tx.run('INSERT INTO staff VALUES (?,?,?,?)',id,[name,surname].filter(Boolean).join(' '),active,data);
  } else if(section==='vehicles') {
    const exists=key&&await tx.one('SELECT id FROM vehicles WHERE id=?',id);
    const name=string(body.name,'Nombre');
    const plate=string(body.plate,'Patente',30).toUpperCase();
    if(await tx.one('SELECT id FROM vehicles WHERE plate=? AND id<>?',plate,id)) fail('La patente ya está registrada.');
    const capacity=integer(body.capacity,'Capacidad',1,200);
    const data=JSON.stringify({cost:integer(body.cost??0,'Costo',0),unavailable:dates(body.unavailable),generatedPlate:false});
    if(key&&!exists) fail('Vehículo no encontrado.',404);
    if(exists) await tx.run('UPDATE vehicles SET name=?,plate=?,capacity=?,active=?,data=? WHERE id=?',name,plate,capacity,active,data,id);
    else await tx.run('INSERT INTO vehicles VALUES (?,?,?,?,?,?)',id,name,plate,capacity,active,data);
  } else if(section==='locations') {
    const name=string(body.name,'Lugar');
    if(key) {
      if(!await tx.one('SELECT id FROM pickup_locations WHERE id=?',id)) fail('Punto no encontrado.',404);
      await tx.run('UPDATE pickup_locations SET name=?,active=? WHERE id=?',name,active,id);
    } else await tx.run('INSERT INTO pickup_locations VALUES (?,?,?)',id,name,active);
  } else if(section==='tariffs') {
    const activity=choice(body.activity,Object.keys(activities),'Actividad');
    const options=json(await tx.one('SELECT data FROM activities WHERE id=?',activity));
    const modality=choice(body.modality,Object.keys(options.schedules),'Modalidad');
    const river=activity==='PES'?choice(body.river,['Fuy','Enco'],'Río'):'';
    const pax=activity==='PES'?integer(body.pax,'Participantes',1,2):0;
    const adult=integer(body.adult,'Tarifa adulto o total',0,50000000);
    const minor=activity==='PES'?0:integer(body.minor,'Tarifa menor',0,50000000);
    const vat=integer(body.vat,'IVA',0,100);
    const found=await tx.one('SELECT id FROM activity_tariffs WHERE activity=? AND modality=? AND river=? AND pax=?',activity,modality,river,pax);
    if(found) await tx.run('UPDATE activity_tariffs SET adult=?,minor=?,vat=? WHERE id=?',adult,minor,vat,found.id);
    else await tx.run('INSERT INTO activity_tariffs VALUES (?,?,?,?,?,?,?,?)',id,activity,modality,river,pax,adult,minor,vat);
  } else if(section==='transport-tariffs') {
    const name=string(body.name,'Nombre de tarifa');
    const price=integer(body.price,'Precio',0),cost=integer(body.cost,'Costo',0);
    if(await tx.one('SELECT id FROM transport_tariffs WHERE name=? AND id<>?',name,id)) fail('Esa tarifa ya existe.');
    if(key) {
      if(!await tx.one('SELECT id FROM transport_tariffs WHERE id=?',id)) fail('Tarifa no encontrada.',404);
      await tx.run('UPDATE transport_tariffs SET name=?,price=?,cost=?,active=? WHERE id=?',name,price,cost,active,id);
    } else await tx.run('INSERT INTO transport_tariffs VALUES (?,?,?,?,?)',id,name,price,cost,active);
  } else if(section==='activities') {
    choice(key,Object.keys(activities),'Actividad');
    const max=key==='PES'?2:integer(body.max,'Máximo habitual',2,21);
    const min=integer(body.min,'Mínimo habitual',1,max);
    const boats=list(body.boats,'Embarcaciones',30).map(n=>integer(n,'Capacidad de embarcación',1,200));
    if(!boats.length) fail('Configura al menos una embarcación.');
    const schedules={};
    for(const mode of Object.keys(activities[key].schedules)) schedules[mode]=[...new Set(list(body.schedules?.[mode],'Horarios',20).map(time))];
    let previous=0;
    const bands=key==='PES'?[[2,1,0]]:list(body.bands,'Tramos de dotación',25).map(band=>{
      list(band,'Tramo',3);
      const limit=integer(band[0],'Límite del tramo',previous+1,21);
      previous=limit;
      return [limit,integer(band[1],'Guías',1,60),key==='RAF'?integer(band[2],'Seguridad',1,60):0];
    });
    if(bands.at(-1)?.[0]<max||!bands.length) fail('Los tramos deben cubrir el máximo habitual.');
    const ratios=key==='RAF'?[...new Set(list(body.ratios,'Proporciones',3).map(n=>integer(n,'Proporción',1,3)))]:[];
    if(key==='RAF'&&!ratios.length) fail('Configura proporciones de seguridad.');
    const data={max,min,boats,schedules,bands,ratios,duration:integer(body.duration,'Duración',15,1080),
      extraGuides:key==='PES'?0:integer(body.extraGuides??0,'Guías para excepción',0,60),
      extraSafety:key==='RAF'?integer(body.extraSafety??0,'Seguridad para excepción',0,60):0};
    const baseline=bands.find(([limit])=>limit>=max);
    if((data.extraGuides&&data.extraGuides<baseline[1])||(data.extraSafety&&data.extraSafety<baseline[2])) {
      fail('La dotación excepcional no puede reducir el mínimo del tramo superior.');
    }
    await tx.run('UPDATE activities SET data=? WHERE id=?',JSON.stringify(data),key);
    await tx.run("UPDATE trips SET status=CASE WHEN (SELECT COALESCE(SUM(pax),0) FROM reservations WHERE trip_id=trips.id AND cancelled=0)>? THEN 'review' ELSE 'pending' END, reviewed=NULL WHERE activity=? AND status NOT IN ('running','done','cancelled')",max,key);
  } else fail('Configuración desconocida.',404);
  await audit(tx,user,'Guardar '+section,id);
  return {ok:true};
}
export async function deleteStaff(tx,user,id) {
  allow(user,'admin');
  if(await tx.one('SELECT staff_id FROM trip_assignments WHERE staff_id=?',id)) fail('El trabajador tiene historial. Puedes desactivarlo.');
  await tx.run('DELETE FROM staff WHERE id=?',id);
  await audit(tx,user,'Eliminar trabajador',id);
  return {ok:true};
}
