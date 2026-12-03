const bcrypt = require('bcryptjs');
const { randomUUID } = require('node:crypto');
const { usuarioPublico } = require('../models/usuario.model');
const { validarCredenciales } = require('../validators/auth.validator');
const { validarUsuario, filtrosUsuarios, ROLES, ESTADOS } = require('../validators/usuario.validator');
const { objeto, opcion } = require('../validators/comun.validator');
const { paginacion } = require('../utils/paginacion');
const { HttpError } = require('../utils/http-error');

function crearUsuarioService({ usuarios }) {
  function exigirAdministrador(actor) {
    const actual = usuarios.buscarPorId(actor.id);
    if (!actual || actual.estado !== 'Activo' || actual.rol !== 'administrador') throw new HttpError(403, 'No tienes permiso para esta acción.');
  }
  async function crearCuenta(datos, rol, estado = 'Activo', { actor, soloInicial = false, demo = false } = {}) {
    if (soloInicial && usuarios.contarAdministradoresActivos() > 0) return null;
    const error = validarCredenciales(datos, true, demo ? 4 : undefined);
    if (error) throw new HttpError(400, error);
    const passwordHash = await bcrypt.hash(datos.password, 12);
    return usuarios.transaccion(() => {
      if (actor) exigirAdministrador(actor);
      if (soloInicial && usuarios.contarAdministradoresActivos() > 0) return null;
      const usuario = usuarios.crear({ id: randomUUID(), nombre: datos.nombre.trim(), email: datos.email.trim().toLowerCase(),
        passwordHash, rol, estado, creado: new Date().toISOString() });
      if (!usuario) throw new HttpError(409, 'El correo ya está registrado.');
      return usuarioPublico(usuario);
    });
  }
  function buscar(id) {
    const usuario = usuarios.buscarPorId(id);
    if (!usuario) throw new HttpError(404, 'Usuario no encontrado.');
    return usuario;
  }
  function protegerUltimoAdmin(actual, datos) {
    if (actual.rol === 'administrador' && actual.estado === 'Activo' &&
        (datos.rol !== 'administrador' || datos.estado !== 'Activo') && usuarios.contarAdministradoresActivos() <= 1) {
      throw new HttpError(409, 'No se puede eliminar, desactivar o cambiar el rol del último administrador activo.');
    }
  }
  const service = {
    registrarCajero(datos) {
      if (datos?.rol !== undefined && datos.rol !== 'cajero') throw new HttpError(400, 'El registro solo permite crear cajeros.');
      return crearCuenta(datos, 'cajero');
    },
    crearAdministrador(datos) { return crearCuenta(datos, 'administrador'); },
    crearAdministradorInicial(datos, { demo = false } = {}) {
      return crearCuenta(datos, 'administrador', 'Activo', { soloInicial: true, demo });
    },
    crearDesdeAdmin(body, actor) { const datos = validarUsuario(body); return crearCuenta(datos, datos.rol, datos.estado, { actor }); },
    obtener(id) { return usuarioPublico(buscar(id)); },
    listar(query) {
      const filtros = filtrosUsuarios(query); const pagina = paginacion(usuarios.contar(filtros), filtros.pagina, filtros.porPagina);
      return { usuarios: usuarios.listar(filtros, pagina.porPagina, (pagina.pagina - 1) * pagina.porPagina).map(usuarioPublico), paginacion: pagina };
    },
    resumen() { return usuarios.resumen(); },
    opciones() { return { roles: ROLES, estados: ESTADOS }; },
    async actualizar(id, body, actor) {
      // El hash ocurre antes de tomar el bloqueo de SQLite; el estado se relee dentro.
      const datosIniciales = validarUsuario(body, buscar(id));
      const passwordHash = datosIniciales.password !== undefined ? await bcrypt.hash(datosIniciales.password, 12) : undefined;
      return usuarios.transaccion(() => {
        exigirAdministrador(actor);
        const actual = buscar(id); const datos = validarUsuario(body, actual);
        protegerUltimoAdmin(actual, datos);
        const otro = usuarios.buscarPorEmail(datos.email);
        if (otro && otro.id !== id) throw new HttpError(409, 'El correo ya está registrado.');
        const actualizado = usuarios.actualizar(id, { ...datos, passwordHash });
        if (passwordHash !== undefined || datos.rol !== actual.rol || datos.estado !== actual.estado || datos.email !== actual.email) usuarios.revocarSesiones(id);
        return usuarioPublico(actualizado);
      });
    },
    cambiarEstado(id, body, actor) {
      objeto(body, ['estado']); opcion(body.estado, 'estado', ESTADOS);
      return service.actualizar(id, body, actor);
    },
    eliminar(id, actor) {
      return usuarios.transaccion(() => {
        exigirAdministrador(actor); const actual = buscar(id);
        if (id === actor.id) throw new HttpError(409, 'No puedes eliminar tu propia cuenta.');
        protegerUltimoAdmin(actual, { rol: actual.rol, estado: 'Inactivo' });
        if (usuarios.tieneHistorial(id)) throw new HttpError(409, 'El usuario tiene operaciones registradas. Desactívalo para conservar la trazabilidad.');
        usuarios.revocarSesiones(id); usuarios.eliminar(id);
      });
    },
  };
  return service;
}
module.exports = { crearUsuarioService };
