import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.join(process.cwd(), 'anticipos.db');
const db = new Database(dbPath);

// Initialize database schema
db.exec(`
  CREATE TABLE IF NOT EXISTS producers (
    codigo TEXT PRIMARY KEY,
    nombre_apellido TEXT NOT NULL,
    direccion TEXT,
    cedula TEXT,
    telefono TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS operations (
    nro_registro TEXT PRIMARY KEY,
    fecha TEXT NOT NULL,
    codigo_productor TEXT NOT NULL,
    nombre TEXT NOT NULL,
    descripcion TEXT,
    nro_factura_nc TEXT,
    forma_adelanto TEXT NOT NULL,
    operacion TEXT NOT NULL,
    producto TEXT NOT NULL,
    precio REAL,
    monto REAL,
    kg_credito REAL DEFAULT 0,
    kg_abono REAL DEFAULT 0,
    latas_credito REAL DEFAULT 0,
    latas_abono REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (codigo_productor) REFERENCES producers (codigo)
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_producers_nombre ON producers(nombre_apellido COLLATE NOCASE);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_producers_cedula ON producers(cedula) WHERE cedula IS NOT NULL AND cedula != '';

  CREATE INDEX IF NOT EXISTS idx_ops_codigo_productor ON operations(codigo_productor);
  CREATE INDEX IF NOT EXISTS idx_ops_fecha ON operations(fecha);
  CREATE INDEX IF NOT EXISTS idx_ops_producto ON operations(producto);
  CREATE INDEX IF NOT EXISTS idx_ops_operacion ON operations(operacion);
  CREATE INDEX IF NOT EXISTS idx_ops_nombre ON operations(nombre COLLATE NOCASE);
`);

export default db;
