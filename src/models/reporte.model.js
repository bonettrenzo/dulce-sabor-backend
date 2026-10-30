const { condicionesVenta } = require('./venta.model');
const { transaccion } = require('../utils/transaccion');
function crearReporteModel(db) {
  return {
    leer(operacion) { return transaccion(db, operacion, true); },
    totales(filtros) {
      const { where, valores } = condicionesVenta(filtros);
      return db.prepare(`SELECT COUNT(*) AS ventas, COALESCE(SUM(importe), 0) AS ingresos, COALESCE(SUM(costo_total), 0) AS costoProductosVendidos FROM ventas WHERE ${where}`).get(...valores);
    },
    serie(filtros) {
      const { where, valores } = condicionesVenta(filtros);
      return db.prepare(`SELECT date(fecha, '-5 hours') AS fecha, COUNT(*) AS ventas, SUM(importe) AS ingresos, SUM(costo_total) AS costoProductosVendidos
        FROM ventas WHERE ${where} GROUP BY date(fecha, '-5 hours') ORDER BY fecha`).all(...valores);
    },
    porMetodo(filtros) {
      const { where, valores } = condicionesVenta(filtros);
      return db.prepare(`SELECT metodo AS valor, COUNT(*) AS ventas, SUM(importe) AS ingresos FROM ventas WHERE ${where} GROUP BY metodo ORDER BY metodo`).all(...valores);
    },
    porCajero(filtros) {
      const { where, valores } = condicionesVenta(filtros, 'v');
      return db.prepare(`SELECT v.cajero_id AS id, u.nombre, COUNT(*) AS ventas, SUM(v.importe) AS ingresos FROM ventas v JOIN usuarios u ON u.id = v.cajero_id
        WHERE ${where} GROUP BY v.cajero_id, u.nombre ORDER BY ingresos DESC, v.cajero_id`).all(...valores);
    },
    topProductos(filtros) {
      const { where, valores } = condicionesVenta(filtros, 'v');
      return db.prepare(`SELECT i.producto_id AS id, p.nombre, SUM(i.cantidad) AS cantidad, SUM(i.precio * i.cantidad) AS ingresos
        FROM venta_items i JOIN ventas v ON v.id = i.venta_id JOIN productos p ON p.id = i.producto_id
        WHERE ${where} GROUP BY i.producto_id, p.nombre ORDER BY ingresos DESC, i.producto_id LIMIT 8`).all(...valores);
    },
    gastos(filtros) { return db.prepare("SELECT COALESCE(SUM(importe), 0) AS total FROM gastos WHERE estado = 'Registrado' AND fecha >= ? AND fecha <= ?").get(filtros.desde, filtros.hasta).total; },
  };
}
module.exports = { crearReporteModel };
