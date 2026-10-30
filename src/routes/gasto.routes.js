const { Router } = require('express');
const { autorizarRoles } = require('../middlewares/auth.middleware');
function crearGastoRoutes({ controller, autenticar }) {
  const router = Router();
  router.use(autenticar, autorizarRoles('administrador'));
  router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.get('/', controller.listar); router.post('/', controller.crear);
  router.get('/:id', controller.obtener); router.post('/:id/anulacion', controller.anular);
  return router;
}
module.exports = { crearGastoRoutes };
