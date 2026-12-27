# Publicación de Fuy Aventura en Hostinger

Hostinger documenta aplicaciones Node.js de servidor en Business/Unlimited, con Express y Node.js 24, y conexión interna a MySQL/MariaDB mediante `127.0.0.1`. La disponibilidad en la cuenta contratada se comprueba en hPanel. `app.fuyaventura.cl` es el subdominio propuesto. [Aplicaciones Node.js](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/) · [Conexión a MySQL](https://www.hostinger.com/support/connecting-a-hostinger-mysql-database-to-a-node-js-application/)

## Crear y publicar

1. En hPanel abre **Sitios web → Añadir sitio web** en el plan de Fuy Aventura. Elige **Node.js Web App** y selecciona **Upload your files** o conecta un repositorio privado. El archivo ZIP entregado contiene `package.json` e `index.js` en la raíz. En la revisión selecciona **Express**, **Node.js 24.x**, **npm**, directorio raíz del proyecto, entrada **index.js** y compilación **None** si se muestra esa opción. La misma aplicación entrega la interfaz y la API. El servidor usa el puerto asignado por Hostinger. [Configuración de Node.js](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)
2. Asigna `app.fuyaventura.cl` al crear la aplicación o usa **Connect domain** desde el sitio desplegado. Si el DNS se administra fuera de Hostinger, añade el registro indicado por el asistente para el nombre `app`. Conserva los registros del dominio principal y de los demás servicios. Cuando el estado del certificado esté activo, habilita la redirección a HTTPS y verifica el certificado del subdominio. [Conectar dominio y SSL](https://www.hostinger.com/support/how-to-connect-a-custom-domain-to-a-node-js-application/) · [Forzar HTTPS](https://www.hostinger.com/support/1583201-how-to-enable-or-disable-https-for-your-website-at-hostinger/)
3. En el panel del sitio abre **Databases → Add database → Create a new database**. Crea una base de Fuy Aventura (por ejemplo `fuyaventura`), y un usuario exclusivo con contraseña larga generada. Anota los nombres completos con prefijo que muestra hPanel. Usa la base y el usuario nuevos para la migración y el funcionamiento de la aplicación. [Crear base y usuario MySQL](https://www.hostinger.com/support/1583542-how-to-create-a-new-mysql-database-in-hostinger/)
4. En **Environment Variables** configura los valores siguientes. Introduce las credenciales en hPanel y mantenlas fuera de archivos públicos y del repositorio. Si seleccionaste un dominio temporal, usa su origen HTTPS exacto y cámbialo al conectar el subdominio. [Variables de entorno en hPanel](https://www.hostinger.com/support/how-to-edit-or-add-environment-variables-after-deployment/)

   | Variable | Valor |
   |---|---|
   | `NODE_ENV` | `production` |
   | `APP_ORIGIN` | `https://app.fuyaventura.cl`, sin barra final |
   | `DB_HOST`, `DB_PORT` | `127.0.0.1`, `3306` |
   | `DB_NAME`, `DB_USER` | Nombres con prefijo de la base y usuario nuevos |
   | `DB_PASSWORD` | Secreto del usuario MySQL |
   | `DB_AUTO_MIGRATE` | `1` durante el primer arranque |
   | `BOOTSTRAP_NAME` | Nombre de la persona que actuará como Host |
   | `BOOTSTRAP_EMAIL` | Correo privado de la persona que actuará como Host |
   | `BOOTSTRAP_PASSWORD` | Contraseña inicial aleatoria de al menos 12 caracteres |
   | `SMTP_HOST`, `SMTP_PORT` | Servidor SMTP y puerto del servicio de correo. Usa TLS implícito en 465 o STARTTLS en el puerto indicado por el proveedor. |
   | `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | Credenciales SMTP y dirección remitente autorizada |

5. Despliega o reinicia la aplicación con esas variables. El primer arranque aplica el esquema al MySQL del sitio y registra los catálogos. Crea el primer administrador si aún no existe una cuenta de Host con contraseña. Revisa el log del sitio y abre `https://app.fuyaventura.cl/api/health`. La respuesta esperada es `{"ok":true}`. Si MySQL devuelve acceso denegado, comprueba el prefijo, que el usuario esté asignado a la base y la dirección `127.0.0.1`. [Conectar el backend con MySQL](https://www.hostinger.com/support/connecting-a-hostinger-mysql-database-to-a-node-js-application/)
6. Abre `https://app.fuyaventura.cl` e inicia sesión como Host. Elimina en hPanel las tres variables `BOOTSTRAP_*`, cambia `DB_AUTO_MIGRATE` a `0` y aplica los cambios para reiniciar. Verifica que el Host sigue pudiendo iniciar sesión, que se pueden recargar rutas como `/reservas` y que la cookie de sesión tiene los atributos `HttpOnly`, `Secure` y `SameSite=Lax`. Configura el personal, vehículos, precios, disponibilidades, duraciones, horarios y cupos reales.
7. En **Configuración → Cuentas → Crear cuenta**, crea el usuario y copia la contraseña temporal para entregarla. El primer ingreso exige cambiarla. SMTP se utiliza para confirmar reservas y recuperar el acceso.

Si la creación de la aplicación requiere desplegar antes de disponer del panel de bases de datos, completa el alta del sitio para habilitar el panel, crea la base y vuelve a desplegar con la configuración del paso 4. Si el entorno permite ejecutar Node.js con acceso interno a la base ya configurada, puedes aplicar la migración explícitamente mediante `node scripts/migrate.mjs`. El arranque con `DB_AUTO_MIGRATE=1` cubre la opción en la que solo se ejecutan comandos en el despliegue.

## Aceptación en un entorno de prueba

Usa un subdominio de pruebas, otro origen HTTPS, su propia base MySQL/MariaDB y cuentas ficticias. Comprueba el número de versión del motor con `SELECT VERSION()` en phpMyAdmin y conserva el resultado junto con la verificación del arranque. Corre la suite de Node y Playwright descrita en README con el proyecto descomprimido. Ejecuta la prueba MySQL con una base exclusiva de pruebas alcanzable desde el proceso de pruebas, o directamente desde un entorno con conexión interna compatible.

- Desde Administración crea dos reservas compatibles, una con origen personalizado y otra con recogida, registra un abono y confirma la agrupación en Calendario.
- Desde Trip Leader comprueba los pasajeros, asigna guías y seguridad, guarda varios vehículos y abre **Ver logística**. Prueba la dotación insuficiente, un solape de vehículos, un exceso de cupos y una salida de más de 21 pasajeros pendiente de autorización.
- Guarda la logística y comprueba el estado **En proceso**. Las salidas anteriores se marcan **Finalizado**. Como Host, comprueba las ventas, el IVA, los costos, las bajadas, la autorización y el pago. Descarga un XLSX y revisa cabeceras, fechas, CLP, porcentajes y filtros.
- Abre la aplicación desde otro dispositivo. Repite el acceso por roles y confirma que una cuenta de Trip Leader y una de Administración reciben un rechazo al pedir Finanzas y su exportación.
- Reinicia el despliegue y comprueba que las reservas, los abonos y las asignaciones siguen guardados. Verifica en la base dedicada que los registros aparecen en `reservations`, `reservation_payments` y `trip_assignments`.

## Respaldo y actualizaciones

1. En hPanel, abre la opción de respaldos de la aplicación y descarga el respaldo de la base dedicada. Alternativamente, abre phpMyAdmin para esa base y usa **Exportar → SQL**. Registra la fecha, guarda el archivo en almacenamiento de acceso restringido y conserva el ZIP correspondiente a la versión instalada. [Respaldos de Hostinger](https://www.hostinger.com/support/5981435-how-to-download-backups-at-hostinger/) · [Exportación MySQL](https://www.hostinger.com/support/mysql-databases/importing-and-exporting-databases/)
2. Para verificar una restauración, crea otra base de prueba e importa el SQL con **Databases → Import data**. Apunta una instancia de pruebas a esa base y valida acceso, reservas y salidas. [Importar una base](https://www.hostinger.com/support/how-to-import-a-database-from-the-hostinger-dashboard/)
3. Antes de actualizar, revisa el esquema y prueba la nueva versión contra una copia. Verifica la resolución de dependencias y conserva `package-lock.json` en el repositorio cuando npm lo genere. Respalda la base productiva, conserva la configuración privada y despliega el nuevo paquete. Para una migración prevista en la versión, activa `DB_AUTO_MIGRATE` durante su aplicación y devuelve después el valor a `0`.
4. Tras la actualización, revisa `/api/health`, inicia sesión y comprueba una reserva y una salida existentes. Ante un problema, recupera primero la versión de código compatible con el esquema que está en uso. Valida la restauración de la base en una instancia de prueba antes de aplicarla a producción.

## Actualizar la instalación existente a 0.2.0

1. En el despliegue existente conserva la base MySQL y sus variables. Usa DB_AUTO_MIGRATE=1 durante la actualización para crear las tablas adicionales sin borrar los datos.
2. En Redistribuir selecciona el ZIP nuevo como archivo de origen y conserva la configuración de arranque. El cierre de viajes anteriores y la recuperación de liquidaciones se ejecutan al iniciar y cada minuto.
3. Para enviar confirmaciones, completa SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD y MAIL_FROM con los datos del buzón autorizado. Guarda una reserva con una dirección tuya para verificar la entrega. Si falla, abre su ficha y pulsa Reintentar correo.
