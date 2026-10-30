function crearProductoController(service) {
  return {
    listar(req, res) { return res.json({ ok: true, ...service.listar(req.query, req.user) }); },
    obtener(req, res) { return res.json({ ok: true, producto: service.obtener(req.params.id, req.user) }); },
    opciones(req, res) { return res.json({ ok: true, ...service.opciones() }); },
    siguienteSku(req, res) { return res.json({ ok: true, sku: service.siguienteSku(req.query.categoria) }); },
    crear(req, res) { return res.status(201).json({ ok: true, producto: service.crear(req.body) }); },
    actualizar(req, res) { return res.json({ ok: true, producto: service.actualizar(req.params.id, req.body) }); },
    estado(req, res) { return res.json({ ok: true, producto: service.cambiarEstado(req.params.id, req.body) }); },
    eliminar(req, res) { return res.json({ ok: true, producto: service.cambiarEstado(req.params.id, { estado: 'Inactivo' }) }); },
  };
}
module.exports = { crearProductoController };
