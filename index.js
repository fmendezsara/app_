// Hostinger carga este archivo con require(). El servidor ESM se inicia por importación dinámica.
import('./src/server.mjs').catch(error=>{
  const code=error.code?error.code+' · ':'';
  process.stderr.write('Fuy Aventura · error de arranque · '+code+error.message+'\n',()=>process.exit(1));
});
