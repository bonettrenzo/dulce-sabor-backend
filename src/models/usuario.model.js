const { transaccion } = require('../utils/transaccion');
function condiciones(filtros) {
  const partes = ['1 = 1']; const valores = [];
  if (filtros.busqueda) { partes.push('(instr(normalizar(nombre), ?) > 0 OR instr(normalizar(email), ?) > 0)'); valores.push(filtros.busqueda, filtros.busqueda); }
  for (const campo of ['rol', 'estado']) if (filtros[campo]) { partes.push(`${campo} = ?`); valores.push(filtros[campo]); }
  return { where: partes.join(' AND '), valores };
}
function crearUsuarioModel(db) {
  return {
    transaccion(operacion) { return transaccion(db, operacion); },
    contarAdministradoresActivos() { return db.prepare("SELECT COUNT(*) AS n FROM usuarios WHERE rol = 'administrador' AND estado = 'Activo'").get().n; },
    actualizar(id, datos) {
      const campos = ['nombre', 'email', 'rol', 'estado'];
      const valores = campos.map(campo => datos[campo]);
      const setters = campos.map(campo => `${campo} = ?`);
      if (datos.passwordHash !== undefined) { setters.push('password_hash = ?'); valores.push(datos.passwordHash); }
      db.prepare(`UPDATE usuarios SET ${setters.join(', ')} WHERE id = ?`).run(...valores, id);
      return this.buscarPorId(id);
    },
    revocarSesiones(id) { db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').run(id); },
    eliminar(id) { db.prepare('DELETE FROM usuarios WHERE id = ?').run(id); },
    tieneHistorial(id) { return Boolean(db.prepare('SELECT EXISTS(SELECT 1 FROM ventas WHERE cajero_id = ?) OR EXISTS(SELECT 1 FROM movimientos_inventario WHERE responsable_id = ?) OR EXISTS(SELECT 1 FROM gastos WHERE responsable_id = ? OR anulado_por = ?) AS tiene').get(id, id, id, id).tiene); },
    contar(filtros) { const { where, valores } = condiciones(filtros); return db.prepare(`SELECT COUNT(*) AS total FROM usuarios WHERE ${where}`).get(...valores).total; },
    listar(filtros, limite, offset) { const { where, valores } = condiciones(filtros); return db.prepare(`SELECT * FROM usuarios WHERE ${where} ORDER BY creado DESC, id LIMIT ? OFFSET ?`).all(...valores, limite, offset); },
    resumen() { return db.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(estado = 'Activo'), 0) AS activos, COALESCE(SUM(estado = 'Inactivo'), 0) AS inactivos,
      COALESCE(SUM(rol = 'administrador'), 0) AS admins, COALESCE(SUM(rol = 'cajero'), 0) AS cajeros FROM usuarios`).get(); },
    buscarPorId(id) {
      return db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id);
    },
    buscarPorEmail(email) {
      return db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
    },
    crear({ id, nombre, email, passwordHash, rol, estado = 'Activo', creado }) {
      const resultado = db.prepare(`
        INSERT INTO usuarios (id, nombre, email, password_hash, rol, estado, creado)
        VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING
      `).run(id, nombre, email, passwordHash, rol, estado, creado);
      return resultado.changes ? this.buscarPorId(id) : null;
    },
    actualizarUltimoAcceso(id, fecha) {
      db.prepare('UPDATE usuarios SET ultimo_acceso = ? WHERE id = ?').run(fecha, id);
    },
  };
}

function usuarioPublico(usuario) {
  return {
    id: usuario.id, nombre: usuario.nombre, email: usuario.email,
    rol: usuario.rol, estado: usuario.estado,
    creado: usuario.creado, ultimoAcceso: usuario.ultimo_acceso,
  };
}

module.exports = { crearUsuarioModel, usuarioPublico };
