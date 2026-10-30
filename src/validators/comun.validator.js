const { HttpError } = require('../utils/http-error');
const { fechaColombia } = require('../utils/fecha');
function objeto(body, campos) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Envía un objeto JSON.');
  const desconocidos = Object.keys(body).filter(campo => !campos.includes(campo));
  if (desconocidos.length) throw new HttpError(400, `Campos no permitidos: ${desconocidos.join(', ')}.`);
}
function texto(valor, campo, maximo = 100, obligatorio = false) {
  if (valor === undefined && !obligatorio) return '';
  if (typeof valor !== 'string' || valor.trim().length > maximo || (obligatorio && !valor.trim())) {
    throw new HttpError(400, `${campo} debe ser un texto ${obligatorio ? 'no vacío ' : ''}de máximo ${maximo} caracteres.`);
  }
  return valor.trim();
}
function entero(valor, campo, minimo = 0, maximo = 2147483647) {
  if (!Number.isSafeInteger(valor) || valor < minimo || valor > maximo) throw new HttpError(400, `${campo} debe ser un entero entre ${minimo} y ${maximo}.`);
  return valor;
}
function opcion(valor, campo, opciones) {
  if (!opciones.includes(valor)) throw new HttpError(400, `${campo} inválido.`);
  return valor;
}
function filtrosPagina(query, defecto = 6) {
  const leer = (campo, valor, maximo) => {
    if (query[campo] === undefined) return valor;
    if (typeof query[campo] !== 'string' || !/^[1-9]\d*$/.test(query[campo])) throw new HttpError(400, `${campo} debe ser un entero positivo.`);
    return entero(Number(query[campo]), campo, 1, maximo);
  };
  return { pagina: leer('pagina', 1, 1000000), porPagina: leer('porPagina', defecto, 100), busqueda: texto(query.busqueda, 'busqueda').toLowerCase() };
}
function validarFecha(valor, campo) {
  const fecha = texto(valor, campo, 10, true);
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(fecha) || fecha > '9998-12-31' ||
      !Number.isFinite(Date.parse(`${fecha}T00:00:00Z`)) || new Date(`${fecha}T00:00:00Z`).toISOString().slice(0, 10) !== fecha) {
    throw new HttpError(400, `${campo} debe ser una fecha válida YYYY-MM-DD entre 1000 y 9998.`);
  }
  return fecha;
}
function rangoFechas(query, { defecto = false, maxDias = 366 } = {}) {
  if (query.desde === undefined && query.hasta === undefined && !defecto) return {};
  const desde = validarFecha(query.desde ?? query.hasta ?? fechaColombia(), 'desde');
  const hasta = validarFecha(query.hasta ?? query.desde ?? desde, 'hasta');
  const inicio = new Date(`${desde}T00:00:00-05:00`);
  const fin = new Date(`${hasta}T00:00:00-05:00`);
  fin.setUTCDate(fin.getUTCDate() + 1);
  const dias = (fin - inicio) / 86400000;
  if (dias < 1 || dias > maxDias) throw new HttpError(400, `El rango debe tener entre 1 y ${maxDias} días.`);
  return { desde, hasta, inicio: inicio.toISOString(), fin: fin.toISOString() };
}
module.exports = { objeto, texto, entero, opcion, filtrosPagina, validarFecha, rangoFechas };
