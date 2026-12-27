import {allow,reservations,trips,readTrip} from './operations.mjs';
import {meta} from './settings.mjs';
import {finance} from './finance.mjs';
import {states,fail,activities} from './domain.mjs';
import {workbook} from './xlsx.mjs';

const standard=[['Código','code'],['Fecha','day','date'],['Horario','time'],['Actividad','activity'],['Estado','status'],['Pasajeros','pax']];
const cash=(label,key)=>[label,key,'clp'];
const pct=(label,key)=>[label,key,'percent'];
const normalized=rows=>rows.map(r=>({...r,activity:activities[r.activity]?.name??r.activity,status:states[r.status]??r.status}));
export async function exportWorkbook(tx,user,key,filters) {
  let rows, columns;
  if(key==='reservas') {
    rows=(await reservations(tx,user,filters)).map(r=>({...r,discount:r.discount/100,status:r.cancelled?'Cancelada':'Activa'}));
    columns=[...standard,['Cliente','name'],['Correo','email'],['Teléfono','phone'],['Origen','origin'],['Transporte','transport']];
    if(user.role!=='leader') columns.push(pct('Descuento','discount'),cash('Total','gross'),cash('Abonado','paid'),cash('Saldo','balance'));
    if(user.role==='admin') columns.push(cash('Neto','net'),cash('IVA','vat'));
    rows=normalized(rows);
  } else if(['viajes','logistica','recogidas'].includes(key)) {
    const data=await trips(tx,user,filters);
    if(key==='recogidas') {
      allow(user,'admin','leader');
      columns=[...standard,['Titular','client'],['Teléfono','phone'],['Lugar','place'],['Referencia','address'],['Hora recogida','pickupTime'],['Observaciones','notes']];
      rows=normalized(data.flatMap(t=>t.picks.map(p=>({...t,...p,client:p.name,time:t.time,pickupTime:p.time}))));
    } else {
      columns=[...standard,['Reservas','reservationCount']];
      if(key==='logistica') {
        allow(user,'admin','leader');
        columns.push(['Guías','guides'],['Seguridad','safety'],['Fotógrafo','photo'],['Vehículos','fleet'],['Recogidas','pickups'],['Observaciones','notes'],['Titulares','clients']);
      }
      rows=normalized(await Promise.all(data.map(async t=>{
        const role=d=>t.assignments.filter(a=>a.role===d).map(a=>a.name).join(', ');
        const detail=key==='logistica'?await readTrip(tx,user,t.id):null;
        return {...t,guides:role('guia'),safety:role('seguridad'),photo:role('fotografo'),fleet:t.vehicles.map(v=>v.plate).join(', '),
          pickups:t.picks.map(p=>p.place+' '+p.time).join(', '),clients:detail?.reservations.map(r=>r.name).join(', ')};
      })));
    }
  } else if(['personal','vehiculos'].includes(key)) {
    allow(user,'admin');
    const catalog=await meta(tx,user);
    if(key==='personal') {
      columns=[['Nombre','name'],['Funciones','roles'],['Estado','status'],['Fechas no disponibles','dates']];
      rows=catalog.staff.map(r=>({...r,roles:r.duties.join(', '),dates:r.unavailable.join(', '),status:r.active?'Activo':'Inactivo'}));
    } else {
      columns=[['Nombre','name'],['Patente','plate'],['Capacidad','capacity'],['Estado','status'],cash('Costo habitual','cost')];
      rows=catalog.vehicles.map(r=>({...r,status:r.active?'Activo':'Inactivo'}));
    }
  } else {
    allow(user,'admin');
    const data=await finance(tx,user,filters);
    if(key==='finanzas') {
      columns=[...standard,cash('Ventas brutas','gross'),cash('Neto','net'),cash('IVA','vat'),cash('Costos','opex'),cash('Utilidad','profit'),pct('Ocupación','occupancy')];
      rows=normalized(data.perTrip);
    } else if(key==='liquidaciones') {
      columns=[['Trabajador','name'],...standard.filter(c=>c[1]!=='pax'),['Función','role'],cash('Pago','amount'),['Estado de pago','state']];
      rows=normalized(data.settlements);
    } else if(key==='kpi') {
      columns=[['Canal','label'],['Reservas','reservations'],['Pasajeros','pax'],cash('Ventas','gross'),cash('Ticket','ticket'),pct('Participación','share'),pct('Descuento promedio','discount')];
      rows=data.origins;
    } else fail('Exportación desconocida.',404);
  }
  return workbook(key,columns,rows);
}
