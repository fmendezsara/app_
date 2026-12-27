import {randomUUID} from 'node:crypto';
import {allow,audit,reservations,trips} from './operations.mjs';
import {day,shift,today,fail,string,integer,record,list,choice,vehicleRides} from './domain.mjs';

const sum=(items,field)=>items.reduce((total,item)=>total+Number(item[field]??0),0);
const ratio=(a,b)=>b?a/b:0;
function groups(rows,key,fn) {
  const buckets=new Map();
  for(const row of rows) {
    const value=key(row);
    if(!buckets.has(value)) buckets.set(value,[]);
    buckets.get(value).push(row);
  }
  return Array.from(buckets,([label,items])=>({label,...fn(items)}));
}
export function monday(date) {
  return shift(date,-((new Date(date+'T00:00:00Z').getUTCDay()+6)%7));
}
export async function finance(tx,user,filters={}) {
  allow(user,'admin');
  const live=await trips(tx,user,filters);
  const {status,...reservationFilters}=filters;
  const sales=(await reservations(tx,user,reservationFilters)).filter(r=>!r.cancelled);
  const tripsById=new Map(live.map(t=>[t.id,t]));
  const valid=live.filter(t=>t.status!=='cancelled');
  const validIds=new Set(valid.map(t=>t.id));
  const activeSales=sales.filter(r=>validIds.has(r.trip_id));
  const priced=activeSales.filter(r=>r.gross!==null);
  const serviceRows=await tx.rows('SELECT * FROM transport_services ORDER BY name');
  const links=await tx.rows('SELECT * FROM service_reservations');
  const services=serviceRows.filter(v=>validIds.has(v.trip_id)).map(v=>({...v,reservations:links.filter(l=>l.service_id===v.id).map(l=>l.reservation_id)}));
  const costs=(await tx.rows('SELECT * FROM operating_costs ORDER BY name')).filter(v=>validIds.has(v.trip_id));
  const labor=(await tx.rows('SELECT * FROM settlement_items')).filter(v=>validIds.has(v.trip_id));
  const fleet=(await tx.rows('SELECT * FROM trip_vehicles')).filter(v=>validIds.has(v.trip_id));
  const rides=vehicleRides(valid,id=>fleet.filter(v=>v.trip_id===id).map(v=>({...v,vehicleId:v.vehicle_id})));
  const perTrip=valid.map(t=>{
    const rs=activeSales.filter(r=>r.trip_id===t.id);
    const extra=services.filter(v=>v.trip_id===t.id);
    const other=costs.filter(v=>v.trip_id===t.id);
    const wages=labor.filter(v=>v.trip_id===t.id);
    const vehicles=fleet.filter(v=>v.trip_id===t.id);
    const opex=sum(vehicles,'cost')+sum(extra,'cost')+other.reduce((s,v)=>s+v.gross-(v.recoverable?v.vat:0),0)+sum(wages,'amount');
    const net=sum(rs,'net');
    const transportRevenue=sum(extra,'revenue');
    return {id:t.id,code:t.code,activity:t.activity,day:t.day,time:t.time,status:t.status,pax:t.pax,occupancy:ratio(t.pax,t.usualMax),
      gross:sum(rs,'gross'),net,vat:sum(rs,'vat'),transportRevenue,opex,profit:net+transportRevenue-opex,unpriced:rs.filter(r=>r.gross===null).length};
  });
  const gross=sum(perTrip,'gross'),net=sum(perTrip,'net'),vat=sum(perTrip,'vat'),opex=sum(perTrip,'opex'),profit=sum(perTrip,'profit');
  const pax=sum(perTrip,'pax'),grossTransport=sum(services,'revenue');
  const start=monday(filters.week?day(filters.week):today()), end=shift(start,6);
  const settlements=(await tx.rows('SELECT s.*,t.code,t.day,t.time,t.activity,t.status FROM settlement_items s JOIN trips t ON t.id=s.trip_id WHERE t.day>=? AND t.day<=? ORDER BY t.day,t.time,s.name',start,end))
    .filter(s=>(s.status!=='cancelled'||s.state==='paid')&&(!filters.from||s.day>=filters.from)&&(!filters.to||s.day<=filters.to)&&(!filters.activity||s.activity===filters.activity)&&(!filters.time||s.time===filters.time));
  const byStaff=groups(settlements,r=>r.staff_id,items=>({name:items[0].name,rides:items.length,total:sum(items,'amount'),
    paid:sum(items.filter(x=>x.state==='paid'),'amount'),pending:sum(items.filter(x=>x.state!=='paid'),'amount')}));
  const origins=groups(activeSales,r=>r.origin,items=>({reservations:items.length,pax:sum(items,'pax'),gross:sum(items,'gross'),
    share:ratio(items.length,activeSales.length),ticket:ratio(sum(items,'gross'),items.filter(r=>r.gross!==null).length),
    discount:ratio(sum(items,'discount'),items.length)/100}));
  const hours=groups(perTrip,r=>r.time,items=>({trips:items.length,pax:sum(items,'pax'),profit:sum(items,'profit'),
    occupancy:ratio(sum(items,'occupancy'),items.length),costPerPax:ratio(sum(items,'opex'),sum(items,'pax'))}));
  return {totals:{gross,net,vat,opex,profit,margin:ratio(profit,net+grossTransport),pax,done:valid.filter(t=>t.status==='done').length,
    trips:live.length,cancelled:live.length-valid.length,ticket:ratio(gross,priced.length),discount:ratio(sum(activeSales,'discount'),activeSales.length)/100,
    costPerPax:ratio(opex,pax),occupancy:ratio(sum(perTrip,'occupancy'),perTrip.length),unpriced:activeSales.length-priced.length,credit:sum(costs.filter(x=>x.recoverable),'vat'),
    missingRates:labor.filter(x=>x.amount===null).length},week:{start,end},settlements,byStaff,origins,hours,perTrip,costs,services,vehicleRides:rides,
    transport:{pickups:valid.filter(t=>t.status==='done').reduce((s,t)=>s+t.picks.length,0),pax:valid.filter(t=>t.status==='done').reduce((s,t)=>s+sum(t.picks,'pax'),0),
      gross:grossTransport,opex:sum(services,'cost'),profit:grossTransport-sum(services,'cost')},tripChoices:[...tripsById.values()].filter(t=>t.status!=='cancelled')};
}
export async function financeChange(tx,user,section,id,body) {
  allow(user,'admin');
  body=record(body);
  if(section==='settlements') {
    const staffId=string(body.staffId,'Trabajador');
    const item=await tx.one('SELECT * FROM settlement_items WHERE trip_id=? AND staff_id=?',id,staffId);
    if((await tx.one('SELECT status FROM trips WHERE id=?',id))?.status==='cancelled') fail('Viaje cancelado.');
    if(!item) fail('Bajada no encontrada.',404);
    const state=choice(body.state,['pending','approved','paid'],'Estado de pago');
    const allowed={pending:['pending','approved'],approved:['approved','paid'],paid:['paid']};
    if(!allowed[item.state].includes(state)) fail('Revisa y autoriza la bajada antes de pagar.');
    const amount=item.state==='pending'?integer(body.amount??item.amount,'Tarifa aplicada',0):item.amount;
    await tx.run('UPDATE settlement_items SET amount=?,state=? WHERE trip_id=? AND staff_id=?',amount,state,id,staffId);
    await audit(tx,user,'Liquidación '+state,id+'/'+staffId);
    return {ok:true};
  }
  if(section==='costs') {
    const tripId=string(body.tripId,'Viaje');
    if(!await tx.one('SELECT id FROM trips WHERE id=?',tripId)) fail('Viaje no encontrado.',404);
    const gross=integer(body.gross,'Costo bruto',1);
    const vat=integer(body.vat??0,'IVA del costo',0,gross);
    const recoverable=body.recoverable===true?1:0;
    const name=string(body.name,'Concepto');
    const key=string(body.id,'Identificador de costo',36);
    const existing=await tx.one('SELECT * FROM operating_costs WHERE id=?',key);
    if(existing) {
      if(existing.trip_id===tripId&&existing.name===name&&existing.gross===gross&&existing.vat===vat&&existing.recoverable===recoverable) return {ok:true};
      fail('Identificador de costo ya utilizado.',409);
    }
    await tx.run('INSERT INTO operating_costs VALUES (?,?,?,?,?,?)',key,tripId,name,gross,vat,recoverable);
    await audit(tx,user,'Registrar costo',key);
    return {ok:true};
  }
  if(section==='transport') {
    if(body.remove===true) {
      await tx.run('DELETE FROM service_reservations WHERE service_id=?',id);
      await tx.run('DELETE FROM transport_services WHERE id=?',id);
      await audit(tx,user,'Retirar traslado especial',id);
      return {ok:true};
    }
    const tripId=string(body.tripId,'Viaje');
    const trip=await tx.one('SELECT status FROM trips WHERE id=?',tripId);
    if(!trip||trip.status==='cancelled') fail('Viaje activo no encontrado.',404);
    const vehicleId=string(body.vehicleId,'Vehículo');
    const selected=await tx.one('SELECT * FROM trip_vehicles WHERE trip_id=? AND vehicle_id=?',tripId,vehicleId);
    if(!selected) fail('Asigna primero el vehículo al viaje.');
    const name=string(body.name,'Traslado especial');
    const ids=[...new Set(list(body.reservations,'Recogidas',100).map(r=>string(r,'Reserva')))];
    if(!ids.length) fail('Selecciona al menos una reserva.');
    const cost=integer(body.cost,'Costo de recogida',0),revenue=integer(body.revenue,'Ingreso de recogida',0);
    const existing=id?await tx.one('SELECT * FROM transport_services WHERE id=?',id):null;
    if(id&&(!existing||existing.trip_id!==tripId)) fail('Traslado no encontrado.',404);
    const key=id||randomUUID();
    if(await tx.one('SELECT id FROM transport_services WHERE trip_id=? AND name=? AND id<>?',tripId,name,key)) fail('Este traslado ya existe para el viaje.');
    let passengers=0;
    for(const reservation of ids) {
      const row=await tx.one('SELECT * FROM reservations WHERE id=? AND trip_id=? AND cancelled=0',reservation,tripId);
      const pickup=row&&JSON.parse(row.data).pickup;
      if(!pickup) fail('Las reservas deben corresponder a recogidas del viaje.');
      const linked=await tx.one('SELECT service_id FROM service_reservations WHERE reservation_id=?',reservation);
      if(linked&&linked.service_id!==key) fail('Una recogida ya pertenece a otro traslado.');
      passengers+=pickup.pax;
    }
    if(passengers>selected.capacity) fail('El vehículo no tiene cupos suficientes.');
    if(existing) {
      await tx.run('UPDATE transport_services SET vehicle_id=?,name=?,cost=?,revenue=? WHERE id=?',vehicleId,name,cost,revenue,key);
      await tx.run('DELETE FROM service_reservations WHERE service_id=?',key);
    } else await tx.run('INSERT INTO transport_services VALUES (?,?,?,?,?,?)',key,tripId,vehicleId,name,cost,revenue);
    for(const reservation of ids) await tx.run('INSERT INTO service_reservations VALUES (?,?)',key,reservation);
    await audit(tx,user,'Registrar traslado especial',key);
    return {ok:true};
  }
  fail('Sección financiera desconocida.',404);
}
