import {escape as e,action,heading,panel,table,stat,chart,download,field,select,clp,number,percent,formatDate,roles,staffTypes,duties,modes,activityNames,stateBadge,activityBadge} from './ui.mjs';

const settlementStates={pending:'Pendiente',approved:'Autorizado',paid:'Pagado'};
const active=row=>row.active?'Activo':'Inactivo';
const edit=(id,key)=>action('Editar',id,'settings-'+key);
export function settingsPage({state}) {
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
export function financePage({state},query) {
  const report=state.page==='reportes', key=report?state.reportTab:state.financeTab;
  const tabs=report?{canales:'Canales',operacion:'Operaciones',liquidaciones:'Liquidaciones',transporte:'Transporte'}:
    {panel:'Panel financiero',vehiculos:'Vehículos',liquidaciones:'Liquidaciones',transporte:'Transporte'};
  const bars='<div class="filters">'+Object.entries(tabs).map(([id,title])=>action(title,id,report?'report-tab':'finance-tab',id===key?'primary':'')).join('')+'</div>';
  const data=state.data;
  const contents={panel:finances,vehiculos:fleetFinances,liquidaciones:settlements,transporte:transport,canales:channels,operacion:operation};
  return heading(report?'Reportes':'Finanzas',report?'Indicadores comerciales y operativos.':'Ventas, IVA, costos y liquidaciones semanales.')+
    bars+filters(state)+contents[key](data,query);
}
