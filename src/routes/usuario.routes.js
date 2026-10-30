const { Router } = require('express');
const { autorizarRoles } = require('../middlewares/auth.middleware');
function crearUsuarioRoutes({ controller, autenticar }) {
  const router = Router();
  router.use(autenticar, autorizarRoles('administrador'));
  router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.get('/', controller.listar); router.post('/', controller.crear);
  router.get('/resumen', controller.resumen); router.get('/opciones', controller.opciones);
  router.get('/:id', controller.obtener); router.patch('/:id/estado', controller.estado);
  router.patch('/:id', controller.actualizar); router.delete('/:id', controller.eliminar);
  return router;
}
module.exports = { crearUsuarioRoutes };
