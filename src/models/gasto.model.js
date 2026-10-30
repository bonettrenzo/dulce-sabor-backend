const { transaccion } = require('../utils/transaccion');
function gastoPublico(fila) {
  if (!fila) return null;
  return { id: String(fila.id), concepto: fila.concepto, categoria: fila.categoria, importe: fila.importe, fecha: fila.fecha,
    estado: fila.estado, responsableId: fila.responsable_id, responsable: fila.responsable, creado: fila.creado,
    anulacion: fila.estado === 'Anulado' ? { motivo: fila.motivo_anulacion, responsableId: fila.anulado_por, fecha: fila.anulado_en } : null };
}
function condiciones(filtros) {
  const partes = ['1 = 1']; const valores = [];
  if (filtros.desde) { partes.push('fecha >= ? AND fecha <= ?'); valores.push(filtros.desde, filtros.hasta); }
  if (filtros.busqueda) { partes.push('instr(normalizar(concepto), ?) > 0'); valores.push(filtros.busqueda); }
  if (filtros.categoria) { partes.push('categoria = ?'); valores.push(filtros.categoria); }
  if (filtros.estado) { partes.push('estado = ?'); valores.push(filtros.estado); }
  return { where: partes.join(' AND '), valores };
}
function crearGastoModel(db) {
  return {
    transaccion(operacion) { return transaccion(db, operacion); },
    crear(datos) {
      const resultado = db.prepare('INSERT INTO gastos (concepto, categoria, importe, fecha, responsable_id, responsable, creado) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(datos.concepto, datos.categoria, datos.importe, datos.fecha, datos.responsableId, datos.responsable, datos.creado);
      return this.obtener(resultado.lastInsertRowid);
    },
    obtener(id) { return gastoPublico(db.prepare('SELECT * FROM gastos WHERE id = ?').get(id)); },
    anular(id, motivo, actor) {
      db.prepare("UPDATE gastos SET estado = 'Anulado', motivo_anulacion = ?, anulado_por = ?, anulado_en = ? WHERE id = ?")
        .run(motivo, actor.id, new Date().toISOString(), id);
      return this.obtener(id);
    },
    contar(filtros) { const { where, valores } = condiciones(filtros); return db.prepare(`SELECT COUNT(*) AS n FROM gastos WHERE ${where}`).get(...valores).n; },
    listar(filtros, limite, offset) { const { where, valores } = condiciones(filtros); return db.prepare(`SELECT * FROM gastos WHERE ${where} ORDER BY fecha DESC, id DESC LIMIT ? OFFSET ?`).all(...valores, limite, offset).map(gastoPublico); },
  };
}
module.exports = { crearGastoModel };
