const { cargarConfig } = require('./config/env');
const { abrirDb } = require('./config/database');
const { crearApp } = require('./app');
const { crearUsuarioModel } = require('./models/usuario.model');
const { crearUsuarioService } = require('./services/usuario.service');

async function iniciar() {
  const config = cargarConfig();
  const db = abrirDb(config.dbPath);
  try {
    const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    if (password) {
      const usuarios = crearUsuarioModel(db);
      const usuarioService = crearUsuarioService({ usuarios });
      await usuarioService.crearAdministradorInicial({
        nombre: 'Administrador',
        email: process.env.BOOTSTRAP_ADMIN_EMAIL || 'admin@admin.com',
        password,
      });
    }

    const app = crearApp({ ...config, db });
    const server = app.listen(config.port, () => console.log(`API disponible en http://localhost:${config.port}/api`));
    for (const signal of ['SIGINT', 'SIGTERM']) {
      process.once(signal, () => server.close(() => { db.close(); process.exit(0); }));
    }
  } catch (error) {
    db.close();
    throw error;
  }
}

iniciar().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
