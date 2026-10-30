const { createHash } = require('node:crypto');
const { HttpError } = require('../utils/http-error');
const { paginacion } = require('../utils/paginacion');
const { MOTIVOS_ENTRADA, MOTIVOS_AJUSTE, MAX_STOCK } = require('../constants/inventario');
const { validarFiltrosInventario, validarFiltrosMovimientos, validarMovimiento } = require('../validators/inventario.validator');

function crearInventarioService({ inventario, movimientos }) {
  return {
    listar(query) {
      const filtros = validarFiltrosInventario(query);
      const pagina = paginacion(inventario.contar(filtros), filtros.pagina, filtros.porPagina);
      const productos = inventario.listar(filtros, pagina.porPagina, (pagina.pagina - 1) * pagina.porPagina);
      return { productos, paginacion: pagina };
    },
    obtener(id) {
      const producto = inventario.buscarPorId(id);
      if (!producto) throw new HttpError(404, 'Producto no encontrado.');
      return producto;
    },
    resumen() { return inventario.resumen(); },
    alertas() { return inventario.alertas(); },
    opciones() {
      return { categorias: inventario.categorias(), motivosEntrada: MOTIVOS_ENTRADA, motivosAjuste: MOTIVOS_AJUSTE };
    },
    listarMovimientos(query) {
      const filtros = validarFiltrosMovimientos(query);
      const pagina = paginacion(movimientos.contar(filtros), filtros.pagina, filtros.porPagina);
      return {
        movimientos: movimientos.listar(filtros, pagina.porPagina, (pagina.pagina - 1) * pagina.porPagina),
        paginacion: pagina, desde: filtros.desde, hasta: filtros.hasta,
      };
    },
    registrarMovimiento(body, responsable, clave) {
      const datos = validarMovimiento(body);
      if (clave !== undefined && (typeof clave !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(clave))) {
        throw new HttpError(400, 'Idempotency-Key debe tener entre 8 y 128 letras, números, guiones o guiones bajos.');
      }
      const { productoId, cantidad, tipo, motivo } = datos;
      const hash = createHash('sha256').update(JSON.stringify({ productoId, cantidad, tipo, motivo })).digest('hex');
      return inventario.transaccion(() => {
        // BEGIN IMMEDIATE serializa la consulta y el registro de la clave junto al stock.
        const existente = clave === undefined ? null : inventario.buscarOperacion(responsable.id, clave);
        if (existente) {
          if (existente.solicitud_hash !== hash) throw new HttpError(409, 'La clave de idempotencia ya fue usada para otro movimiento.');
          const movimiento = movimientos.buscarPorId(existente.movimiento_id);
          return { movimiento, producto: inventario.buscarPorId(movimiento.productoId), repetida: true };
        }
        const producto = inventario.buscarPorId(datos.productoId);
        if (!producto) throw new HttpError(404, 'Producto no encontrado.');
        const stock = datos.tipo === 'entrada' ? producto.stock + datos.cantidad : datos.cantidad;
        if (stock > MAX_STOCK) throw new HttpError(400, 'La entrada supera el stock máximo permitido.');
        inventario.actualizarStock(producto.id, stock);
        const movimiento = movimientos.crear({
          productoId: producto.id, producto: producto.nombre, sku: producto.sku,
          tipo: datos.tipo, cambio: stock - producto.stock, saldo: stock, stockAnterior: producto.stock,
          motivo: datos.motivo, responsableId: responsable.id, responsable: responsable.nombre,
          fecha: new Date().toISOString(),
        });
        if (clave !== undefined) inventario.guardarOperacion({
          usuarioId: responsable.id, clave, hash, movimientoId: movimiento.id.slice('mov-'.length),
        });
        return { movimiento, producto: inventario.buscarPorId(producto.id), ...(clave === undefined ? {} : { repetida: false }) };
      });
    },
  };
}
module.exports = { crearInventarioService };
