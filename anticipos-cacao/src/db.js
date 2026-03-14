import Database from 'better-sqlite3';
import path from 'path';
import bcrypt from 'bcryptjs';

const dbPath = path.join(process.cwd(), 'anticipos.db');
const db = new Database(dbPath);

// Initialize database schema
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    isActive INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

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
    creado_por TEXT,
    modificado_por TEXT,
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

// --- Migrations for Existing DB ---
try {
   const checkUsers = db.prepare("PRAGMA table_info(users)").all();
   if (!checkUsers.some((col) => col.name === "isActive")) {
      db.exec("ALTER TABLE users ADD COLUMN isActive INTEGER DEFAULT 1");
   }
   if (!checkUsers.some((col) => col.name === "updated_at")) {
      db.exec("ALTER TABLE users ADD COLUMN updated_at DATETIME DEFAULT CURRENT_TIMESTAMP");
   }

   const checkOperations = db.prepare("PRAGMA table_info(operations)").all();
   if (!checkOperations.some((col) => col.name === "creado_por")) {
      db.exec("ALTER TABLE operations ADD COLUMN creado_por TEXT");
   }
   if (!checkOperations.some((col) => col.name === "modificado_por")) {
      db.exec("ALTER TABLE operations ADD COLUMN modificado_por TEXT");
   }
} catch (e) {
   console.error("Migration error:", e);
}

// --- Initial Seeder ---
try {
  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (username, password, name, role, isActive) 
    VALUES (?, ?, ?, ?, 1)
  `);

  const usersToSeed = [
    { username: 'rjap', passwordBase: '20751177', role: 'ADMIN', name: 'RJAP' },
    { username: 'ear', passwordBase: '10712954', role: 'CAJA', name: 'EAR' },
    { username: 'lms', passwordBase: '20751177', role: 'CAJA', name: 'LMS' },
  ];

  usersToSeed.forEach(u => {
    const existing = db.prepare("SELECT id FROM users WHERE username = ?").get(u.username);
    if (!existing) {
        console.log(`Creating initial user: ${u.username}...`);
        const hash = bcrypt.hashSync(u.passwordBase, 10);
        insertUser.run(u.username, hash, u.name, u.role);
    }
  });
} catch (e) {
  console.error("Error seeding initial users:", e);
}

export default db;
