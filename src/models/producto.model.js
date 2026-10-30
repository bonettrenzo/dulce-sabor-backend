const { transaccion } = require('../utils/transaccion');
function condiciones(filtros) {
  const partes = ['1 = 1']; const valores = [];
  if (filtros.busqueda) { partes.push('(instr(normalizar(nombre), ?) > 0 OR instr(normalizar(sku), ?) > 0)'); valores.push(filtros.busqueda, filtros.busqueda); }
  for (const campo of ['categoria', 'estado']) if (filtros[campo]) { partes.push(`${campo} = ?`); valores.push(filtros[campo]); }
  return { where: partes.join(' AND '), valores };
}
function crearProductoModel(db) {
  return {
    transaccion(operacion) { return transaccion(db, operacion); },
    insertarSiNoExiste(producto) {
      return db.prepare(`INSERT INTO productos (id, sku, nombre, categoria, precio, coste, stock, stockMinimo, estado, imagen)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`)
        .run(producto.id, producto.sku, producto.nombre, producto.categoria, producto.precio,
          producto.coste, producto.stock, producto.stockMinimo, producto.estado, producto.imagen).changes;
    },
    buscarPorId(id) { return db.prepare('SELECT * FROM productos WHERE id = ?').get(id); },
    buscarPorSku(sku) { return db.prepare('SELECT * FROM productos WHERE sku = ?').get(sku); },
    siguienteSku(prefijo) {
      const filas = db.prepare('SELECT sku FROM productos WHERE sku LIKE ?').all(`${prefijo}-%`);
      const numeros = filas.map(fila => fila.sku.slice(prefijo.length + 1)).filter(valor => /^\d+$/.test(valor)).map(Number).filter(Number.isSafeInteger);
      const siguiente = numeros.reduce((max, numero) => Math.max(max, numero), 0) + 1;
      return `${prefijo}-${String(siguiente).padStart(3, '0')}`;
    },
    actualizar(id, datos) {
      const campos = ['nombre', 'sku', 'categoria', 'precio', 'coste', 'stockMinimo', 'estado', 'imagen'].filter(campo => datos[campo] !== undefined);
      if (campos.length) db.prepare(`UPDATE productos SET ${campos.map(campo => `${campo} = ?`).join(', ')} WHERE id = ?`).run(...campos.map(campo => datos[campo]), id);
      return this.buscarPorId(id);
    },
    contar(filtros) { const { where, valores } = condiciones(filtros); return db.prepare(`SELECT COUNT(*) AS total FROM productos WHERE ${where}`).get(...valores).total; },
    listar(filtros, limite, offset) { const { where, valores } = condiciones(filtros); return db.prepare(`SELECT * FROM productos WHERE ${where} ORDER BY sku LIMIT ? OFFSET ?`).all(...valores, limite, offset); },
  };
}
module.exports = { crearProductoModel };
