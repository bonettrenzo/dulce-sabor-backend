const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('../test-support/api');
let api;
beforeEach(async () => { api = await fixture(); }); afterEach(async () => { await api.close(); });
const venta = (items = [{ id: 'p3', cantidad: 2 }]) => ({ metodo: 'efectivo', recibido: 10000, items });
const cobrar = (body = venta(), extra = {}) => api.request('/api/ventas', { method: 'POST', body, user: 'cajero', ...extra });
function stock(id = 'p3') { return api.db.prepare('SELECT stock FROM productos WHERE id = ?').get(id).stock; }
function n(tabla) { return api.db.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).get().n; }
test('calcula precio en servidor, efectivo y cambio y descuenta el mismo inventario', async () => {
  const response = await cobrar(venta([{ id: 'p3', cantidad: 2, precio: 1, nombre: 'Falso' }]));
  assert.equal(response.status, 201); const v = response.body.venta;
  assert.equal(v.importe, 5000); assert.equal(v.cambio, 5000); assert.equal(v.cajeroId, 'cajero');
  assert.equal(v.items[0].precio, 2500); assert.equal(v.items[0].coste, undefined); assert.equal(stock(), 6);
  const movimiento = api.db.prepare('SELECT * FROM movimientos_inventario').get();
  assert.equal(String(movimiento.venta_id), v.id); assert.equal(movimiento.cambio, -2); assert.equal(movimiento.saldo, 6);
  assert.equal((await api.request('/api/inventario/p3')).body.producto.stock, 6);
});
test('tarjeta registra el importe sin efectivo ni cambio', async () => {
  const response = await cobrar({ metodo: 'tarjeta', items: [{ id: 'p13', cantidad: 1 }] });
  assert.equal(response.status, 201); assert.equal(response.body.venta.recibido, 0); assert.equal(response.body.venta.cambio, 0);
});
test('valida carrito, método, cantidades y efectivo insuficiente', async () => {
  for (const body of [{ ...venta(), items: [] }, { ...venta(), metodo: 'otro' }, venta([{ id: 'p3', cantidad: 0 }]), venta([{ id: 'p3', cantidad: 1.5 }]), { ...venta(), recibido: 1 }, { ...venta(), cajeroId: 'admin' }]) assert.equal((await cobrar(body)).status, 400);
  assert.equal(stock(), 8); assert.equal(n('ventas'), 0);
});
test('agrupa líneas repetidas para validar stock total', async () => {
  assert.equal((await cobrar(venta([{ id: 'p13', cantidad: 2 }, { id: 'p13', cantidad: 2 }]))).status, 409);
  const response = await cobrar(venta([{ id: 'p13', cantidad: 1 }, { id: 'p13', cantidad: 1 }]));
  assert.equal(response.status, 201); assert.equal(response.body.venta.items.length, 1); assert.equal(stock('p13'), 1);
});
test('producto agotado o inactivo no genera venta ni movimientos', async () => {
  assert.equal((await cobrar(venta([{ id: 'p24', cantidad: 1 }]))).status, 409);
  await api.request('/api/productos/p3/estado', { method: 'PATCH', body: { estado: 'Inactivo' } });
  assert.equal((await cobrar()).status, 404); assert.equal(n('ventas'), 0); assert.equal(n('movimientos_inventario'), 0);
});
test('un fallo en el segundo movimiento revierte toda la venta y ambos stocks', async () => {
  api.db.exec("CREATE TRIGGER fallo_venta BEFORE INSERT ON movimientos_inventario WHEN NEW.producto_id = 'p3' BEGIN SELECT RAISE(ABORT, 'fallo venta simulado'); END;");
  const response = await cobrar(venta([{ id: 'p13', cantidad: 1 }, { id: 'p3', cantidad: 1 }]));
  assert.equal(response.status, 500); assert.equal(stock(), 8); assert.equal(stock('p13'), 3);
  assert.equal(n('ventas'), 0); assert.equal(n('venta_items'), 0); assert.equal(n('movimientos_inventario'), 0);
});
test('la clave de idempotencia evita doble cobro y detecta payload distinto', async () => {
  const headers = { 'Idempotency-Key': 'venta-prueba-123' };
  const [a,b] = await Promise.all([cobrar(venta(), { headers }), cobrar(venta(), { headers })]);
  assert.deepEqual([a.status,b.status].sort(), [200,201]); assert.equal(a.body.venta.id, b.body.venta.id); assert.equal(stock(), 6); assert.equal(n('ventas'), 1);
  assert.equal((await cobrar(venta([{ id: 'p3', cantidad: 1 }]), { headers })).status, 409);
});
test('cajero ve solo ventas propias; administrador ve todo y filtros consistentes', async () => {
  const propia = await cobrar();
  const ajena = await cobrar(venta([{ id: 'p13', cantidad: 1 }]), { user: 'otro' });
  assert.equal((await api.request(`/api/ventas/${ajena.body.venta.id}`, { user: 'cajero' })).status, 404);
  assert.equal((await api.request('/api/ventas?cajeroId=otro', { user: 'cajero' })).body.paginacion.total, 1);
  assert.equal((await api.request('/api/ventas')).body.paginacion.total, 2);
  const resumen = (await api.request('/api/ventas/resumen?cajeroId=cajero')).body.resumen;
  assert.equal(resumen.ventas, 1); assert.equal(resumen.ingresos, 5000);
  assert.equal((await api.request(`/api/ventas?busqueda=${propia.body.venta.folio}`)).body.paginacion.total, 1);
});
test('el comprobante conserva nombre, precio y costo históricos', async () => {
  const v = (await cobrar()).body.venta;
  await api.request('/api/productos/p3', { method: 'PATCH', body: { nombre: 'Nuevo nombre', precio: 9900, coste: 8000 } });
  const anterior = (await api.request(`/api/ventas/${v.id}`)).body.venta;
  assert.equal(anterior.items[0].nombre, 'Croissant de mantequilla'); assert.equal(anterior.items[0].precio, 2500); assert.equal(anterior.items[0].coste, 1300);
});
test('ventas simultáneas no permiten vender más existencias de las disponibles', async () => {
  const respuestas = await Promise.all(Array.from({ length: 4 }, () => cobrar(venta([{ id: 'p13', cantidad: 1 }]))));
  assert.equal(respuestas.filter(r => r.status === 201).length, 3); assert.equal(respuestas.filter(r => r.status === 409).length, 1); assert.equal(stock('p13'), 0);
});
test('sesión obligatoria y validación de filtros, referencias y clave', async () => {
  assert.equal((await cobrar(venta(), { user: null })).status, 401);
  assert.equal((await api.request('/api/ventas?metodo=otro')).status, 400);
  assert.equal((await api.request('/api/ventas?desde=2026-02-30')).status, 400);
  assert.equal((await api.request('/api/ventas/incorrecta')).status, 404);
  assert.equal((await cobrar(venta(), { headers: { 'Idempotency-Key': 'corta' } })).status, 400);
});
