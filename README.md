# Fuy Aventura

Sistema de gestión para reservas, salidas, logística, personal y finanzas. Incluye una demostración local con datos ficticios y una configuración independiente de producción para Hostinger.

## Abrir la demostración

En Windows, extrae el ZIP en una carpeta y abre `Abrir-Fuy-Aventura.cmd` con doble clic. Copia la dirección que aparezca después de **demostración en** y deja abierta la ventana del lanzador. El puerto habitual es 3000. Si está ocupado, la demostración mostrará otro puerto.

También puedes iniciar la aplicación desde una terminal:

1. Descomprime el ZIP en una carpeta.
2. Abre una terminal allí con Node.js 24 actualizado disponible.
3. Ejecuta:

   ```sh
   node scripts/demo.mjs
   ```

4. Visita la dirección de la demostración y elige **Administración**, **Trip Leader** o **Host**. El selector superior permite cambiar de perfil.

La demostración usa SQLite y conserva los datos en `local/demo.sqlite`. Se puede seleccionar otro archivo mediante `DEMO_DB`. El servidor de demostración escucha en la interfaz de loopback. La configuración publicada exige una base MySQL propia, un inicio de sesión real y un origen HTTPS. Usa la demostración exclusivamente con datos ficticios.

### Recorrido de prueba

- En **Administración**, crea una reserva de rafting. Selecciona **Otro** como origen y registra una recogida si quieres probar transporte. El estado de abono describe el objetivo y la acción **Abono** registra dinero recibido.
- En **Calendario**, abre la salida. Las reservas se agrupan por fecha, hora, actividad, modalidad y, para pesca, río.
- Como **Trip Leader**, abre **Viajes → Preparar logística**. Puedes asignar un guía freelance por nombre, seleccionar Transfer de 17 cupos o Jeep empresa y agregar otro vehículo de forma manual. Revisa las recogidas y guarda la logística. En la demostración, una salida de rafting de dos a siete pasajeros requiere un guía y una persona de seguridad.
- Una salida preparada queda **En proceso** y pasa a **Finalizado** cuando termina su fecha en Chile. Al finalizar se genera una bajada por cada trabajador asignado.
- Consulta **Finanzas → Vehículos** para ver los vehículos asignados a las salidas realizadas y su costo guardado. Confirma los cupos y el costo habitual del Jeep en **Configuración → Vehículos** antes de usarlo para recogidas en producción.
- Como **Host**, abre **Configuración → Guías** para editar nombres o agregar guías del equipo o freelance. En **Finanzas → Liquidaciones**, selecciona la fecha de la semana de la salida y autoriza las bajadas antes de marcarlas pagadas.

## Estructura técnica

| Carpeta o archivo | Responsabilidad |
|---|---|
| `public/` | Interfaz responsive en HTML, CSS y módulos JavaScript. Páginas, formularios, calendario y gráficos. |
| `index.js` | Entrada de Express para Hostinger. Sirve la interfaz y la API desde el mismo origen. |
| `src/` | Reglas de negocio, sesiones, autorizaciones, consultas, exportación XLSX y configuración. |
| `db/001.sql` | Esquema relacional y claves foráneas. El ejecutor adapta índices y motor según la base. |
| `scripts/` | Arranque local y migración para MySQL/MariaDB. |
| `tests/` | Pruebas de API, persistencia y Playwright para escritorio y móvil. |

Se usaron JavaScript sin dependencias en la interfaz y consultas parametrizadas con mysql2 en producción. La demostración conserva las mismas reglas y endpoints usando Node.js y SQLite sin instalar paquetes. Los movimientos con varios registros se ejecutan en transacciones. La base utiliza claves únicas para la agrupación y un identificador de solicitud para reintentos de creación desde la interfaz.

### Reglas que debe confirmar Dirección

- Los horarios editables, las duraciones, los cupos por embarcación y las bandas de flotada vienen preconfigurados. Confirma su correspondencia con la operación real. Los perfiles de prueba usan personal, patentes y valores ficticios. El catálogo de producción incluye los cinco nombres iniciales como inactivos, para completar sus funciones antes de asignarlos.
- Las tarifas de pesca dependen de río, modalidad y número de participantes. Los importes del encargo aparecen como referencia al crear tarifas. En la demostración corresponden a la modalidad de medio día de mañana. La producción empieza con las tarifas iniciales de rafting y flotada. Una reserva sin tarifa queda identificada como tal hasta configurar la condición correspondiente y guardar de nuevo la reserva.
- Los costos de vehículos corresponden a su uso operativo habitual. Registra el costo incremental de una recogida como un solo traslado compartido por sus reservas. La validación de cupos vehiculares usa los pasajeros que requieren recogida, y la programación vehicular comienza en la primera recogida.
- El Trip Leader tiene acceso a operaciones del mes actual y futuras, y a reservas del día y futuras. El Host puede habilitar el historial y la edición de reservas por cuenta.
- Las ventas reservadas y el dinero recibido se consultan por separado. Se conservan la tarifa, el descuento y el IVA de cada reserva. El IVA débito y el crédito fiscal registrado se muestran en indicadores separados.

## Verificación

```sh
node --test tests/flow.test.mjs
```

En un entorno con instalación de paquetes y acceso a un navegador:

```sh
npm install
npx playwright install chromium
npm run test:browser
```

La prueba de MySQL se habilita con `FUY_TEST_MYSQL=1` y las variables de conexión. Usa una base exclusiva de prueba cuyo nombre contenga `fuy` y `test`, como `fuy_test`. La prueba crea registros ficticios y verifica su lectura desde otra conexión.

En el entorno de entrega se ejecutaron las pruebas de negocio sobre la API y SQLite y la comprobación de sintaxis. El acceso de navegador fue bloqueado por la aprobación del origen local. Quedaron pendientes Playwright, MySQL/MariaDB, entrega SMTP y aceptación en Hostinger. El archivo HTML de referencia no venía con el encargo y el diseño visual es provisional.

## Publicación

Consulta [HOSTINGER.md](HOSTINGER.md) para crear la aplicación, configurar el subdominio, migrar MySQL, activar HTTPS, crear la cuenta de Host y verificar el flujo completo.
