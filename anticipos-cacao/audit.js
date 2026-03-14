const Database = require('better-sqlite3');
const path = require('path');

// Determine actual root path of the db.js (used in Next.js backend)
const dbPath = path.join(__dirname, 'anticipos.db');
const db = new Database(dbPath);

try {
    // 1. Total Raw Operaciones
    console.log("--- 1. TOTAL BRUTO EN TABLA OPERATIONS ---");
    const opsSum = db.prepare(`
        SELECT 
            SUM(kg_credito) as total_kg_credito, 
            SUM(kg_abono) as total_kg_abono,
            (SUM(COALESCE(kg_credito,0)) - SUM(COALESCE(kg_abono,0))) as balance_total
        FROM operations
    `).get();
    console.log(opsSum);

    // 2. Agrupamiento estilo Reporte de Productores
    console.log("\n--- 2. AGRUPAMIENTO ESTILO REPORTE DE PRODUCTORES ---");
    const prodRep = db.prepare(`
        SELECT 
            p.codigo, 
            p.nombre_apellido,
            (SUM(COALESCE(o.kg_credito, 0)) - SUM(COALESCE(o.kg_abono, 0))) as deuda_kg
        FROM producers p
        LEFT JOIN operations o ON p.codigo = o.codigo_productor
        GROUP BY p.codigo, p.nombre_apellido
    `).all();
    
    // El reporte de Productores:
    let suma_solo_positivos = 0;
    let suma_bruta_todos = 0;
    let tiene_saldo_negativo = [];

    prodRep.forEach(p => {
        // Redondeando cada uno o sumando float real
        suma_bruta_todos += (p.deuda_kg || 0);
        
        if (p.deuda_kg > 0) {
            suma_solo_positivos += p.deuda_kg;
        } else if (p.deuda_kg < 0) {
            tiene_saldo_negativo.push({
                codigo: p.codigo, 
                nombre: p.nombre_apellido, 
                saldo: p.deuda_kg 
            });
        }
    });

    console.log("\nSumatoria tomando en cuenta TODOS los saldos (incluyendo los a favor del productor):", suma_bruta_todos);
    console.log("Sumatoria de solo deudas de los productores (ignorando los saldos a favor):", suma_solo_positivos);
    
    if (tiene_saldo_negativo.length > 0) {
        console.log("\n--- PRODUCTORES CON SALDO A FAVOR (ABONOS > CRÉDITOS) ---");
        console.log("El reporte posiblemente no los está restando del total global, creando la diferencia de 12.49:");
        console.table(tiene_saldo_negativo);
        let diferencia = suma_solo_positivos - suma_bruta_todos;
        console.log("\nDiferencia matemática exacta oculta por deudas a favor:", diferencia);
    } else {
        console.log("\nNingún productor tiene saldo a favor. Busquemos otra causa de la diferencia.");
    }

} catch(err) {
    console.error(err);
}
