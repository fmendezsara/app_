export const activities = {
  RAF: {name:'Rafting Río Fuy', min:2, max:21, boats:[7,7,7,7], duration:180, schedules:{normal:['10:30','15:00']}, bands:[[7,1,1],[12,2,1],[18,3,1],[21,4,2]], ratios:[1,2,3], extraGuides:0, extraSafety:0},
  FLO: {name:'Flotada familiar', min:2, max:21, boats:[7,7,7], duration:150, schedules:{normal:['10:30','15:00']}, bands:[[7,1,0],[14,2,0],[21,3,0]], ratios:[], extraGuides:0, extraSafety:0},
  PES: {name:'Pesca con mosca', min:1, max:2, boats:[2], duration:240, schedules:{full:['08:00'],morning:['08:00'],afternoon:['16:00']}, bands:[[2,1,0]], ratios:[], extraGuides:0, extraSafety:0},
};
export const origins = ['TikTok','Instagram','Facebook','Ads','Tour operador','Base','Promoción en terreno','Otro'];
export const methods = ['Transferencia','Efectivo','Tarjeta','Otro'];
export const roles = ['admin','leader','office'];
export const duties = ['guia','seguridad','fotografo'];
export const staffEngagements = ['team','freelance'];
export const matchResourceName=(a,b)=>a.localeCompare(b,'es-CL',{sensitivity:'accent'})===0;
export function vehicleRides(trips, assignedVehicles) {
  return trips.filter(t=>t.status==='done').flatMap(t=>assignedVehicles(t.id).map(v=>({
    tripId:t.id,vehicleId:v.vehicleId,name:v.name,plate:v.plate,capacity:v.capacity,cost:Number(v.cost??0),
    code:t.code,activity:t.activity,day:t.day,time:t.time,
  })));
}
export const states = {pending:'Por preparar',created:'En proceso',confirmed:'En proceso',running:'En proceso',done:'Finalizado',cancelled:'Cancelado',review:'Requiere revisión logística'};
export const transitions = {pending:['cancelled'],review:['cancelled'],created:['confirmed','cancelled'],confirmed:['running','cancelled'],running:['done','cancelled'],done:['cancelled'],cancelled:[]};
export class Problem extends Error {
  constructor(message, status = 422, fields) { super(message); this.status = status; this.fields=fields; }
}
export const fail = (message, status, fields) => { throw new Problem(message, status, fields); };
export const record = value => value && typeof value === 'object' && !Array.isArray(value) ? value : fail('Cuerpo inválido.');
export function string(value, label, max=120, optional=false) {
  if (value === undefined && optional) return '';
  if (typeof value !== 'string') fail(label + ' inválido.');
  const result = value.trim();
  if ((!optional && !result) || result.length > max) fail(label + ' inválido.');
  return result;
}
export function integer(value, label, min=0, max=100000000) {
  if (!Number.isSafeInteger(value) || value < min || value > max) fail(label + ': ingresa un entero entre ' + min + ' y ' + max + '.');
  return value;
}
export function choice(value, allowed, label) {
  if (!allowed.includes(value)) fail(label + ' inválido.');
  return value;
}
export function list(value, label, limit=100) {
  if (!Array.isArray(value) || value.length > limit) fail(label + ' inválido.');
  return value;
}
import phones from './vendor/libphonenumber-js/max.cjs'; // libphonenumber-js 1.12.31
const {parsePhoneNumberFromString,getCountries,getCountryCallingCode}=phones;
export const phoneCountries=getCountries().map(code=>[code,getCountryCallingCode(code)]);
export function contactPhone(value,country) {
  const raw=string(value,'Teléfono',64).replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim().replace(/^00/,'+');
  const international=raw.startsWith('+');
  const region=country||'CL';
  if(!international&&!getCountries().includes(region)) fail('Selecciona el país del teléfono.');
  const number=parsePhoneNumberFromString(raw,{defaultCountry:international?undefined:region,extract:false});
  if(!number?.isValid()||number.ext||(!international&&number.country!==region)) {
    fail('Revisa el número y el país. Puedes pegar el teléfono completo con el prefijo internacional, por ejemplo +54 9 11 2345 6789.');
  }
  return {phone:number.number,phoneCountry:number.country,display:number.country==='CL'?number.formatInternational().replace('+56 9','+569'):number.formatInternational()};
}
export function phone(value) {return contactPhone(value).display;}
export function email(value) {
  const clean = string(value,'Correo',190).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) fail('Correo inválido.');
  return clean;
}
export function day(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('Fecha inválida.');
  const parsed = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0,10) !== value) fail('Fecha inválida.');
  return value;
}
export function time(value) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) fail('Horario inválido.');
  return value;
}
export function today() {
  return new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Santiago', year:'numeric', month:'2-digit', day:'2-digit'}).format();
}
export function shift(date, days) {
  const result = new Date(date + 'T00:00:00Z');
  result.setUTCDate(result.getUTCDate()+days);
  return result.toISOString().slice(0,10);
}
export function requirements(activity, rules, pax, approved) {
  const band = rules.bands.find(([limit]) => limit >= pax);
  const exception = activity !== 'PES' && pax > rules.max;
  return {guides: exception ? rules.extraGuides : (band?.[1] ?? 0),
    safety: exception ? rules.extraSafety : (band?.[2] ?? 0),
    exception, needsReview: exception && (!approved || !rules.extraGuides || (activity === 'RAF' && !rules.extraSafety)),
    boats: rules.boats.reduce((sum, capacity) => sum+capacity,0)};
}
export function staffing(activity,rules,pax,assignments,approved) {
  const needed = requirements(activity,rules,pax,approved);
  const errors = [];
  const count = role => assignments.filter(a => a.role===role).length;
  const guides=count('guia'), safety=count('seguridad'), photo=count('fotografo');
  if (pax < rules.min) errors.push('El viaje necesita al menos ' + rules.min + ' pasajeros.');
  if (activity === 'PES' && (pax > 2 || guides !== 1)) errors.push('Pesca admite hasta 2 pasajeros y exactamente un guía.');
  if (needed.needsReview) errors.push('El Host debe configurar y autorizar la dotación excepcional.');
  if (guides < (activity==='FLO' ? Math.max(1,needed.guides) : needed.guides)) errors.push('Dotación insuficiente de guías.');
  if (safety < needed.safety) errors.push('Dotación insuficiente de seguridad.');
  if (activity === 'RAF' && (!safety || !rules.ratios.some(ratio => guides === ratio * safety))) errors.push('Proporción guías:seguridad fuera de las autorizadas.');
  if (activity !== 'RAF' && (safety || photo)) errors.push('Esta actividad no admite seguridad ni fotógrafo.');
  if (pax > needed.boats) errors.push('Capacidad de embarcaciones insuficiente.');
  if (new Set(assignments.map(x=>x.staffId)).size !== assignments.length) errors.push('Un trabajador solo puede cumplir una función por viaje.');
  return errors;
}
export function money(base, discount, rate) {
  const gross = Math.round(base*(100-discount)/100);
  const net = Math.round(gross*100/(100+rate));
  return {gross,net,vat:gross-net,vat_rate:rate};
}
export function overlaps(a,b) {
  const start = x => Date.parse(x.day+'T'+x.time+':00Z')/60000;
  return start(a) < start(b)+b.duration && start(b)<start(a)+a.duration;
}
