function crearVentaController(service) {
  return {
    crear(req, res) { const resultado = service.crear(req.body, req.user, req.get('Idempotency-Key')); return res.status(resultado.repetida ? 200 : 201).json({ ok: true, ...resultado }); },
    obtener(req, res) { return res.json({ ok: true, venta: service.obtener(req.params.id, req.user) }); },
    listar(req, res) { return res.json({ ok: true, ...service.listar(req.query, req.user) }); },
    resumen(req, res) { return res.json({ ok: true, resumen: service.resumen(req.query, req.user) }); },
    opciones(req, res) { return res.json({ ok: true, ...service.opciones() }); },
  };
}
module.exports = { crearVentaController };
