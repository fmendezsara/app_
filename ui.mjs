export const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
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
export const icon=(key)=>'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(symbols[key]||'')+'</svg>';
export const clp=value=>value===null||value===undefined?'—':new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(value);
export const number=value=>new Intl.NumberFormat('es-CL',{maximumFractionDigits:1}).format(value);
export const percent=value=>new Intl.NumberFormat('es-CL',{style:'percent',maximumFractionDigits:1}).format(value);
export const formatDate=(value,options={day:'numeric',month:'short'})=>new Intl.DateTimeFormat('es-CL',{...options,timeZone:'America/Santiago'}).format(new Date(value+'T12:00:00Z'));
export const states={pending:'Por preparar',created:'En proceso',confirmed:'En proceso',running:'En proceso',done:'Finalizado',cancelled:'Cancelado',review:'Requiere revisión logística'};
export const roles={admin:'Host',leader:'Trip Leader',office:'Administración'};
export const staffTypes={team:'Equipo',freelance:'Freelance'};
export const duties={guia:'Guía',seguridad:'Seguridad',fotografo:'Fotógrafo'};
export const modes={normal:'Regular',full:'Full Day',morning:'Medio día mañana',afternoon:'Medio día tarde'};
export const activityNames={RAF:'Rafting Río Fuy',FLO:'Flotada familiar',PES:'Pesca con mosca'};
export const stateBadge=state=>'<span class="badge '+escape(state)+'">'+escape(states[state]||state)+'</span>';
export const activityBadge=activity=>'<span class="badge '+escape(activity.toLowerCase())+'">'+escape(activityNames[activity]||activity)+'</span>';
export const action=(label,id='',key='',style='')=>'<button class="btn '+style+'" type="button" data-action="'+escape(key)+'" data-id="'+escape(id)+'">'+escape(label)+'</button>';
export const empty=(message='No hay registros para este período.')=>'<p class="empty">'+escape(message)+'</p>';
export const panel=(title,body,right='')=>'<section class="panel"><div class="section-head"><h2>'+escape(title)+'</h2>'+right+'</div>'+body+'</section>';
export const heading=(title,body='',buttons='')=>'<header class="heading"><div><h1>'+escape(title)+'</h1>'+(body?'<p>'+escape(body)+'</p>':'')+'</div><div class="actions">'+buttons+'</div></header>';
export const table=(columns,rows)=>rows.length?'<div class="scroll"><table><thead><tr>'+columns.map(t=>'<th scope="col">'+escape(t)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':empty();
export const content=body=>'<div class="content">'+body+'</div>';
export const stat=(label,value,glyph='graph')=>'<article class="stat"><span class="glyph">'+icon(glyph)+'</span><span class="value">'+escape(value)+'</span><span class="label">'+escape(label)+'</span></article>';
export const options=(pairs,chosen)=>pairs.map(([id,label])=>'<option value="'+escape(id)+'"'+(String(id)===String(chosen)?' selected':'')+'>'+escape(label)+'</option>').join('');
export const choices=items=>items.map(item=>[item,item]);
export const select=(name,label,pairs,chosen,attrs='')=>'<label>'+escape(label)+'<select name="'+name+'" '+attrs+'>'+options(pairs,chosen)+'</select></label>';
export const field=(name,label,value='',type='text',attrs='required')=>'<label>'+escape(label)+'<input name="'+name+'" type="'+type+'" value="'+escape(value)+'" '+attrs+'></label>';
export const textArea=(name,label,value='')=>'<label>'+escape(label)+'<textarea name="'+name+'" maxlength="1000">'+escape(value)+'</textarea></label>';
export const check=(name,label,checked=false,value='1')=>'<label class="checkbox"><input type="checkbox" name="'+name+'" value="'+escape(value)+'"'+(checked?' checked':'')+'>'+escape(label)+'</label>';
export const grid=body=>'<div class="grid">'+body+'</div>';
export const fieldset=(title,body)=>'<fieldset class="fieldset"><legend>'+escape(title)+'</legend>'+body+'</fieldset>';
export const chart=(rows,formatter=number)=>{
  if(!rows.length) return empty();
  const max=Math.max(...rows.map(([,value])=>Math.abs(value)),1);
  return content(rows.map(([title,value])=>'<div class="bar-row"><span>'+escape(title)+'</span><div class="chart-track" aria-hidden="true"><div class="bar-fill" style="width:'+Math.abs(value)/max*100+'%"></div></div><strong>'+escape(formatter(value))+'</strong></div>').join(''));
};
export const download=(key,query)=>'<a class="btn" href="/api/export/'+key+(query?'?'+escape(query):'')+'">'+icon('down')+' Excel</a>';
