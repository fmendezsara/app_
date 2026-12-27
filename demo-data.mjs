import {saveReservation,changeReservation,changeTrip} from './operations.mjs';
import {today,shift} from './domain.mjs';
export async function demoData(tx) {
  if(await tx.one('SELECT id FROM settings WHERE id=?','demo_seed')) {
    await tx.run('UPDATE users SET name=? WHERE id=? AND name=?','Host','demo-admin','Dirección General');
    await tx.run('UPDATE vehicles SET name=?,capacity=? WHERE id=? AND name=?','Transfer',17,'van','Van Río Fuy');
    await tx.run('UPDATE vehicles SET name=? WHERE id=? AND name=?','Jeep empresa','truck','Camioneta Enco');
    await tx.run('UPDATE trip_vehicles SET name=? WHERE vehicle_id=? AND name=?','Transfer','van','Van Río Fuy');
    await tx.run('UPDATE trip_vehicles SET name=? WHERE vehicle_id=? AND name=?','Jeep empresa','truck','Camioneta Enco');
    return;
  }
  const date=today();
  const admin={id:'demo-admin',role:'admin'};
  for(const [id,name,email,role] of [[admin.id,'Host','direccion@example.test','admin'],
    ['demo-leader','Trip Leader','lider@example.test','leader'],['demo-office','Administración','reservas@example.test','office']]) {
    await tx.run('INSERT INTO users VALUES (?,?,?,?,1,0,1,NULL)',id,name,email,role);
  }
  const names=['Diego','Hannah','Ignacio','Francisco','Jesu'];
  for(let i=0;i<names.length;i++) {
    const duties=i===4?['guia','fotografo']:['guia','seguridad'];
    await tx.run('INSERT INTO staff VALUES (?,?,1,?)','demo-staff-'+i,names[i],JSON.stringify({firstName:names[i],surname:'',duties,rates:{guia:32000,seguridad:24000,fotografo:22000},unavailable:[]}));
  }
  for(const [id,name,plate,capacity,cost] of [['van','Transfer','DEMO-01',17,18000],['truck','Jeep empresa','DEMO-02',5,12000]]) {
    await tx.run('INSERT INTO vehicles VALUES (?,?,?,?,1,?)',id,name,plate,capacity,JSON.stringify({cost,unavailable:[]}));
  }
  await tx.run('INSERT INTO pickup_locations VALUES (?,?,1)','plaza','Plaza de Choshuenco');
  for(const [id,river,pax,clp] of [['mf1','Fuy',1,160000],['mf2','Fuy',2,180000],['me1','Enco',1,200000],['me2','Enco',2,220000]]) {
    await tx.run("INSERT INTO activity_tariffs VALUES (?,'PES','morning',?,?,?,0,19)",id,river,pax,clp);
  }
  const sample=async(name,mail,day,time,activity,pax,extras={})=>saveReservation(tx,admin,{name,email:mail+'@example.test',
    phone:'982478188',activity,modality:activity==='PES'?'morning':'normal',river:'Fuy',day,time,pax,minors:0,origin:'Instagram',
    deposit:'50',method:'Transferencia',transport:{type:'agency'},...extras});
  const previous=await sample('Felipe Lagos','felipe',shift(date,-2),'10:30','RAF',5);
  const pastPlan={assignments:[{staffId:'demo-staff-0',role:'guia'},{staffId:'demo-staff-1',role:'seguridad'}],vehicles:['van'],notes:'Salida demostrativa.'};
  await changeTrip(tx,admin,previous.trip_id,'logistics',pastPlan);
  for(const status of ['confirmed','running','done']) await changeTrip(tx,admin,previous.trip_id,'status',{status});
  const raft=await sample('Camila Torres','camila',date,'10:30','RAF',4,{transport:{type:'pickup',locationId:'plaza',place:'Plaza de Choshuenco',address:'Frente al muelle',time:'10:00',pax:4}});
  await sample('Nicolás Vera','nicolas',date,'10:30','RAF',3,{origin:'Otro',customOrigin:'Alojamiento local'});
  await changeReservation(tx,admin,raft.id,'payment',{id:'d1595f09-a520-4102-b7ef-4c284149ac52',amount:76000,day:date,method:'Transferencia'});
  await changeTrip(tx,admin,raft.trip_id,'logistics',pastPlan);
  await sample('Valentina Soto','valentina',date,'15:00','FLO',6,{minors:2,origin:'Base'});
  await sample('Martín Silva','martin',shift(date,1),'08:00','PES',2,{origin:'Tour operador'});
  await sample('Antonia Ríos','antonia',shift(date,3),'15:00','RAF',12,{origin:'TikTok'});
  await tx.run('INSERT INTO settings VALUES (?,?)','demo_seed','true');
}
