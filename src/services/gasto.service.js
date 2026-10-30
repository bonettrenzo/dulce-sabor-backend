const { HttpError } = require('../utils/http-error');
const { paginacion } = require('../utils/paginacion');
const { validarGasto, filtrosGastos, validarAnulacion } = require('../validators/gasto.validator');
function crearGastoService({ gastos }) {
  function obtener(id) {
    if (!/^[1-9]\d*$/.test(String(id))) throw new HttpError(404, 'Gasto no encontrado.');
    const gasto = gastos.obtener(id);
    if (!gasto) throw new HttpError(404, 'Gasto no encontrado.');
    return gasto;
  }
  return {
    obtener,
    crear(body, actor) { const datos = validarGasto(body); return gastos.crear({ ...datos, responsableId: actor.id, responsable: actor.nombre, creado: new Date().toISOString() }); },
    listar(query) {
      const filtros = filtrosGastos(query); const pagina = paginacion(gastos.contar(filtros), filtros.pagina, filtros.porPagina);
      return { gastos: gastos.listar(filtros, pagina.porPagina, (pagina.pagina - 1) * pagina.porPagina), paginacion: pagina };
    },
    anular(id, body, actor) {
      const motivo = validarAnulacion(body);
      return gastos.transaccion(() => {
        const gasto = obtener(id);
        if (gasto.estado === 'Anulado') throw new HttpError(409, 'El gasto ya está anulado.');
        return gastos.anular(id, motivo, actor);
      });
    },
  };
}
module.exports = { crearGastoService };
