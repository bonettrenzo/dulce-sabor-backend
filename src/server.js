const { cargarConfig } = require('./config/env');
const { abrirDb } = require('./config/database');
const { crearApp } = require('./app');
const { crearUsuarioModel } = require('./models/usuario.model');
const { crearUsuarioService } = require('./services/usuario.service');

async function iniciar() {
  const config = cargarConfig();
  const db = abrirDb(config.dbPath);
  try {
    const demo = process.argv.includes('--demo');
    const password = demo ? 'admin' : process.env.BOOTSTRAP_ADMIN_PASSWORD;
    if (password) {
      const usuarios = crearUsuarioModel(db);
      const usuarioService = crearUsuarioService({ usuarios });
      await usuarioService.crearAdministradorInicial({
        nombre: 'Administrador',
        email: demo ? 'admin@admin.com' : process.env.BOOTSTRAP_ADMIN_EMAIL || 'admin@admin.com',
        password,
      }, { demo });
    }

    const app = crearApp({ ...config, db, demo });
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
