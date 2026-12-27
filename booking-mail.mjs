import {fail,today} from './domain.mjs';

export async function deliverBooking(repo,config,user,id,retry=false) {
  const payload=await repo.write(async tx=>{
    const row=await tx.one('SELECT m.*,r.cancelled,t.day FROM booking_mail m JOIN reservations r ON r.id=m.reservation_id JOIN trips t ON t.id=r.trip_id WHERE m.reservation_id=?',id);
    if(!row||row.cancelled||(user.role==='leader'&&!user.historical&&row.day<today())) fail('Reserva no disponible.',404);
    const interrupted=/^s[0-9]{13}$/.test(row.state)&&Date.now()-Number(row.state.slice(1))>300000;
    if(row.state!=='pending'&&!(retry&&(row.state==='failed'||interrupted))) return null;
    await tx.run('UPDATE booking_mail SET state=? WHERE reservation_id=?','s'+Date.now(),id);
    return JSON.parse(row.payload);
  });
  if(!payload) return {};
  let state='sent';
  const {to,name,activity,day,time,code}=payload;
  const message={to,subject:'Reserva confirmada '+code,text:'Hola '+name+', tu reserva '+code+' para '+activity+' está confirmada para el '+day+(time?' a las '+time:'')+'.'};
  try {
    if(config.sendBooking) await config.sendBooking(message);
    else if(config.demo) state='demo';
    else {
      const {SMTP_HOST,SMTP_PORT,SMTP_USER,SMTP_PASSWORD,MAIL_FROM}=config.env;
      if(!SMTP_HOST||!SMTP_USER||!SMTP_PASSWORD||!MAIL_FROM) throw new Error('SMTP');
      const {default:mailer}=await import('nodemailer');
      const port=Number(SMTP_PORT||465);
      await mailer.createTransport({host:SMTP_HOST,port,secure:port===465,requireTLS:port!==465,auth:{user:SMTP_USER,pass:SMTP_PASSWORD},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000}).sendMail({...message,from:MAIL_FROM,messageId:'<'+id+'@'+new URL(config.origin).hostname+'>'});
    }
  } catch {state='failed';}
  await repo.write(tx=>tx.run('UPDATE booking_mail SET state=? WHERE reservation_id=?',state,id));
  return {mailState:state,message:state==='failed'?'Reserva guardada. Reintenta el correo desde la ficha.':state==='demo'?'Reserva guardada en demostración.':'Confirmación enviada.'};
}
