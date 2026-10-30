const { Router } = require('express');
const { autorizarRoles } = require('../middlewares/auth.middleware');
function crearVentaRoutes({ controller, autenticar }) {
  const router = Router();
  router.use(autenticar, autorizarRoles('administrador', 'cajero'));
  router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.get('/', controller.listar);
  router.post('/', controller.crear);
  router.get('/resumen', controller.resumen);
  router.get('/opciones', autorizarRoles('administrador'), controller.opciones);
  router.get('/:id', controller.obtener);
  return router;
}
module.exports = { crearVentaRoutes };
