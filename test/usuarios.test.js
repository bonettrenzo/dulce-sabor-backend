const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('../test-support/api');
let api;
beforeEach(async () => { api = await fixture(); }); afterEach(async () => { await api.close(); });
const nuevo = () => ({ nombre: 'Nueva cajera', email: 'NUEVA@example.com', password: 'ClaveNueva123', rol: 'cajero', estado: 'Activo' });
const crear = body => api.request('/api/usuarios', { method: 'POST', body });
test('solo administradores gestionan usuarios y nunca se devuelven hashes', async () => {
  assert.equal((await api.request('/api/usuarios', { user: 'cajero' })).status, 403);
  assert.equal((await api.request('/api/usuarios', { user: null })).status, 401);
  const usuarios = (await api.request('/api/usuarios')).body.usuarios;
  assert.equal(usuarios.length, 3); assert.ok(usuarios.every(u => u.password === undefined && u.password_hash === undefined));
});
test('crea cajeros o administradores normalizando correo y valida duplicados', async () => {
  const response = await crear(nuevo()); assert.equal(response.status, 201); assert.equal(response.body.user.email, 'nueva@example.com');
  assert.equal((await crear(nuevo())).status, 409);
  const administrador = await crear({ ...nuevo(), email: 'admin2@example.com', rol: 'administrador' }); assert.equal(administrador.body.user.rol, 'administrador');
  assert.equal((await crear({ ...nuevo(), email: 'otro@example.com', rol: 'superadmin' })).status, 400);
});
test('no permite desactivar ni degradar al último administrador por ninguna ruta', async () => {
  for (const path of ['/api/usuarios/admin', '/api/usuarios/admin/estado']) assert.equal((await api.request(path, { method: 'PATCH', body: { estado: 'Inactivo' } })).status, 409);
  assert.equal((await api.request('/api/usuarios/admin', { method: 'PATCH', body: { rol: 'cajero' } })).status, 409);
  assert.equal((await api.request('/api/usuarios/admin', { method: 'DELETE' })).status, 409);
  assert.equal((await api.request('/api/auth/me')).status, 200);
});
test('desactivar y reactivar no revive tokens anteriores', async () => {
  assert.equal((await api.request('/api/usuarios/cajero/estado', { method: 'PATCH', body: { estado: 'Inactivo' } })).status, 200);
  assert.equal((await api.request('/api/auth/me', { user: 'cajero' })).status, 401);
  assert.equal((await api.request('/api/usuarios/cajero/estado', { method: 'PATCH', body: { estado: 'Activo' } })).status, 200);
  assert.equal((await api.request('/api/auth/me', { user: 'cajero' })).status, 401);
});
test('actualizar contraseña revoca sesiones y permite login con la nueva clave', async () => {
  assert.equal((await api.request('/api/usuarios/cajero', { method: 'PATCH', body: { password: 'OtraClave123' } })).status, 200);
  assert.equal((await api.request('/api/auth/me', { user: 'cajero' })).status, 401);
  const login = await api.request('/api/auth/login', { method: 'POST', body: { email: 'cajero@example.com', password: 'OtraClave123' } });
  assert.equal(login.status, 200); assert.ok(login.body.token);
});
test('contraseña vacía conserva la actual, correo duplicado no modifica la cuenta', async () => {
  const anterior = api.db.prepare("SELECT password_hash FROM usuarios WHERE id = 'cajero'").get().password_hash;
  assert.equal((await api.request('/api/usuarios/cajero', { method: 'PATCH', body: { nombre: 'Nuevo nombre', password: '' } })).status, 200);
  assert.equal(api.db.prepare("SELECT password_hash FROM usuarios WHERE id = 'cajero'").get().password_hash, anterior);
  assert.equal((await api.request('/api/usuarios/cajero', { method: 'PATCH', body: { email: 'ADMIN@example.com' } })).status, 409);
  assert.equal((await api.request('/api/usuarios/no-existe')).status, 404);
});
test('elimina cuentas sin operaciones y bloquea eliminar responsables del historial', async () => {
  const movimiento = { productoId: 'p13', tipo: 'entrada', cantidad: 1, motivo: 'Proveedor' };
  await api.request('/api/inventario/movimientos', { method: 'POST', body: movimiento });
  await api.request('/api/ventas', { method: 'POST', user: 'cajero', body: { metodo: 'tarjeta', items: [{ id: 'p3', cantidad: 1 }] } });
  assert.equal((await api.request('/api/usuarios/cajero', { method: 'DELETE' })).status, 409);
  assert.equal((await api.request('/api/usuarios/otro', { method: 'DELETE' })).status, 200);
  assert.equal((await api.request('/api/auth/me', { user: 'otro' })).status, 401);
});
test('dos administradores no pueden desactivarse entre sí dejando cero activos', async () => {
  api.db.prepare("UPDATE usuarios SET rol = 'administrador' WHERE id = 'otro'").run();
  const resultados = await Promise.all([
    api.request('/api/usuarios/otro/estado', { method: 'PATCH', body: { estado: 'Inactivo' } }),
    api.request('/api/usuarios/admin/estado', { method: 'PATCH', body: { estado: 'Inactivo' }, user: 'otro' }),
  ]);
  assert.ok(resultados.some(r => r.status === 200));
  assert.equal(api.db.prepare("SELECT COUNT(*) AS n FROM usuarios WHERE rol = 'administrador' AND estado = 'Activo'").get().n, 1);
});
test('filtros y resumen devuelven los indicadores de usuarios del frontend', async () => {
  assert.equal((await api.request('/api/usuarios?rol=cajero&porPagina=1')).body.paginacion.total, 2);
  assert.equal((await api.request('/api/usuarios?busqueda=ADMIN')).body.usuarios[0].id, 'admin');
  const resumen = (await api.request('/api/usuarios/resumen')).body.resumen;
  assert.equal(resumen.total, 3); assert.equal(resumen.activos, 3); assert.equal(resumen.admins, 1);
  assert.equal((await api.request('/api/usuarios?estado=inventado')).status, 400);
});
