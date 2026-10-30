const { Router, json } = require('express');
const { autorizarRoles } = require('../middlewares/auth.middleware');
function crearProductoRoutes({ controller, autenticar }) {
  const router = Router();
  router.use(autenticar);
  router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.get('/', controller.listar);
  router.get('/opciones', controller.opciones);
  router.get('/siguiente-sku', autorizarRoles('administrador'), controller.siguienteSku);
  router.get('/:id', controller.obtener);
  // Solo las escrituras administrativas admiten imágenes base64 del frontend.
  router.post('/', autorizarRoles('administrador'), json({ limit: '3mb' }), controller.crear);
  router.patch('/:id/estado', autorizarRoles('administrador'), json({ limit: '16kb' }), controller.estado);
  router.patch('/:id', autorizarRoles('administrador'), json({ limit: '3mb' }), controller.actualizar);
  router.delete('/:id', autorizarRoles('administrador'), controller.eliminar);
  return router;
}
module.exports = { crearProductoRoutes };
