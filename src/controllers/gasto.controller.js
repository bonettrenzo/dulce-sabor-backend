function crearGastoController(service) {
  return {
    crear(req, res) { return res.status(201).json({ ok: true, gasto: service.crear(req.body, req.user) }); },
    listar(req, res) { return res.json({ ok: true, ...service.listar(req.query) }); },
    obtener(req, res) { return res.json({ ok: true, gasto: service.obtener(req.params.id) }); },
    anular(req, res) { return res.json({ ok: true, gasto: service.anular(req.params.id, req.body, req.user) }); },
  };
}
module.exports = { crearGastoController };
