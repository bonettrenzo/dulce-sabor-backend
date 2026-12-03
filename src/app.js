const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { crearUsuarioModel } = require('./models/usuario.model');
const { crearSesionModel } = require('./models/sesion.model');
const { crearUsuarioService } = require('./services/usuario.service');
const { crearAuthService } = require('./services/auth.service');
const { crearAuthController } = require('./controllers/auth.controller');
const { crearAutenticar } = require('./middlewares/auth.middleware');
const { crearAuthRoutes } = require('./routes/auth.routes');
const { crearInventarioModel } = require('./models/inventario.model');
const { crearMovimientoModel } = require('./models/movimiento.model');
const { crearInventarioService } = require('./services/inventario.service');
const { crearInventarioController } = require('./controllers/inventario.controller');
const { crearInventarioRoutes } = require('./routes/inventario.routes');
const { crearProductoModel } = require('./models/producto.model');
const { crearProductoService } = require('./services/producto.service');
const { crearProductoController } = require('./controllers/producto.controller');
const { crearProductoRoutes } = require('./routes/producto.routes');
const { crearVentaModel } = require('./models/venta.model');
const { crearVentaService } = require('./services/venta.service');
const { crearVentaController } = require('./controllers/venta.controller');
const { crearVentaRoutes } = require('./routes/venta.routes');
const { crearUsuarioController } = require('./controllers/usuario.controller');
const { crearUsuarioRoutes } = require('./routes/usuario.routes');
const { crearGastoModel } = require('./models/gasto.model');
const { crearGastoService } = require('./services/gasto.service');
const { crearGastoController } = require('./controllers/gasto.controller');
const { crearGastoRoutes } = require('./routes/gasto.routes');
const { crearReporteModel } = require('./models/reporte.model');
const { crearReporteService } = require('./services/reporte.service');
const { crearReporteController } = require('./controllers/reporte.controller');
const { crearReporteRoutes } = require('./routes/reporte.routes');
const { rutaNoEncontrada, manejarError } = require('./middlewares/error.middleware');

function crearApp({ db, secret, frontendUrl = 'http://localhost:5173', demo = false }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: frontendUrl, exposedHeaders: ['Content-Disposition'] }));
  const productos = crearProductoModel(db);
  const productoService = crearProductoService({ productos });
  // Se monta más abajo, antes del parser global, para admitir imágenes solo en productos.

  // Las dependencias se conectan aquí; los modelos comparten la misma base.
  const usuarios = crearUsuarioModel(db);
  const sesiones = crearSesionModel(db);
  const usuarioService = crearUsuarioService({ usuarios });
  const authService = crearAuthService({ usuarios, sesiones, secret, demo });
  const controller = crearAuthController({ authService, usuarioService });
  const autenticar = crearAutenticar(authService);

  const productoController = crearProductoController(productoService);
  app.use('/api/productos', crearProductoRoutes({ controller: productoController, autenticar }));
  app.use(express.json({ limit: '16kb' }));
  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api/auth', crearAuthRoutes({ controller, autenticar }));
  const inventario = crearInventarioModel(db);
  const movimientos = crearMovimientoModel(db);
  const inventarioService = crearInventarioService({ inventario, movimientos });
  const inventarioController = crearInventarioController(inventarioService);
  app.use('/api/inventario', crearInventarioRoutes({ controller: inventarioController, autenticar }));
  const ventas = crearVentaModel(db);
  const ventaService = crearVentaService({ ventas, productos, inventario, movimientos });
  app.use('/api/ventas', crearVentaRoutes({ controller: crearVentaController(ventaService), autenticar }));
  app.use('/api/usuarios', crearUsuarioRoutes({ controller: crearUsuarioController(usuarioService), autenticar }));
  const gastos = crearGastoModel(db);
  const gastoService = crearGastoService({ gastos });
  app.use('/api/gastos', crearGastoRoutes({ controller: crearGastoController(gastoService), autenticar }));
  const reportes = crearReporteModel(db);
  const reporteService = crearReporteService({ reportes, inventario, ventas });
  app.use('/api/reportes', crearReporteRoutes({ controller: crearReporteController(reporteService), autenticar }));
  app.use(rutaNoEncontrada);
  app.use(manejarError);
  return app;
}

module.exports = { crearApp };
