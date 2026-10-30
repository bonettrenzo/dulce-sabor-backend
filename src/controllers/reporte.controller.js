function crearReporteController(service) {
  return {
    ventas(req, res) { return res.json({ ok: true, ...service.generar(req.query) }); },
    balance(req, res) { const reporte = service.generar(req.query); return res.json({ ok: true, desde: reporte.desde, hasta: reporte.hasta, balance: reporte.balance }); },
    dashboard(req, res) { return res.json({ ok: true, ...service.dashboard() }); },
    exportar(req, res) {
      const archivo = service.exportar(req.query);
      res.set('Content-Disposition', `attachment; filename="${archivo.nombre}"`);
      return res.type('text/csv; charset=utf-8').send(archivo.contenido);
    },
  };
}
module.exports = { crearReporteController };
