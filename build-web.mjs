import {readFile,writeFile} from 'node:fs/promises';
import {Script} from 'node:vm';
import {browserBody,browserModule,uiBindings} from './browser-bundle.mjs';

const read=name=>readFile(new URL('../public/'+name+'.mjs',import.meta.url),'utf8');
const [ui,forms,pages,app]=await Promise.all(['ui','forms','pages','app'].map(read));
const script='(async()=>{\n'+
  'const ui='+browserModule(ui)+';\n'+
  'const forms='+browserModule(forms,uiBindings(forms))+';\n'+
  'const pages='+browserModule(pages,uiBindings(pages))+';\n'+
  'const {reservationModal,tripModal,recordPayment,settingsModal,financeModal}=forms;\nconst {settingsPage,financePage}=pages;\n'+
  browserBody(app)+'\n})();\n';
new Script(script,{filename:'fuy-web.js'});
await writeFile(new URL('../public/fuy-web.js',import.meta.url),script);
