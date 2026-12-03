const { abrirDb } = require('../config/database');
const { crearUsuarioModel } = require('../models/usuario.model');
const { crearUsuarioService } = require('../services/usuario.service');

async function main() {
  const { ADMIN_EMAIL_ACTUAL, ADMIN_EMAIL_NUEVO, ADMIN_PASSWORD_NUEVA, DB_PATH } = process.env;
  const emailActual = ADMIN_EMAIL_ACTUAL?.trim().toLowerCase();
  if (!emailActual) throw new Error('Indica el correo actual en ADMIN_EMAIL_ACTUAL.');

  const cambios = {};
  if (ADMIN_EMAIL_NUEVO?.trim()) cambios.email = ADMIN_EMAIL_NUEVO;
  if (ADMIN_PASSWORD_NUEVA) cambios.password = ADMIN_PASSWORD_NUEVA;
  if (cambios.email === undefined && cambios.password === undefined) {
    throw new Error('Indica ADMIN_EMAIL_NUEVO o ADMIN_PASSWORD_NUEVA.');
  }

  const db = abrirDb(DB_PATH || './data/dulcesabor.sqlite');
  try {
    const usuarios = crearUsuarioModel(db);
    const admin = usuarios.buscarPorEmail(emailActual);
    if (admin?.rol !== 'administrador' || admin.estado !== 'Activo') {
      throw new Error('No se encontró un administrador activo con ese correo.');
    }

    const usuarioService = crearUsuarioService({ usuarios });
    const actualizado = await usuarioService.actualizar(admin.id, cambios, admin);
    console.log(`Administrador actualizado. Correo de acceso: ${actualizado.email}`);
  } finally {
    db.close();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
