const { randomUUID } = require('node:crypto');
const { HttpError } = require('../utils/http-error');
const { paginacion } = require('../utils/paginacion');
const { validarProducto, filtrosProductos } = require('../validators/producto.validator');
const { PREFIJOS, CATEGORIAS, ESTADOS } = require('../constants/productos');
const { opcion, objeto } = require('../validators/comun.validator');
function productoPublico(producto, usuario) {
  if (usuario.rol === 'administrador') return producto;
  const { coste, ...publico } = producto;
  return publico;
}
function crearProductoService({ productos }) {
  function obtener(id, usuario) {
    const producto = productos.buscarPorId(id);
    if (!producto || (usuario.rol !== 'administrador' && producto.estado !== 'Activo')) throw new HttpError(404, 'Producto no encontrado.');
    return productoPublico(producto, usuario);
  }
  return {
    listar(query, usuario) {
      const filtros = filtrosProductos(query);
      if (usuario.rol !== 'administrador') filtros.estado = 'Activo';
      const pagina = paginacion(productos.contar(filtros), filtros.pagina, filtros.porPagina);
      return { productos: productos.listar(filtros, pagina.porPagina, (pagina.pagina - 1) * pagina.porPagina).map(p => productoPublico(p, usuario)), paginacion: pagina };
    },
    obtener,
    opciones() { return { categorias: CATEGORIAS, estados: ESTADOS }; },
    siguienteSku(categoria) { opcion(categoria, 'categoria', CATEGORIAS); return productos.siguienteSku(PREFIJOS[categoria]); },
    crear(body) {
      const datos = validarProducto(body);
      return productos.transaccion(() => {
        const sku = datos.sku || productos.siguienteSku(PREFIJOS[datos.categoria]);
        if (productos.buscarPorSku(sku)) throw new HttpError(409, 'Ya existe un producto con ese SKU.');
        const producto = { ...datos, id: randomUUID(), sku, stock: 0 };
        productos.insertarSiNoExiste(producto);
        return productos.buscarPorId(producto.id);
      });
    },
    actualizar(id, body) {
      const datos = validarProducto(body, true);
      return productos.transaccion(() => {
        if (!productos.buscarPorId(id)) throw new HttpError(404, 'Producto no encontrado.');
        const otro = datos.sku && productos.buscarPorSku(datos.sku);
        if (otro && otro.id !== id) throw new HttpError(409, 'Ya existe un producto con ese SKU.');
        return productos.actualizar(id, datos);
      });
    },
    cambiarEstado(id, body) {
      objeto(body, ['estado']); opcion(body.estado, 'estado', ESTADOS);
      if (!productos.buscarPorId(id)) throw new HttpError(404, 'Producto no encontrado.');
      return productos.actualizar(id, { estado: body.estado });
    },
  };
}
module.exports = { crearProductoService };
