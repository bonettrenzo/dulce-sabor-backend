const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { fixture } = require('../test-support/api');
const { abrirDb } = require('../src/config/database');
const { crearVentaModel } = require('../src/models/venta.model');
const { cargarProductos } = require('../src/scripts/seed-productos');
test('reiniciar y ejecutar migraciones conserva ventas, gastos, sesiones y stock', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dulcesabor-todo-'));
  const path = join(dir, 'db.sqlite'); let api; let db;
  try {
    api = await fixture({ dbPath: path });
    const venta = await api.request('/api/ventas', { method: 'POST', user: 'cajero', body: { metodo: 'efectivo', recibido: 10000, items: [{ id: 'p3', cantidad: 2 }] } });
    assert.equal(venta.status, 201);
    const gasto = await api.request('/api/gastos', { method: 'POST', body: { concepto: 'Prueba persistente', importe: 500 } });
    assert.equal(gasto.status, 201);
    await api.close(); api = null;
    db = abrirDb(path);
    assert.equal(cargarProductos(db), 0);
    const comprobante = crearVentaModel(db).obtener(venta.body.venta.id);
    assert.equal(comprobante.importe, 5000); assert.equal(comprobante.items[0].coste, 1300);
    assert.equal(db.prepare("SELECT stock FROM productos WHERE id = 'p3'").get().stock, 6);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM gastos').get().n, 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sesiones').get().n, 3);
    assert.equal(String(db.prepare('SELECT venta_id FROM movimientos_inventario').get().venta_id), comprobante.id);
  } finally { if (api) await api.close(); db?.close(); rmSync(dir, { recursive: true, force: true }); }
});
