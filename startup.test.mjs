import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('la entrada de Hostinger acepta require() y ejecuta la inicialización de la app',()=>{
  const cwd=fileURLToPath(new URL('../',import.meta.url));
  const result=spawnSync(process.execPath,['--no-require-module','-e',
    "require('./index.js'); console.log('Entrada cargada');"],{
    cwd,encoding:'utf8',timeout:5000,
    env:{...process.env,APP_ORIGIN:'https://example.test',DB_USER:'',DB_NAME:'',DB_PASSWORD:''},
  });
  assert.ifError(result.error);
  assert.match(result.stdout,/Entrada cargada/);
  assert.equal(result.status,1);
  assert.match(result.stderr,/Variable de base de datos requerida: DB_USER/);
});
