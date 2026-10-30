const { objeto, texto, entero, filtrosPagina, rangoFechas, validarFecha, opcion } = require('./comun.validator');
const { fechaColombia } = require('../utils/fecha');
function validarGasto(body) {
  objeto(body, ['concepto', 'categoria', 'importe', 'fecha']);
  return { concepto: texto(body.concepto, 'concepto', 200, true), categoria: texto(body.categoria ?? 'General', 'categoria', 60, true),
    importe: entero(body.importe, 'importe', 1), fecha: validarFecha(body.fecha ?? fechaColombia(), 'fecha') };
}
function filtrosGastos(query) {
  const estado = query.estado === undefined ? 'Registrado' : texto(query.estado, 'estado');
  opcion(estado, 'estado', ['Registrado', 'Anulado', 'todos']);
  return { ...filtrosPagina(query, 8), ...rangoFechas(query), categoria: texto(query.categoria, 'categoria', 60), estado: estado === 'todos' ? '' : estado };
}
function validarAnulacion(body) { objeto(body, ['motivo']); return texto(body.motivo, 'motivo', 200, true); }
module.exports = { validarGasto, filtrosGastos, validarAnulacion };
