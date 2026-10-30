const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('../test-support/api');
const { fechaColombia } = require('../src/utils/fecha');
let api;
beforeEach(async () => { api = await fixture(); }); afterEach(async () => { await api.close(); });
const vender = (user = 'cajero', metodo = 'efectivo', id = 'p3') => api.request('/api/ventas', { method: 'POST', user, body: { metodo, ...(metodo === 'efectivo' ? { recibido: 10000 } : {}), items: [{ id, cantidad: 1 }] } });
const gasto = (importe = 500, fecha) => api.request('/api/gastos', { method: 'POST', body: { concepto: 'Servicios', importe, ...(fecha ? { fecha } : {}) } });
test('reportes, exportaciones y gastos requieren administrador', async () => {
  for (const path of ['/api/reportes/ventas', '/api/reportes/balance', '/api/reportes/resumen', '/api/reportes/exportar', '/api/gastos']) {
    assert.equal((await api.request(path, { user: 'cajero' })).status, 403);
    assert.equal((await api.request(path, { user: null })).status, 401);
  }
});
test('reporte sin ventas devuelve ceros y una serie de siete días', async () => {
  const response = await api.request('/api/reportes/ventas');
  assert.equal(response.status, 200); assert.equal(response.body.resumen.ingresos, 0); assert.equal(response.body.balance.utilidad, 0);
  assert.equal(response.body.serie.length, 7); assert.deepEqual(response.body.porMetodo, []); assert.deepEqual(response.body.topProductos, []);
});
test('balance usa costos históricos de ventas y gastos reales', async () => {
  await vender(); await gasto();
  await api.request('/api/productos/p3', { method: 'PATCH', body: { precio: 9900, coste: 9000 } });
  const { resumen, balance, porMetodo, porCajero, topProductos, serie } = (await api.request('/api/reportes/ventas')).body;
  assert.equal(resumen.ingresos, 2500); assert.equal(balance.costoProductosVendidos, 1300); assert.equal(balance.gastosOperativos, 500);
  assert.equal(balance.utilidadBruta, 1200); assert.equal(balance.utilidad, 700); assert.equal(balance.margen, 28);
  assert.equal(porMetodo[0].participacion, 100); assert.equal(porCajero[0].ingresos, 2500); assert.equal(topProductos[0].cantidad, 1);
  assert.equal(serie.reduce((s,d) => s + d.ingresos, 0), resumen.ingresos);
});
test('cada filtro afecta resumen, serie, métodos, cajeros y productos sin sumar sesiones aparte', async () => {
  await vender(); await vender('otro', 'tarjeta', 'p13'); await gasto(600);
  const response = await api.request('/api/reportes/ventas?cajeroId=cajero&metodo=efectivo');
  const r = response.body;
  assert.equal(r.resumen.ventas, 1); assert.equal(r.resumen.ingresos, 2500); assert.equal(r.porCajero.length, 1); assert.equal(r.porCajero[0].id, 'cajero');
  assert.equal(r.porMetodo.length, 1); assert.equal(r.topProductos.length, 1); assert.equal(r.topProductos[0].id, 'p3');
  assert.equal(r.balance.utilidadBruta, 1200); assert.equal(r.balance.gastosOperativos, null); assert.equal(r.balance.utilidad, null);
  assert.equal(r.balance.gastosDelPeriodo, 600); assert.equal(r.balance.gastosAsignados, false);
});
test('el rango incluye los límites del día de Colombia y rellena días sin ventas', async () => {
  const v = (await vender()).body.venta;
  api.db.prepare('UPDATE ventas SET fecha = ? WHERE id = ?').run('2026-01-16T04:59:59.999Z', v.id);
  const r = (await api.request('/api/reportes/ventas?desde=2026-01-14&hasta=2026-01-16')).body;
  assert.equal(r.serie.length, 3); assert.equal(r.serie[0].ingresos, 0); assert.equal(r.serie[1].ingresos, 2500); assert.equal(r.serie[2].ingresos, 0);
});
test('gastos fuera del rango o anulados no reducen el balance', async () => {
  await vender(); const response = await gasto(500); await gasto(900, '2020-01-01');
  assert.equal(response.status, 201); const id = response.body.gasto.id;
  assert.equal((await api.request(`/api/gastos/${id}/anulacion`, { method: 'POST', body: { motivo: 'Registro duplicado' } })).status, 200);
  const balance = (await api.request('/api/reportes/balance')).body.balance;
  assert.equal(balance.gastosOperativos, 0); assert.equal(balance.utilidad, 1200);
  const anulado = (await api.request(`/api/gastos/${id}`)).body.gasto;
  assert.equal(anulado.estado, 'Anulado'); assert.equal(anulado.anulacion.motivo, 'Registro duplicado');
  assert.equal((await api.request(`/api/gastos/${id}/anulacion`, { method: 'POST', body: { motivo: 'Otra razón' } })).status, 409);
});
test('el dashboard obtiene día, mes, balance, alertas y últimas ventas del mismo registro', async () => {
  await vender(); await gasto(100);
  const r = (await api.request('/api/reportes/resumen')).body;
  assert.equal(r.fecha, fechaColombia()); assert.equal(r.resumenDia.ventas, 1); assert.equal(r.resumenMes.ingresos, 2500);
  assert.equal(r.balanceMes.utilidad, 1100); assert.equal(r.serieSemanal.length, 7); assert.equal(r.ultimasVentas.length, 1);
  assert.equal(r.resumenMes.comparacion, null); assert.equal(r.alertas.length, 3);
});
test('CSV exporta el mismo reporte y neutraliza fórmulas de nombres', async () => {
  api.db.prepare("UPDATE usuarios SET nombre = '=SUM(1,2)' WHERE id = 'cajero'").run();
  await vender();
  const response = await api.request('/api/reportes/exportar');
  assert.equal(response.status, 200); assert.match(response.headers.get('content-type'), /text\/csv/);
  assert.match(response.headers.get('content-disposition'), /attachment; filename="reporte-/);
  assert.ok(response.body.includes('\r\n')); assert.ok(!response.body.includes('\\r\\n'));
  assert.match(response.body, /2500/); assert.ok(response.body.includes("'=SUM(1,2)"));
});
test('valida fechas, rangos excesivos y gastos inválidos', async () => {
  for (const query of ['desde=2026-02-30', 'desde=2026-11-01&hasta=2026-10-01', 'desde=2020-01-01&hasta=2026-12-01', 'metodo=inventado']) assert.equal((await api.request(`/api/reportes/ventas?${query}`)).status, 400);
  for (const body of [{ concepto: '', importe: 1 }, { concepto: 'Luz', importe: -1 }, { concepto: 'Luz', importe: 1.5 }, { concepto: 'Luz', importe: 1, responsableId: 'otro' }]) assert.equal((await api.request('/api/gastos', { method: 'POST', body })).status, 400);
  assert.equal((await api.request('/api/gastos/no-existe')).status, 404);
});
test('usuarios con gastos conservan su trazabilidad y no se eliminan', async () => {
  api.db.prepare("UPDATE usuarios SET rol = 'administrador' WHERE id = 'otro'").run();
  const r = await api.request('/api/gastos', { method: 'POST', user: 'otro', body: { concepto: 'Agua', importe: 100 } });
  assert.equal(r.status, 201); assert.equal(r.body.gasto.responsableId, 'otro');
  assert.equal((await api.request('/api/usuarios/otro', { method: 'DELETE' })).status, 409);
});

test('la comparación mensual usa el mismo tramo del mes anterior', async () => {
  const hoy = fechaColombia(); const fecha = new Date(`${hoy}T12:00:00Z`);
  const y = fecha.getUTCFullYear(); const m = fecha.getUTCMonth();
  const ultimoAnterior = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const corte = new Date(Date.UTC(y, m - 1, Math.min(fecha.getUTCDate(), ultimoAnterior), 12)).toISOString();
  await vender(); const pasada = (await vender('otro')).body.venta;
  api.db.prepare('UPDATE ventas SET fecha = ? WHERE id = ?').run(corte, pasada.id);
  if (fecha.getUTCDate() < ultimoAnterior) {
    const fuera = (await vender()).body.venta;
    api.db.prepare('UPDATE ventas SET fecha = ? WHERE id = ?').run(new Date(Date.UTC(y, m - 1, ultimoAnterior, 12)).toISOString(), fuera.id);
  }
  const r = (await api.request('/api/reportes/resumen')).body;
  assert.equal(r.resumenMes.ingresosAnterior, 2500); assert.equal(r.resumenMes.ingresos, 2500);
  assert.equal(r.resumenMes.comparacion, 0); assert.equal(r.resumenMes.periodoAnterior.hasta, corte.slice(0,10));
});

test('el navegador del frontend puede leer el nombre del archivo exportado', async () => {
  const response = await api.request('/api/reportes/exportar', { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  assert.match(response.headers.get('access-control-expose-headers'), /Content-Disposition/i);
});
