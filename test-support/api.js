const { once } = require('node:events');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { abrirDb } = require('../src/config/database');
const { crearApp } = require('../src/app');
const { cargarProductos } = require('../src/scripts/seed-productos');
async function fixture({ dbPath = ':memory:' } = {}) {
  const db = abrirDb(dbPath);
  cargarProductos(db);
  const secret = 'secreto-de-pruebas-integracion-modulos-123456';
  const hash = bcrypt.hashSync('ClavePrueba123', 4);
  const tokens = {};
  for (const [id, rol] of [['admin', 'administrador'], ['cajero', 'cajero'], ['otro', 'cajero']]) {
    db.prepare('INSERT INTO usuarios (id, nombre, email, password_hash, rol, creado) VALUES (?, ?, ?, ?, ?, ?)').run(id, id, `${id}@example.com`, hash, rol, new Date().toISOString());
    tokens[id] = jwt.sign({}, secret, { subject: id, jwtid: `sesion-${id}`, issuer: 'dulce-sabor-api', audience: 'dulce-sabor-front', expiresIn: 3600 });
    db.prepare('INSERT INTO sesiones VALUES (?, ?, ?)').run(`sesion-${id}`, id, Math.floor(Date.now() / 1000) + 3600);
  }
  const server = crearApp({ db, secret }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  return { db, tokens, base,
    async request(path, { method = 'GET', body, user = 'admin', headers = {} } = {}) {
      const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${tokens[user]}` } : {}), ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : await response.text();
      return { status: response.status, body: data, headers: response.headers };
    },
    async close() { await new Promise(resolve => server.close(resolve)); db.close(); },
  };
}
module.exports = { fixture };
