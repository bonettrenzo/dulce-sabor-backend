const { createHash } = require('node:crypto');
const { HttpError } = require('../utils/http-error');
const { paginacion } = require('../utils/paginacion');
const { validarVenta, filtrosVentas } = require('../validators/venta.validator');
function ventaPublica(venta, usuario) {
  if (usuario.rol === 'administrador') return venta;
  return { ...venta, items: venta.items.map(({ coste, ...item }) => item) };
}
function crearVentaService({ ventas, productos, inventario, movimientos }) {
  return {
    crear(body, usuario, clave) {
      const datos = validarVenta(body, clave);
      const hash = createHash('sha256').update(JSON.stringify({ items: datos.items, metodo: datos.metodo, recibido: datos.recibido })).digest('hex');
      return inventario.transaccion(() => {
        const existente = datos.clave && ventas.buscarPorClave(usuario.id, datos.clave);
        if (existente) {
          if (existente.solicitud_hash !== hash) throw new HttpError(409, 'La clave de idempotencia ya fue usada para otra venta.');
          return { venta: ventaPublica(ventas.obtener(existente.id), usuario), repetida: true };
        }
        const items = datos.items.map(item => {
          const producto = productos.buscarPorId(item.id);
          if (!producto || producto.estado !== 'Activo') throw new HttpError(404, 'Producto no disponible.');
          if (producto.stock < item.cantidad) throw new HttpError(409, `Stock insuficiente: ${producto.nombre}.`);
          return { ...producto, cantidad: item.cantidad };
        });
        const importe = items.reduce((total, item) => total + item.precio * item.cantidad, 0);
        const costo = items.reduce((total, item) => total + item.coste * item.cantidad, 0);
        if (!Number.isSafeInteger(importe) || !Number.isSafeInteger(costo)) throw new HttpError(400, 'El importe excede el máximo permitido.');
        if (datos.metodo === 'efectivo' && datos.recibido < importe) throw new HttpError(400, 'El efectivo recibido es insuficiente.');
        const cambio = datos.metodo === 'efectivo' ? datos.recibido - importe : 0;
        const fecha = new Date().toISOString();
        const id = ventas.crear({ cajeroId: usuario.id, cajero: usuario.nombre, fecha, metodo: datos.metodo, importe, costo, recibido: datos.recibido, cambio, clave: datos.clave, hash });
        for (const item of items) {
          ventas.agregarItem(id, item);
          const saldo = item.stock - item.cantidad;
          inventario.actualizarStock(item.id, saldo);
          movimientos.crear({ productoId: item.id, producto: item.nombre, sku: item.sku, tipo: 'venta', cambio: -item.cantidad,
            saldo, stockAnterior: item.stock, motivo: 'Venta en punto de venta', responsableId: usuario.id, responsable: usuario.nombre, fecha, ventaId: id });
        }
        return { venta: ventaPublica(ventas.obtener(id), usuario), repetida: false };
      });
    },
    obtener(id, usuario) {
      if (!/^[1-9]\d*$/.test(id)) throw new HttpError(404, 'Venta no encontrada.');
      const venta = ventas.obtener(id);
      if (!venta || (usuario.rol !== 'administrador' && venta.cajeroId !== usuario.id)) throw new HttpError(404, 'Venta no encontrada.');
      return ventaPublica(venta, usuario);
    },
    listar(query, usuario) {
      const filtros = filtrosVentas(query, usuario);
      const pagina = paginacion(ventas.contar(filtros), filtros.pagina, filtros.porPagina);
      return { ventas: ventas.listar(filtros, pagina.porPagina, (pagina.pagina - 1) * pagina.porPagina).map(v => ventaPublica(v, usuario)), paginacion: pagina };
    },
    resumen(query, usuario) { return ventas.resumen(filtrosVentas(query, usuario, true)); },
    opciones() { return { cajeros: ventas.opciones(), metodos: ['efectivo', 'tarjeta'], sucursal: 'Sede principal', moneda: 'COP' }; },
  };
}
module.exports = { crearVentaService };
