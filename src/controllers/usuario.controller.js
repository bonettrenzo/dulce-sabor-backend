function crearUsuarioController(service) {
  return {
    listar(req, res) { return res.json({ ok: true, ...service.listar(req.query) }); },
    obtener(req, res) { return res.json({ ok: true, user: service.obtener(req.params.id) }); },
    resumen(req, res) { return res.json({ ok: true, resumen: service.resumen() }); },
    opciones(req, res) { return res.json({ ok: true, ...service.opciones() }); },
    async crear(req, res) { return res.status(201).json({ ok: true, user: await service.crearDesdeAdmin(req.body, req.user) }); },
    async actualizar(req, res) { return res.json({ ok: true, user: await service.actualizar(req.params.id, req.body, req.user) }); },
    async estado(req, res) { return res.json({ ok: true, user: await service.cambiarEstado(req.params.id, req.body, req.user) }); },
    eliminar(req, res) { service.eliminar(req.params.id, req.user); return res.json({ ok: true, message: 'Usuario eliminado.' }); },
  };
}
module.exports = { crearUsuarioController };
