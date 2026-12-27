import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const read=name=>readFile(new URL('../public/'+name,import.meta.url),'utf8');
const [html,script]=await Promise.all([read('index.html'),read('fuy-web.js')]);

async function render(fetch,timeoutMs) {
  const root={innerHTML:'Cargando Fuy Aventura…'},nodes={'#app':root,'#dialog':{},'#notice':{}};
  await runInNewContext(script,{
    document:{querySelector:id=>nodes[id],addEventListener(){}},
    location:{pathname:'/',search:''},
    addEventListener(){},
    setInterval(){},
    setTimeout:(handler,ms)=>setTimeout(handler,timeoutMs??ms),
    clearTimeout,AbortController,fetch,URLSearchParams,
  });
  return root.innerHTML;
}

test('la portada carga el acceso desde un JavaScript sin imports del navegador',async()=>{
  assert.match(html,/<script src="\/fuy-web\.js\?v=0\.3\.6" defer><\/script>/);
  assert(!/^import\s/m.test(script));
  const markup=await render(async path=>{
    assert.equal(path,'/api/auth/session');
    return Response.json({user:null,demo:false,date:'2026-12-03'});
  });
  assert.match(markup,/Iniciar sesión/);
  assert.match(markup,/Correo electrónico/);
});

test('una respuesta HTML del servidor muestra un error visible',async()=>{
  const markup=await render(async()=>new Response('<h1>503</h1>',{status:503}));
  assert.match(markup,/No se pudo cargar Fuy Aventura/);
  assert.match(markup,/HTTP 503/);
});

test('una sesión sin respuesta deja de cargar y muestra cómo reintentar',async()=>{
  const markup=await render((path,{signal})=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
  }),10);
  assert.match(markup,/El servidor tardó demasiado/);
  assert.match(markup,/Volver a intentar/);
});
