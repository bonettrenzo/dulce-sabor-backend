# Dulce Sabor — Backend

API de productos, inventario, ventas, usuarios, gastos y reportes con autenticación usando Node.js, Express, SQLite, bcrypt y JWT.
El frontend se conectará en una entrega posterior.

## Preparación

Requiere Node.js 22.13 o superior. SQLite utiliza `node:sqlite`, incluido en Node;
no necesitas instalar un servidor de base de datos. Según la versión de Node,
puede mostrarse una advertencia de API experimental.

```bash
npm install
cp .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Copia el resultado en `JWT_SECRET` dentro de `.env`. No subas ese archivo.
Configura `ADMIN_NOMBRE`, `ADMIN_EMAIL` y `ADMIN_PASSWORD` si deseas crear un administrador.

```bash
npm run crear-admin
npm run dev
```

El comando de administrador no cambia cuentas existentes. Una vez creado,
puedes quitar sus credenciales de `.env`. No hay usuarios ni contraseñas predeterminados.

La API escucha en `http://localhost:3000/api`. Los datos persisten en
`data/dulcesabor.sqlite`, excluido de Git. `DB_PATH`, `PORT` y `FRONTEND_URL`
se pueden configurar en `.env`. `npm start` ejecuta sin modo observación.

## Despliegue en Render

Crea un **Blueprint** en Render y selecciona el repositorio. `render.yaml`
configura un servicio Docker en el plan de pago Starter con un disco persistente
de 1 GB en `/app/data`.

| Variable | Valor en Render |
| --- | --- |
| `PORT` | `10000`, configurado en el Blueprint. |
| `DB_PATH` | `/app/data/dulcesabor.sqlite`, configurado en el Blueprint. |
| `JWT_SECRET` | Render lo genera automáticamente con el Blueprint. Si creas el servicio manualmente, genera un secreto con `openssl rand -hex 32` y guárdalo en Render. |
| `FRONTEND_URL` | El origen HTTPS que muestra Render para el frontend, sin ruta, `/api` ni barra final. Para probar temporalmente desde Vite local, puedes usar `http://localhost:5173` y reemplazarlo cuando publiques el frontend. |

La API responde en `/api/health`. Para cargar el catálogo inicial, ejecuta
`npm run seed:productos` en la Shell del servicio en ejecución. Para crear el
primer administrador, define `ADMIN_NOMBRE`, `ADMIN_EMAIL` y `ADMIN_PASSWORD`
en la sesión de Shell y ejecuta `npm run crear-admin`.

Para probar la imagen localmente con un `JWT_SECRET` válido en `.env`:

```bash
docker build -t dulce-sabor-api .
docker run --rm --env-file .env -e PORT=10000 \
  -e DB_PATH=/app/data/dulcesabor.sqlite \
  -p 127.0.0.1:10000:10000 -v dulce-sabor-data:/app/data dulce-sabor-api
```

En otra terminal, comprueba la respuesta con `curl http://localhost:10000/api/health`.

### Administrador para la demo de la universidad

En el servicio de demostración de Render, configura **Docker Command** como
`node src/server.js --demo` y despliega. En una base sin administrador activo,
este modo crea `admin@admin.com` con contraseña `admin` antes de iniciar la API.
Una base con un administrador activo conserva sus cuentas. Este acceso es
público y debe usarse solo con datos de demostración. Para quitarlo al terminar,
borra el Docker Command y cambia la contraseña de la cuenta si conservas la base.

### Crear el primer administrador fuera del modo demo

En **Environment** del backend en Render, define `BOOTSTRAP_ADMIN_PASSWORD` con
una contraseña de al menos 8 caracteres y hasta 72 bytes. Guarda y despliega.
Si la base carece de un administrador activo, la API crea `admin@admin.com`
antes de empezar a aceptar peticiones. Puedes definir `BOOTSTRAP_ADMIN_EMAIL`
para usar otro correo. Si ya tienes un administrador activo, el arranque
conserva esa cuenta y su contraseña.

En Render Free, la base SQLite local se pierde al suspender, reiniciar o
redesplegar el servicio. Mientras mantengas las variables de arranque, la API
recreará la cuenta inicial cuando tenga que crear una base nueva.

### Cambiar el correo o la contraseña de un administrador

Si tienes acceso a una sesión de administrador, edita la cuenta desde Usuarios.
Si perdiste el acceso, puedes recuperar un administrador activo desde la Shell
del backend en Render Starter. Introduce el correo actual y el nuevo, si lo
quieres cambiar. La contraseña se lee sin mostrarla en la terminal.

```bash
read -r -p 'Correo actual: ' ADMIN_EMAIL_ACTUAL
read -r -p 'Correo nuevo (opcional): ' ADMIN_EMAIL_NUEVO
read -r -s -p 'Contraseña nueva (opcional): ' ADMIN_PASSWORD_NUEVA
printf '\n'
ADMIN_EMAIL_ACTUAL="$ADMIN_EMAIL_ACTUAL" ADMIN_EMAIL_NUEVO="$ADMIN_EMAIL_NUEVO" \
  ADMIN_PASSWORD_NUEVA="$ADMIN_PASSWORD_NUEVA" npm run actualizar-admin
unset ADMIN_EMAIL_ACTUAL ADMIN_EMAIL_NUEVO ADMIN_PASSWORD_NUEVA
```

Usa el correo y la contraseña actualizados para volver a iniciar sesión. El comando
conserva la cuenta, sus permisos y su historial, y revoca sus sesiones cuando
cambia el correo o la contraseña. En local puedes indicar `DB_PATH` en la sesión
si usas otra base. Render Free carece de Shell, así que allí la edición desde
Usuarios requiere una sesión de administrador existente.

## Rutas

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/api/health` | Comprobar que la API responde. |
| POST | `/api/auth/register` | Crear un cajero. |
| POST | `/api/auth/login` | Obtener token y usuario. |
| GET | `/api/auth/me` | Consultar el usuario autenticado. |
| POST | `/api/auth/logout` | Invalidar la sesión actual. |

### Registro

```bash
curl -i http://localhost:3000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"nombre":"Ana López","email":"ana@example.com","password":"MiClaveSegura123"}'
```

El registro público solo crea cajeros activos y no admite asignar el rol de administrador.
Correo único sin distinción entre mayúsculas y minúsculas. Nombre: 2–100 caracteres.
Contraseña: al menos 8 caracteres y máximo 72 bytes, sin recortarla ni modificarla.

### Inicio de sesión

El inicio de sesión acepta contraseñas de al menos 4 caracteres y hasta 72 bytes.

```bash
curl -i http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"ana@example.com","password":"MiClaveSegura123"}'
```

Respuesta:

```json
{
  "ok": true,
  "token": "<JWT>",
  "expiresIn": 3600,
  "user": {
    "id": "<UUID>",
    "nombre": "Ana López",
    "email": "ana@example.com",
    "rol": "cajero",
    "estado": "Activo",
    "creado": "<fecha ISO>",
    "ultimoAcceso": "<fecha ISO>"
  }
}
```

Usa el token devuelto en las rutas protegidas:

```bash
curl http://localhost:3000/api/auth/me -H 'Authorization: Bearer <TOKEN>'
curl -X POST http://localhost:3000/api/auth/logout -H 'Authorization: Bearer <TOKEN>'
```

El token dura una hora; después es necesario iniciar sesión nuevamente.
Logout revoca ese token en el servidor. Cada petición protegida consulta la sesión
y el estado y rol actuales del usuario. Las contraseñas y hashes nunca se devuelven.
Los intentos de login y registro comparten un límite de 20 peticiones por IP cada 15 minutos.
Este límite se guarda en memoria para esta primera versión de un solo proceso.

Errores JSON: `{ "ok": false, "error": "mensaje" }`.
Códigos: 400 datos inválidos, 401 sesión o credenciales inválidas, 403 permisos
insuficientes, 404 ruta inexistente, 409 correo duplicado, 413 cuerpo demasiado
grande y 429 demasiados intentos.

## Inventario

Todas las rutas de inventario requieren un token de un **administrador activo**.
Los cajeros reciben 403. El frontend aún usa sus datos locales; la conexión se hará
por separado.

### Cargar el catálogo inicial

```bash
npm run seed:productos
```

Carga los 18 productos de `src/data/productos.seed.json`, tomados del catálogo del
frontend, conservando IDs, SKU, precios COP, mínimos y existencias. No sobrescribe
productos existentes: se puede ejecutar de nuevo sin reiniciar el stock ni precios.
Se ejecuta en una transacción. Las tablas se agregan al abrir la base, conservando
usuarios y sesiones de la entrega de autenticación.

Esta semilla establece el saldo inicial; no importa los movimientos ficticios del
frontend ni crea ventas históricas. El historial comienza con las operaciones reales
registradas por esta API. No hay una segunda copia del stock: inventario consulta
la tabla `productos`, que compartirán los siguientes módulos.

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/api/inventario` | Existencias filtradas y paginadas. |
| GET | `/api/inventario/resumen` | Indicadores globales. |
| GET | `/api/inventario/alertas` | Productos agotados o con stock bajo. |
| GET | `/api/inventario/opciones` | Categorías y motivos para los formularios. |
| GET | `/api/inventario/movimientos` | Historial filtrado y paginado. |
| POST | `/api/inventario/movimientos` | Registrar una entrada o ajuste. |
| GET | `/api/inventario/:id` | Existencia de un producto. |

### Consultar existencias

```bash
curl 'http://localhost:3000/api/inventario?categoria=Pan%20dulce&estado=bajo&pagina=1&porPagina=6' \
  -H 'Authorization: Bearer <TOKEN_ADMIN>'
```

Filtros opcionales: `busqueda` (nombre o SKU), `categoria`, `estado`
(`disponible`, `bajo`, `agotado` o `todos`), `pagina` y `porPagina`.
`categoria=todas` no restringe la categoría. `porPagina` vale 6 por defecto y admite
hasta 100. Una página mayor que el total se recorta a la última página.

Respuesta de ejemplo:

```json
{
  "ok": true,
  "productos": [{
    "id": "p13", "nombre": "Rol de canela", "sku": "PAN-003",
    "categoria": "Pan dulce", "stock": 3, "minimo": 5,
    "enPos": true, "estado": "bajo"
  }],
  "paginacion": {"pagina": 1, "porPagina": 6, "total": 1, "paginas": 1, "desde": 1, "hasta": 1}
}
```

- `agotado`: stock igual a cero.
- `bajo`: stock mayor que cero e igual o menor al mínimo.
- `disponible`: stock mayor al mínimo.
- `enPos`: el producto está activo en el catálogo; es independiente del estado de stock.

`/resumen` devuelve `{ ok, resumen: { totalProductos, unidades, enAlerta, bajos,
 agotados, disponibles } }`. Los indicadores son globales, sin depender de la página
ni filtros del listado. `/alertas` devuelve `{ ok, alertas: [...] }` con los mismos
campos de las existencias, ordenados por stock. `/opciones` devuelve `{ ok, categorias,
 motivosEntrada, motivosAjuste }`.

### Registrar entrada o ajuste

```bash
curl -X POST http://localhost:3000/api/inventario/movimientos \
  -H 'Authorization: Bearer <TOKEN_ADMIN>' \
  -H 'Content-Type: application/json' \
  -d '{"productoId":"p13","tipo":"entrada","cantidad":12,"motivo":"Proveedor"}'
```

```bash
curl -X POST http://localhost:3000/api/inventario/movimientos \
  -H 'Authorization: Bearer <TOKEN_ADMIN>' \
  -H 'Content-Type: application/json' \
  -d '{"productoId":"p13","tipo":"ajuste","cantidad":2,"motivo":"Conteo físico"}'
```

La entrada **suma** unidades; el ajuste **fija el conteo físico final**, igual que
en `registrarMovimiento` del frontend. Con stock 3, una entrada de 12 deja 15;
un ajuste a 2 deja 2 y registra un cambio de -1 si el saldo anterior era 3.
La cantidad debe ser un número entero JSON: entrada mayor a cero, ajuste igual o
mayor a cero; el límite de stock es 2147483647. No se redondean cantidades inválidas.
Un ajuste al mismo saldo se registra con cambio cero.

El motivo debe corresponder al tipo y estar entre las opciones de `/opciones`.
Las mermas del formulario actual se registran como ajuste con motivo de caducidad
o daño. Las salidas por ventas se incorporarán con el módulo de ventas.

La respuesta 201 es `{ ok: true, movimiento, producto }`; `producto` contiene la
existencia actualizada y `movimiento` conserva:

```json
{
  "id": "mov-1", "referencia": "MOV-0001", "productoId": "p13",
  "producto": "Rol de canela", "sku": "PAN-003", "tipo": "entrada",
  "cambio": 12, "saldo": 15, "stockAnterior": 3, "motivo": "Proveedor",
  "responsableId": "<ID_ADMIN>", "responsable": "Administrador",
  "fecha": "2026-10-29T15:00:00.000Z", "hora": "10:00"
}
```

El responsable se toma de la sesión; los campos `responsable` o `responsableId`
enviados por el cliente no sustituyen al usuario autenticado. Al conectar el frontend,
ese campo del formulario debe mostrarse con el usuario actual.

Stock e historial se guardan juntos dentro de `BEGIN IMMEDIATE` y se revierten juntos
si falla la operación. Las referencias se generan con el ID autoincremental de SQLite.
Los nombres de producto, SKU y responsable quedan conservados en el movimiento.
No hay rutas para editar o eliminar movimientos; las correcciones se registran como
nuevos ajustes.

### Historial

```bash
curl 'http://localhost:3000/api/inventario/movimientos?productoId=p13&tipo=entrada&desde=2026-10-01&hasta=2026-10-29&pagina=1&porPagina=10' \
  -H 'Authorization: Bearer <TOKEN_ADMIN>'
```

Filtros opcionales: `productoId`, `tipo`, `desde`, `hasta`, `pagina`, `porPagina`.
Sin fechas devuelve los movimientos de hoy en **America/Bogota**; una sola fecha
consulta ese día. Con ambas fechas incluye el rango completo. Usa `YYYY-MM-DD`.
La respuesta incluye `{ ok, movimientos, paginacion, desde, hasta }` y se ordena del
más reciente al más antiguo. `porPagina` vale 10 por defecto y admite hasta 100.
Las fechas se guardan en UTC; `hora` y los límites de días se calculan para Colombia.

## Arquitectura

Se mantiene la separación por capas: **ruta → middleware → controlador → servicio → modelo → SQLite**.

```text
src/
  config/         Entorno, conexión y creación de tablas
  constants/      Motivos de inventario y límite de existencias
  controllers/    Peticiones HTTP y respuestas JSON de cada módulo
  services/       Reglas de negocio de cada módulo
  models/         SQL de usuarios, sesiones, productos, inventario, ventas, gastos y reportes
  routes/         Endpoints y controles de acceso de cada módulo
  middlewares/    Autenticación, roles, límite de intentos y errores
  validators/     Validación de cuerpos, filtros y rangos de fechas
  utils/          Errores HTTP, transacciones, fechas y paginación
  data/           Catálogo inicial de productos para desarrollo
  scripts/        Creación de administrador y carga del catálogo
  app.js          Configura Express y conecta las capas
  server.js       Arranca y cierra el servidor
test/
  auth.test.js
  inventario.test.js
  productos.test.js
  ventas.test.js
  usuarios.test.js
  reportes.test.js
  persistencia.test.js
```

Los controladores construyen las respuestas HTTP; los servicios aplican las reglas
y coordinan las operaciones; los modelos concentran las consultas SQL. `app.js`
conecta las dependencias y permite usar bases temporales en las pruebas.
`autorizarRoles` está en `middlewares/auth.middleware.js`.

Están implementados autenticación, productos, inventario, ventas, usuarios, gastos
y reportes. La conexión del frontend se realizará por separado. Recuperación de
contraseña y renovación automática de tokens no tienen flujo en el frontend actual
y no se incluyen en esta entrega.

## Verificación y commit

```bash
npm test
git add .
git commit -m "feat: completar módulo con sus pruebas"
```

Las pruebas usan una base en memoria o temporal; no alteran los datos de desarrollo.

Referencias: [Express](https://expressjs.com/en/guide/routing/),
[SQLite de Node](https://nodejs.org/api/sqlite.html),
[jsonwebtoken](https://github.com/auth0/node-jsonwebtoken) y
[bcryptjs](https://github.com/dcodeIO/bcrypt.js).

## Productos

`GET /api/productos` y `GET /api/productos/:id` requieren sesión. El cajero solo ve
activos y no recibe `coste`. Filtros: `busqueda`, `categoria`, `estado`, `pagina`,
`porPagina`. `GET /api/productos/opciones` devuelve categorías y estados.

Solo administrador: `POST /api/productos`, `PATCH /api/productos/:id`,
`PATCH /api/productos/:id/estado` con `{ "estado": "Inactivo" }` y
`DELETE /api/productos/:id` (baja lógica, conserva historial).

Ejemplo de creación:

```json
{"nombre":"Pan integral","categoria":"Pan dulce","precio":3000,"coste":1400,"stockMinimo":3,"estado":"Activo","imagen":"/productos/Pan.png"}
```

Respuesta `{ ok, producto }`; el producto comienza con stock cero. No se admite
editar stock por estas rutas: usa inventario. SKU opcional, único y normalizado;
si se omite se reserva dentro de una transacción. `GET /api/productos/siguiente-sku?categoria=Pan%20dulce`
es una sugerencia para el formulario, no una reserva. PATCH admite campos parciales.
Las categorías conservan los nombres del frontend, incluido `Saldados`.
Importes en pesos COP enteros, sin impuestos o recargos. Imagen obligatoria: URL
HTTP/HTTPS, ruta `/productos/...` o data URL PNG/JPEG/WebP hasta 2 MiB, como FileReader
del frontend. Las escrituras de productos admiten JSON hasta 3 MiB; las demás rutas
conservan su límite de 16 KiB. Las validaciones responden 400, SKU duplicado 409.

## Ventas y punto de venta

`POST /api/ventas` admite administradores y cajeros autenticados:

```json
{"items":[{"id":"p3","cantidad":2}],"metodo":"efectivo","recibido":10000}
```

Tarjeta: `metodo: "tarjeta"`, sin `recibido` (o cero). El backend registra el método;
la integración con una pasarela de pagos no forma parte de esta API. El servidor
obtiene los precios del catálogo, suma precio por cantidad y valida efectivo y stock.
Los campos opcionales `precio` y `nombre` de los ítems del carrito no determinan el
comprobante: se utilizan los valores del servidor. Se agrupan IDs repetidos.
La venta, detalles, descuento de stock y movimientos se guardan en una transacción.
Cada detalle conserva nombre, SKU, precio y costo del momento de venta. Folio único
`DS-0001...`, fecha UTC y hora de Colombia, cajero tomado de la sesión.

Respuesta 201: `{ ok, venta, repetida: false }`. Usa la cabecera `Idempotency-Key`
(8–128 letras, números, guiones o guiones bajos) al cobrar. Un reintento del mismo
usuario con la misma clave y contenido devuelve 200, la venta original y
`repetida: true`, sin descontar dos veces. Reutilizar la clave con otro contenido da
409. La clave es opcional, pero sin ella cada petición es una venta nueva.

`GET /api/ventas` lista con `busqueda` (folio), `metodo`, `cajeroId`, `desde`, `hasta`,
`pagina`, `porPagina`. Sin fechas incluye todo el historial. Los cajeros solo consultan
ventas propias aunque envíen otro cajeroId; tampoco reciben costos de producción.
`GET /api/ventas/:id` devuelve `{ ok, venta }`; el ID es la cadena numérica de la venta.
`GET /api/ventas/resumen` entrega cantidad, ingresos, ticket promedio y desglose por
método, con los mismos filtros, por defecto hoy en Colombia. `GET /api/ventas/opciones`
es administrativo y devuelve cajeros, métodos, sede y moneda. No hay rutas para
modificar o eliminar ventas cobradas. Stock insuficiente da 409; pago inválido 400.
Los movimientos de inventario originados por venta incluyen `ventaId`.

## Administración de usuarios

Todas las rutas `/api/usuarios` requieren administrador activo.

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/api/usuarios` | Listar con busqueda, rol, estado, pagina y porPagina (8 por defecto). |
| POST | `/api/usuarios` | Crear cajero o administrador con nombre, email, password, rol y estado. |
| GET | `/api/usuarios/resumen` | total, activos, inactivos, admins, cajeros. |
| GET | `/api/usuarios/opciones` | Roles y estados válidos. |
| GET | `/api/usuarios/:id` | Consultar ficha pública. |
| PATCH | `/api/usuarios/:id` | Editar campos parciales; password vacía conserva la anterior. |
| PATCH | `/api/usuarios/:id/estado` | Asignar estado explícito, no alternarlo. |
| DELETE | `/api/usuarios/:id` | Eliminar cuenta sin operaciones históricas. |

Las respuestas individuales usan `{ ok, user }` y el listado `{ ok, usuarios,
paginacion }`. Nunca incluyen contraseñas ni hashes. Mismas reglas de contraseña
que auth: mínimo 8 caracteres, máximo 72 bytes. Correo único sin distinguir mayúsculas.
El servidor protege al último administrador activo en edición, cambio de rol,
desactivación y eliminación dentro de una transacción. No permite eliminar tu propia
cuenta ni usuarios con ventas o movimientos; desactívalos para conservar auditoría.
Cambiar contraseña, correo, rol o estado revoca las sesiones del usuario afectado;
reactivar una cuenta requiere iniciar sesión de nuevo. Los conflictos responden 409.

## Gastos operativos

Solo administradores. `GET /api/gastos` filtra por `desde`, `hasta`, `categoria`,
`estado` (`Registrado` por defecto, `Anulado`, `todos`), `busqueda`, `pagina` y
`porPagina`. `GET /api/gastos/:id` consulta el registro.

`POST /api/gastos`:

```json
{"concepto":"Servicio de energía","categoria":"Servicios","importe":50000,"fecha":"2026-10-29"}
```

`fecha` es el día contable en Colombia y por defecto hoy; `categoria` por defecto
General. Importe entero COP positivo, responsable tomado de la sesión, fecha de
creación UTC. Los gastos no se editan ni eliminan: `POST /api/gastos/:id/anulacion`
con `{ "motivo": "Registro duplicado" }` conserva el asiento y registra quién,
cuándo y por qué lo anuló. Repetir la anulación devuelve 409. Puedes registrar un
nuevo gasto correcto. Usuarios que registraron o anularon gastos no se eliminan.

## Reportes y resumen administrativo

Solo administradores:

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/api/reportes/ventas` | Resumen, balance, serie diaria y desgloses. |
| GET | `/api/reportes/balance` | Balance del rango. |
| GET | `/api/reportes/resumen` | Dashboard: día, mes, comparación, semana, alertas y últimas ventas. |
| GET | `/api/reportes/exportar` | Descargar el reporte filtrado en CSV UTF-8. |

Filtros de ventas, balance y exportación: `desde`, `hasta`, `cajeroId`, `metodo`,
`busqueda` por folio. Por defecto los últimos 7 días en Colombia, incluidos hoy y
días sin ventas. Una sola fecha consulta ese día. Rango máximo de 366 días.
El CSV incluye serie, balance, métodos, cajeros y productos, usa punto y coma,
escapa comillas y neutraliza fórmulas procedentes de nombres. El frontend puede
seguir usando su impresión para PDF.

`/ventas` responde `{ ok, desde, hasta, zonaHoraria, resumen, balance, serie,
porMetodo, porCajero, topProductos }`. Todos los desgloses aplican los mismos
filtros al mismo conjunto de ventas persistidas, sin sumar ingresos de sesión.
`serie` incluye `fecha`, `ventas`, `ingresos`, `costoProductosVendidos`, `valor`
e `etiqueta`, compatibles con el gráfico. El top incluye hasta 8 productos por
ingresos; cada fila tiene ID, nombre, cantidad e ingresos. Los nombres agrupados
por producto y cajero usan sus fichas actuales; los comprobantes conservan sus
nombres históricos.

El balance usa costos guardados al vender y gastos registrados sin anular. Incluye
ingresos, costoProductosVendidos, gastosOperativos, utilidadBruta, margenBruto,
utilidad y margen. Utilidad bruta = ingresos - costo; utilidad = utilidad bruta -
gastos. Si no hay ingresos, el margen es cero. Sin registros no se inventan valores.

**Filtros parciales:** los gastos generales no se asignan a un cajero, un método o
un folio. Si se usa alguno de estos filtros, `gastosAsignados` es false y
`gastosOperativos`, `utilidad` y `margen` son null. Se sigue devolviendo utilidad
bruta y `gastosDelPeriodo` como contexto. El frontend debe presentar utilidad bruta
en esa vista, sin convertir null en una utilidad neta calculada.

`/resumen` obtiene la fecha actual de America/Bogota; devuelve `resumenDia`,
`resumenMes`, `serieSemanal`, `balanceMes`, `inventario`, `alertas`, `ultimasVentas`,
moneda y sede. La comparación mensual usa el mismo tramo del mes anterior y recorta
al último día de ese mes cuando hace falta. Si el mes anterior no tiene ingresos y
el actual sí, `comparacion` es null; si ambos son cero, vale cero. Las agregaciones de
cada reporte y del dashboard se leen dentro de una transacción para mantener una
instantánea coherente.

## Conectar el frontend

Usar `VITE_API_URL=http://localhost:3000/api` y sustituir los mocks desde sus
servicios. Enviar `Authorization: Bearer <TOKEN>` y respetar errores JSON del servidor.
El frontend actual sigue usando localStorage: estos commits completan los módulos
del backend y no cambian el repositorio `front`.

- Auth: conservar token y usuario; validar sesión con `/auth/me`; logout llama al servidor.
- Productos: consultar `/productos`; crear fichas con stock cero y generar stock desde inventario.
- POS: enviar IDs y cantidades a `/ventas`; usar el comprobante del servidor. Generar
  una clave de idempotencia por intento de venta y reutilizarla solo en reintentos.
- Inventario: usar mínimos, estados, opciones e historial de la API; responsable de sesión.
- Usuarios: conservar la contraseña al omitirla o enviarla vacía; manejar los 409 de protección.
- Reportes: reemplazar constantes y estimaciones por `/reportes`; mostrar null como dato no aplicable.

Los porcentajes de reportes se entregan redondeados a dos decimales. Las pruebas
cubren persistencia tras reinicio, migraciones, concurrencia de stock, rollback,
idempotencia, permisos, último administrador, filtros y consistencia del balance.

### Reintentos de movimientos de inventario

`POST /api/inventario/movimientos` admite `Idempotency-Key` opcional (8–128 letras,
números, guiones o guiones bajos). La clave se guarda por usuario, junto con el hash
del cuerpo validado, dentro de la misma transacción del stock y movimiento. La misma
clave y contenido devuelve 200, el movimiento original y `repetida: true`, sin volver
a sumar una entrada. Reutilizar la clave con otro contenido devuelve 409. Una nueva
operación con clave devuelve 201 y `repetida: false`; sin cabecera se conserva el
contrato anterior. La existencia `producto` siempre representa el stock actual,
incluso al recuperar un movimiento anterior. Esta migración agrega una tabla y no
modifica los saldos ni movimientos existentes.
