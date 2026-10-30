const { transaccion } = require('../utils/transaccion');
function migrarVentas(db) {
  transaccion(db, () => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS ventas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cajero_id TEXT NOT NULL REFERENCES usuarios(id), cajero TEXT NOT NULL,
        fecha TEXT NOT NULL, metodo TEXT NOT NULL CHECK (metodo IN ('efectivo', 'tarjeta')),
        importe INTEGER NOT NULL CHECK (typeof(importe) = 'integer' AND importe >= 0),
        costo_total INTEGER NOT NULL CHECK (typeof(costo_total) = 'integer' AND costo_total >= 0),
        recibido INTEGER NOT NULL CHECK (typeof(recibido) = 'integer' AND recibido >= 0),
        cambio INTEGER NOT NULL CHECK (typeof(cambio) = 'integer' AND cambio >= 0),
        clave_idempotencia TEXT, solicitud_hash TEXT NOT NULL,
        UNIQUE (cajero_id, clave_idempotencia)
      );
      CREATE TABLE IF NOT EXISTS venta_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT, venta_id INTEGER NOT NULL REFERENCES ventas(id),
        producto_id TEXT NOT NULL REFERENCES productos(id), nombre TEXT NOT NULL, sku TEXT NOT NULL,
        precio INTEGER NOT NULL CHECK (precio >= 0), coste INTEGER NOT NULL CHECK (coste >= 0),
        cantidad INTEGER NOT NULL CHECK (typeof(cantidad) = 'integer' AND cantidad > 0)
      );
      CREATE INDEX IF NOT EXISTS idx_ventas_fecha ON ventas(fecha, id);
      CREATE INDEX IF NOT EXISTS idx_ventas_cajero_fecha ON ventas(cajero_id, fecha);
      CREATE INDEX IF NOT EXISTS idx_venta_items_venta ON venta_items(venta_id);
    `);
    const columnas = db.prepare('PRAGMA table_info(movimientos_inventario)').all();
    if (!columnas.some(columna => columna.name === 'venta_id')) db.exec('ALTER TABLE movimientos_inventario ADD COLUMN venta_id INTEGER REFERENCES ventas(id)');
  });
}
function migrarGastos(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS gastos (
      id INTEGER PRIMARY KEY AUTOINCREMENT, concepto TEXT NOT NULL, categoria TEXT NOT NULL,
      importe INTEGER NOT NULL CHECK (typeof(importe) = 'integer' AND importe > 0), fecha TEXT NOT NULL,
      responsable_id TEXT NOT NULL REFERENCES usuarios(id), responsable TEXT NOT NULL, creado TEXT NOT NULL,
      estado TEXT NOT NULL DEFAULT 'Registrado' CHECK (estado IN ('Registrado', 'Anulado')),
      motivo_anulacion TEXT, anulado_por TEXT REFERENCES usuarios(id), anulado_en TEXT,
      CHECK (estado = 'Registrado' OR (motivo_anulacion IS NOT NULL AND anulado_por IS NOT NULL AND anulado_en IS NOT NULL))
    );
    CREATE INDEX IF NOT EXISTS idx_gastos_fecha ON gastos(fecha, estado);
  `);
}
function migrarIdempotenciaInventario(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS operaciones_inventario (
      usuario_id TEXT NOT NULL REFERENCES usuarios(id),
      clave TEXT NOT NULL,
      solicitud_hash TEXT NOT NULL,
      movimiento_id INTEGER NOT NULL UNIQUE REFERENCES movimientos_inventario(id),
      PRIMARY KEY (usuario_id, clave)
    );
  `);
}
module.exports = { migrarVentas, migrarGastos, migrarIdempotenciaInventario };
