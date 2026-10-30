const { horaColombia } = require('../utils/fecha');
function condicionesVenta(filtros, alias = '') {
  const c = alias ? `${alias}.` : '';
  const partes = ['1 = 1']; const valores = [];
  if (filtros.inicio) { partes.push(`${c}fecha >= ? AND ${c}fecha < ?`); valores.push(filtros.inicio, filtros.fin); }
  if (filtros.cajeroId) { partes.push(`${c}cajero_id = ?`); valores.push(filtros.cajeroId); }
  if (filtros.metodo) { partes.push(`${c}metodo = ?`); valores.push(filtros.metodo); }
  if (filtros.busqueda) { partes.push(`instr(lower('DS-' || printf('%04d', ${c}id)), ?) > 0`); valores.push(filtros.busqueda); }
  return { where: partes.join(' AND '), valores };
}
function crearVentaModel(db) {
  function detalle(fila) {
    if (!fila) return null;
    const items = db.prepare('SELECT producto_id AS id, nombre, sku, precio, coste, cantidad FROM venta_items WHERE venta_id = ? ORDER BY id').all(fila.id);
    return { id: String(fila.id), folio: `DS-${String(fila.id).padStart(4, '0')}`, fecha: fila.fecha, hora: horaColombia(fila.fecha),
      cajeroId: fila.cajero_id, cajero: fila.cajero, metodo: fila.metodo, importe: fila.importe, recibido: fila.recibido, cambio: fila.cambio, items };
  }
  return {
    crear(venta) {
      const resultado = db.prepare(`INSERT INTO ventas (cajero_id, cajero, fecha, metodo, importe, costo_total, recibido, cambio, clave_idempotencia, solicitud_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(venta.cajeroId, venta.cajero, venta.fecha, venta.metodo, venta.importe, venta.costo, venta.recibido, venta.cambio, venta.clave, venta.hash);
      return String(resultado.lastInsertRowid);
    },
    agregarItem(ventaId, item) { db.prepare('INSERT INTO venta_items (venta_id, producto_id, nombre, sku, precio, coste, cantidad) VALUES (?, ?, ?, ?, ?, ?, ?)').run(ventaId, item.id, item.nombre, item.sku, item.precio, item.coste, item.cantidad); },
    buscarPorClave(usuarioId, clave) { return db.prepare('SELECT id, solicitud_hash FROM ventas WHERE cajero_id = ? AND clave_idempotencia = ?').get(usuarioId, clave); },
    obtener(id) { return detalle(db.prepare('SELECT * FROM ventas WHERE id = ?').get(id)); },
    contar(filtros) { const { where, valores } = condicionesVenta(filtros); return db.prepare(`SELECT COUNT(*) AS total FROM ventas WHERE ${where}`).get(...valores).total; },
    listar(filtros, limite, offset) { const { where, valores } = condicionesVenta(filtros); return db.prepare(`SELECT * FROM ventas WHERE ${where} ORDER BY fecha DESC, id DESC LIMIT ? OFFSET ?`).all(...valores, limite, offset).map(detalle); },
    resumen(filtros) {
      const { where, valores } = condicionesVenta(filtros);
      const resumen = db.prepare(`SELECT COUNT(*) AS ventas, COALESCE(SUM(importe), 0) AS ingresos FROM ventas WHERE ${where}`).get(...valores);
      const porMetodo = db.prepare(`SELECT metodo, COUNT(*) AS ventas, SUM(importe) AS ingresos FROM ventas WHERE ${where} GROUP BY metodo ORDER BY metodo`).all(...valores);
      return { ...resumen, ticketPromedio: resumen.ventas ? resumen.ingresos / resumen.ventas : 0, porMetodo };
    },
    opciones() { return db.prepare('SELECT id, nombre, estado FROM usuarios ORDER BY nombre, id').all(); },
  };
}
module.exports = { crearVentaModel, condicionesVenta };
