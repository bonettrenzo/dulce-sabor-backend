const { filtrosVentas } = require('../validators/venta.validator');
const { fechaColombia } = require('../utils/fecha');
function desplazar(fecha, dias) {
  const resultado = new Date(`${fecha}T12:00:00Z`);
  resultado.setUTCDate(resultado.getUTCDate() + dias);
  return resultado.toISOString().slice(0, 10);
}
function celda(valor) {
  let texto = valor == null ? '' : String(valor);
  if (typeof valor === 'string' && /^[=+@\-\t\r]/.test(texto)) texto = "'" + texto;
  return '"' + texto.replaceAll('"', '""') + '"';
}
function porcentaje(valor, base) { return base ? Number((valor / base * 100).toFixed(2)) : 0; }
function crearReporteService({ reportes, inventario, ventas }) {
  function generar(query) {
    const hoy = fechaColombia();
    const rango = query.desde === undefined && query.hasta === undefined ? { desde: desplazar(hoy, -6), hasta: hoy } : {};
    const filtros = filtrosVentas({ ...query, ...rango }, { rol: 'administrador' }, true);
    const totales = reportes.totales(filtros); const gastosDelPeriodo = reportes.gastos(filtros);
    const filtrado = Boolean(filtros.cajeroId || filtros.metodo || filtros.busqueda);
    const utilidadBruta = totales.ingresos - totales.costoProductosVendidos;
    const utilidad = filtrado ? null : utilidadBruta - gastosDelPeriodo;
    const balance = { ingresos: totales.ingresos, costoProductosVendidos: totales.costoProductosVendidos,
      gastosOperativos: filtrado ? null : gastosDelPeriodo, gastosDelPeriodo, gastosAsignados: !filtrado,
      utilidadBruta, margenBruto: porcentaje(utilidadBruta, totales.ingresos),
      utilidad, margen: filtrado ? null : porcentaje(utilidad, totales.ingresos) };
    const dias = new Map(reportes.serie(filtros).map(dia => [dia.fecha, dia])); const serie = [];
    for (let fecha = filtros.desde; fecha <= filtros.hasta; fecha = desplazar(fecha, 1)) {
      const dia = dias.get(fecha) || { fecha, ventas: 0, ingresos: 0, costoProductosVendidos: 0 };
      serie.push({ ...dia, valor: dia.ingresos, etiqueta: new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', weekday: 'short', day: 'numeric' }).format(new Date(`${fecha}T12:00:00Z`)) });
    }
    return { desde: filtros.desde, hasta: filtros.hasta, zonaHoraria: 'America/Bogota',
      resumen: { ...totales, ticketPromedio: totales.ventas ? totales.ingresos / totales.ventas : 0, utilidadBruta }, balance, serie,
      porMetodo: reportes.porMetodo(filtros).map(item => ({ ...item, etiqueta: item.valor === 'efectivo' ? 'Efectivo' : 'Tarjeta', participacion: porcentaje(item.ingresos, totales.ingresos) })),
      porCajero: reportes.porCajero(filtros), topProductos: reportes.topProductos(filtros) };
  }
  return {
    generar(query) { return reportes.leer(() => generar(query)); },
    dashboard() {
      return reportes.leer(() => {
        const hoy = fechaColombia(); const mes = generar({ desde: `${hoy.slice(0,7)}-01`, hasta: hoy });
        const dia = generar({ desde: hoy, hasta: hoy }); const semana = generar({});
        const actual = new Date(`${hoy}T12:00:00Z`); const y = actual.getUTCFullYear(); const m = actual.getUTCMonth();
        const ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate();
        const desdeAnterior = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0,10);
        const hastaAnterior = new Date(Date.UTC(y, m - 1, Math.min(actual.getUTCDate(), ultimo))).toISOString().slice(0,10);
        const anterior = generar({ desde: desdeAnterior, hasta: hastaAnterior });
        const base = anterior.resumen.ingresos; const ingresos = mes.resumen.ingresos;
        const comparacion = base ? porcentaje(ingresos - base, base) : (ingresos ? null : 0);
        const filtrosHoy = filtrosVentas({ desde: hoy, hasta: hoy }, { rol: 'administrador' }, true);
        return { fecha: hoy, moneda: 'COP', sucursal: 'Sede principal', resumenDia: dia.resumen,
          resumenMes: { ...mes.resumen, comparacion, ingresosAnterior: base, periodoAnterior: { desde: desdeAnterior, hasta: hastaAnterior } },
          serieSemanal: semana.serie, balanceMes: mes.balance, inventario: inventario.resumen(), alertas: inventario.alertas(),
          ultimasVentas: ventas.listar(filtrosHoy, 5, 0) };
      });
    },
    exportar(query) {
      const reporte = reportes.leer(() => generar(query)); const b = reporte.balance;
      const filas = [ ['Reporte de ventas', reporte.desde, reporte.hasta], [], ['Fecha', 'Ventas', 'Ingresos COP', 'Costo productos COP', 'Utilidad bruta COP'],
        ...reporte.serie.map(d => [d.fecha, d.ventas, d.ingresos, d.costoProductosVendidos, d.ingresos - d.costoProductosVendidos]),
        [], ['Balance', 'Valor COP'], ['Ingresos', b.ingresos], ['Costo productos', b.costoProductosVendidos], ['Gastos operativos asignados', b.gastosOperativos],
        ['Utilidad bruta', b.utilidadBruta], ['Utilidad neta', b.utilidad], [], ['Método', 'Ventas', 'Ingresos COP'],
        ...reporte.porMetodo.map(i => [i.etiqueta, i.ventas, i.ingresos]), [], ['Cajero', 'Ventas', 'Ingresos COP'],
        ...reporte.porCajero.map(i => [i.nombre, i.ventas, i.ingresos]), [], ['Producto', 'Unidades', 'Ingresos COP'],
        ...reporte.topProductos.map(i => [i.nombre, i.cantidad, i.ingresos]) ];
      return { nombre: `reporte-${reporte.desde}-a-${reporte.hasta}.csv`, contenido: '\uFEFF' + filas.map(fila => fila.map(celda).join(';')).join('\r\n') + '\r\n' };
    },
  };
}
module.exports = { crearReporteService };
