const { objeto, opcion, filtrosPagina, texto } = require('./comun.validator');
const { validarCredenciales } = require('./auth.validator');
const { HttpError } = require('../utils/http-error');
const ROLES = ['administrador', 'cajero']; const ESTADOS = ['Activo', 'Inactivo'];
function validarUsuario(body, actual) {
  objeto(body, ['nombre', 'email', 'password', 'rol', 'estado']);
  if (actual && !Object.keys(body).length) throw new HttpError(400, 'Envía al menos un cambio.');
  const datos = { ...actual, ...body };
  const cambiaPassword = body.password !== undefined && body.password !== '';
  const error = validarCredenciales({ ...datos, password: actual && !cambiaPassword ? 'validacion-interna' : body.password }, true);
  if (error) throw new HttpError(400, error);
  const resultado = { nombre: datos.nombre.trim(), email: datos.email.trim().toLowerCase(),
    rol: opcion(datos.rol ?? 'cajero', 'rol', ROLES), estado: opcion(datos.estado ?? 'Activo', 'estado', ESTADOS) };
  if (cambiaPassword || !actual) resultado.password = body.password;
  return resultado;
}
function filtrosUsuarios(query) {
  const rol = texto(query.rol, 'rol'); const estado = texto(query.estado, 'estado');
  if (rol && rol !== 'todos') opcion(rol, 'rol', ROLES);
  if (estado && estado !== 'todos') opcion(estado, 'estado', ESTADOS);
  return { ...filtrosPagina(query, 8), rol: rol === 'todos' ? '' : rol, estado: estado === 'todos' ? '' : estado };
}
module.exports = { validarUsuario, filtrosUsuarios, ROLES, ESTADOS };
