const { Router } = require('express');
const { autorizarRoles } = require('../middlewares/auth.middleware');
function crearReporteRoutes({ controller, autenticar }) {
  const router = Router();
  router.use(autenticar, autorizarRoles('administrador'));
  router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.get('/ventas', controller.ventas); router.get('/balance', controller.balance);
  router.get('/resumen', controller.dashboard); router.get('/exportar', controller.exportar);
  return router;
}
module.exports = { crearReporteRoutes };
