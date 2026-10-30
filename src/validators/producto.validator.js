const { objeto, texto, entero, opcion, filtrosPagina } = require('./comun.validator');
const { CATEGORIAS, ESTADOS } = require('../constants/productos');
const { HttpError } = require('../utils/http-error');
const CAMPOS = ['nombre', 'sku', 'categoria', 'precio', 'coste', 'stockMinimo', 'estado', 'imagen'];
function validarImagen(valor) {
  const imagen = texto(valor, 'imagen', 2800000, true);
  if (/^\/productos\/[^\s]+$/.test(imagen) || /^\/productos\/.+\.(png|jpe?g|webp)$/i.test(imagen)) return imagen;
  try { const url = new URL(imagen); if (['http:', 'https:'].includes(url.protocol) && imagen.length <= 2048) return imagen; } catch { /* Puede ser una imagen base64. */ }
  const match = imagen.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match || Buffer.byteLength(match[2], 'base64') > 2 * 1024 * 1024) throw new HttpError(400, 'imagen debe ser una URL HTTP, una ruta de /productos o una imagen PNG, JPEG o WebP base64 de hasta 2 MiB.');
  return imagen;
}
function validarProducto(body, parcial = false) {
  objeto(body, CAMPOS);
  if (parcial && !Object.keys(body).length) throw new HttpError(400, 'Envía al menos un cambio.');
  const datos = {};
  for (const campo of ['nombre', 'categoria', 'precio', 'coste', 'stockMinimo', 'imagen']) {
    if (!parcial && body[campo] === undefined) throw new HttpError(400, `Falta ${campo}.`);
  }
  if (body.nombre !== undefined) datos.nombre = texto(body.nombre, 'nombre', 120, true);
  if (body.categoria !== undefined) datos.categoria = opcion(body.categoria, 'categoria', CATEGORIAS);
  if (body.estado !== undefined || !parcial) datos.estado = opcion(body.estado ?? 'Activo', 'estado', ESTADOS);
  for (const campo of ['precio', 'coste', 'stockMinimo']) if (body[campo] !== undefined) datos[campo] = entero(body[campo], campo);
  if (body.sku !== undefined) {
    datos.sku = texto(body.sku, 'sku', 40, true).toUpperCase();
    if (!/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(datos.sku)) throw new HttpError(400, 'SKU inválido.');
  }
  if (body.imagen !== undefined) datos.imagen = validarImagen(body.imagen);
  return datos;
}
function filtrosProductos(query) {
  const categoria = texto(query.categoria, 'categoria');
  const estado = texto(query.estado, 'estado');
  if (categoria && categoria !== 'todas') opcion(categoria, 'categoria', CATEGORIAS);
  if (estado && estado !== 'todos') opcion(estado, 'estado', ESTADOS);
  return { ...filtrosPagina(query), categoria: categoria === 'todas' ? '' : categoria, estado: estado === 'todos' ? '' : estado };
}
module.exports = { validarProducto, filtrosProductos };
