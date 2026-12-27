export const browserBody=source=>source.replace(/^import .*;\r?\n/gm,'').replace(/^export /gm,'');

export function browserModule(source,bindings='') {
  const names=[...source.matchAll(/^export (?:async )?(?:const|class|function) (\w+)/gm)].map(m=>m[1]);
  return '(()=>{\n'+bindings+'\n'+browserBody(source)+'\nreturn {'+names.join(',')+'};\n})()';
}

export function uiBindings(source) {
  const bindings=source.match(/^import \{([^}]+)\} from '\.\/ui\.mjs';$/m)?.[1];
  if(!bindings) throw Error('Falta la importación de la interfaz.');
  return 'const {'+bindings.replace(/\s+as\s+/g,':')+'}=ui;';
}
