const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('../test-support/api');
let api;
beforeEach(async () => { api = await fixture(); });
afterEach(async () => { await api.close(); });
const nuevo = () => ({ nombre: 'Pan integral', categoria: 'Pan dulce', precio: 3000, coste: 1400, stockMinimo: 3, imagen: '/productos/Pan.png' });
test('crea con SKU automático y stock cero y aparece en inventario', async () => {
  const response = await api.request('/api/productos', { method: 'POST', body: nuevo() });
  assert.equal(response.status, 201); assert.equal(response.body.producto.sku, 'PAN-007'); assert.equal(response.body.producto.stock, 0);
  const id = response.body.producto.id;
  assert.equal((await api.request(`/api/inventario/${id}`)).body.producto.minimo, 3);
});
test('normaliza SKU y rechaza duplicados sin alterar el catálogo', async () => {
  assert.equal((await api.request('/api/productos', { method: 'POST', body: { ...nuevo(), sku: ' pan-001 ' } })).status, 409);
  assert.equal((await api.request('/api/productos/p13', { method: 'PATCH', body: { sku: 'PAN-001' } })).status, 409);
  assert.equal((await api.request('/api/productos')).body.paginacion.total, 18);
});
test('actualiza nombre, mínimo y estado sobre el mismo producto de inventario', async () => {
  assert.equal((await api.request('/api/productos/p13', { method: 'PATCH', body: { nombre: 'Rol especial', stockMinimo: 10, estado: 'Inactivo' } })).status, 200);
  const existencia = (await api.request('/api/inventario/p13')).body.producto;
  assert.equal(existencia.nombre, 'Rol especial'); assert.equal(existencia.minimo, 10); assert.equal(existencia.enPos, false); assert.equal(existencia.stock, 3);
});
test('cajero solo lee productos activos sin costo y no modifica catálogo', async () => {
  await api.request('/api/productos/p13/estado', { method: 'PATCH', body: { estado: 'Inactivo' } });
  const response = await api.request('/api/productos?estado=Inactivo', { user: 'cajero' });
  assert.equal(response.body.paginacion.total, 17); assert.equal(response.body.productos[0].coste, undefined);
  assert.equal((await api.request('/api/productos/p13', { user: 'cajero' })).status, 404);
  assert.equal((await api.request('/api/productos', { method: 'POST', body: nuevo(), user: 'cajero' })).status, 403);
  assert.equal((await api.request('/api/productos', { user: null })).status, 401);
});
test('valida importes, categoría, imágenes y bloquea escritura directa de stock', async () => {
  for (const body of [{ ...nuevo(), precio: -1 }, { ...nuevo(), coste: 1.5 }, { ...nuevo(), categoria: 'inventada' }, { ...nuevo(), stock: 10 }, { ...nuevo(), imagen: 'javascript:alert(1)' }, { ...nuevo(), imagen: 'data:image/svg+xml;base64,abc' }]) {
    assert.equal((await api.request('/api/productos', { method: 'POST', body })).status, 400);
  }
  assert.equal((await api.request('/api/productos/p13', { method: 'PATCH', body: { stock: 99 } })).status, 400);
  assert.equal((await api.request('/api/productos/p13', { method: 'PATCH', body: {} })).status, 400);
});
test('admite imágenes base64 mayores que el límite global de JSON', async () => {
  const imagen = 'data:image/png;base64,' + Buffer.alloc(20000, 1).toString('base64');
  const response = await api.request('/api/productos', { method: 'POST', body: { ...nuevo(), imagen } });
  assert.equal(response.status, 201); assert.equal(response.body.producto.imagen, imagen);
});
test('dar de baja conserva la ficha y las consultas filtran y paginan', async () => {
  assert.equal((await api.request('/api/productos/p13', { method: 'DELETE' })).status, 200);
  assert.equal((await api.request('/api/productos/p13')).body.producto.estado, 'Inactivo');
  assert.equal((await api.request('/api/productos?categoria=Bebidas&porPagina=2')).body.productos.length, 2);
  assert.equal((await api.request('/api/productos?busqueda=AR%C3%81NDANOS')).body.productos[0].id, 'p23');
  assert.equal((await api.request('/api/productos/no-existe', { method: 'PATCH', body: { nombre: 'Nuevo' } })).status, 404);
});
test('creaciones simultáneas reservan SKU diferentes', async () => {
  const respuestas = await Promise.all(Array.from({ length: 4 }, () => api.request('/api/productos', { method: 'POST', body: nuevo() })));
  assert.ok(respuestas.every(r => r.status === 201)); assert.equal(new Set(respuestas.map(r => r.body.producto.sku)).size, 4);
});

test('catálogo e inventario encuentran nombres con mayúsculas acentuadas igual que el frontend', async () => {
  await api.request('/api/productos/p13', { method: 'PATCH', body: { nombre: 'ÁRBOL DE CANELA' } });
  const busqueda = encodeURIComponent('árbol');
  assert.equal((await api.request(`/api/productos?busqueda=${busqueda}`)).body.productos[0].id, 'p13');
  assert.equal((await api.request(`/api/inventario?busqueda=${busqueda}`)).body.productos[0].id, 'p13');
});
