const { objeto, texto, entero, opcion, filtrosPagina, rangoFechas } = require('./comun.validator');
const { HttpError } = require('../utils/http-error');
function validarVenta(body, clave) {
  objeto(body, ['items', 'metodo', 'recibido']);
  const metodo = opcion(body.metodo, 'metodo', ['efectivo', 'tarjeta']);
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 100) throw new HttpError(400, 'Envía entre 1 y 100 líneas de productos.');
  const cantidades = new Map();
  for (const item of body.items) {
    objeto(item, ['id', 'cantidad', 'nombre', 'precio']);
    const id = texto(item.id, 'id', 100, true);
    const cantidad = entero(item.cantidad, 'cantidad', 1, 2147483647);
    cantidades.set(id, entero((cantidades.get(id) || 0) + cantidad, 'cantidad total', 1));
  }
  const items = [...cantidades].map(([id, cantidad]) => ({ id, cantidad })).sort((a,b) => a.id.localeCompare(b.id));
  let recibido = 0;
  if (metodo === 'efectivo') recibido = entero(body.recibido, 'recibido', 0, Number.MAX_SAFE_INTEGER);
  else if (body.recibido !== undefined && body.recibido !== 0) throw new HttpError(400, 'No envíes efectivo recibido para pagos con tarjeta.');
  if (clave !== undefined && (typeof clave !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(clave))) throw new HttpError(400, 'Idempotency-Key debe tener entre 8 y 128 letras, números, guiones o guiones bajos.');
  return { items, metodo, recibido, clave: clave ?? null };
}
function filtrosVentas(query, usuario, defectoFecha = false) {
  const metodo = texto(query.metodo, 'metodo');
  if (metodo && metodo !== 'todos') opcion(metodo, 'metodo', ['efectivo', 'tarjeta']);
  const cajero = texto(query.cajeroId, 'cajeroId');
  return { ...filtrosPagina(query), ...rangoFechas(query, { defecto: defectoFecha }), metodo: metodo === 'todos' ? '' : metodo,
    cajeroId: usuario.rol === 'administrador' ? (cajero === 'todos' ? '' : cajero) : usuario.id };
}
module.exports = { validarVenta, filtrosVentas };
