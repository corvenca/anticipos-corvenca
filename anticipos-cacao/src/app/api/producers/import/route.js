import { NextResponse } from 'next/server';
import db from '@/db';
import { getSession } from '@/lib/session';

export async function POST(request) {
    try {
        const session = await getSession();
        if (!session || session.role !== 'ADMIN') {
            return NextResponse.json({ error: 'No Autorizado: Solo los Administradores pueden importar datos.' }, { status: 403 });
        }

        const body = await request.json();
        const { producers } = body;

        if (!Array.isArray(producers)) {
            return NextResponse.json({ error: 'El formato de datos provisto no es un arreglo válido.' }, { status: 400 });
        }

        const metrics = {
            imported: 0,
            skipped: 0,
            errorCount: 0,
            errorsDetails: []
        };

        // Cache existing producers (normalized names and cedulas) temporarily to prevent duplicate hits efficiently 
        // across the loop without constant single DB querying if possible. But given SQLite is very fast, we'll do prepared statements.

        // Prepare existence checks
        const checkCodigoStmt = db.prepare("SELECT codigo FROM producers WHERE codigo = ?");
        const checkNameStmt = db.prepare("SELECT codigo FROM producers WHERE REPLACE(UPPER(nombre_apellido), ' ', '') = ?");
        const checkCedulaStmt = db.prepare("SELECT codigo FROM producers WHERE cedula = ?");

        // Prepare insertion
        const insertStmt = db.prepare(`
            INSERT INTO producers (codigo, nombre_apellido, direccion, cedula, telefono)
            VALUES (?, ?, ?, ?, ?)
        `);

        // We will execute the mass insertions within a transaction for speed and rollback safety
        const importTransaction = db.transaction((rows) => {
            rows.forEach((row, index) => {
                const filaVisual = index + 2; // Assuming row 1 is headers in Excel

                try {
                    // Extract fields mapping from the JSON structure expected from frontend
                    let codigo = row.codigo || row.CODIGO || '';
                    let nombre_apellido = row.nombre_apellido || row.NOMBRE_APELLIDO || '';
                    let direccion = row.direccion || row.DIRECCION || '';
                    let cedula = row.cedula ? String(row.cedula) : (row.CEDULA ? String(row.CEDULA) : '');
                    let telefono = row.telefono ? String(row.telefono) : (row.TELEFONO ? String(row.TELEFONO) : '');

                    // Normalization
                    codigo = String(codigo).trim();
                    nombre_apellido = nombre_apellido.toUpperCase().trim().replace(/\s{2,}/g, ' ');
                    direccion = direccion.toUpperCase().trim().replace(/\s{2,}/g, ' ');
                    cedula = cedula.replace(/\D/g, ''); // Extract only digits
                    telefono = telefono.replace(/\D/g, ''); // Extract only digits

                    // Required Fields Validation
                    if (!codigo || !nombre_apellido || !direccion || !cedula) {
                        let missing = [];
                        if (!codigo) missing.push('Código');
                        if (!nombre_apellido) missing.push('Nombre y Apellido');
                        if (!direccion) missing.push('Dirección');
                        if (!cedula) missing.push('Cédula');

                        metrics.errorCount++;
                        metrics.errorsDetails.push(`Fila ${filaVisual}: Campos vacíos requeridos (${missing.join(', ')})`);
                        return; // continue to next row
                    }

                    // Codigo Validation
                    if (isNaN(parseInt(codigo))) {
                        metrics.errorCount++;
                        metrics.errorsDetails.push(`Fila ${filaVisual}: El código no es numérico válido (${codigo})`);
                        return; // skip
                    }

                    // Duplicity Validations
                    const existingCodigo = checkCodigoStmt.get(codigo);
                    if (existingCodigo) {
                        metrics.skipped++;
                        metrics.errorsDetails.push(`Fila ${filaVisual}: Código de Productor duplicado (${codigo})`);
                        return; // skip
                    }

                    const normalizedName = nombre_apellido.replace(/\s+/g, '');
                    const existingName = checkNameStmt.get(normalizedName);
                    if (existingName) {
                        metrics.skipped++;
                        metrics.errorsDetails.push(`Fila ${filaVisual}: Nombre de Productor duplicado (${nombre_apellido})`);
                        return; // skip
                    }

                    const existingCedula = checkCedulaStmt.get(cedula);
                    if (existingCedula) {
                        metrics.skipped++;
                        metrics.errorsDetails.push(`Fila ${filaVisual}: Cédula duplicada (${cedula})`);
                        return; // skip
                    }

                    // Run the insert
                    insertStmt.run(codigo, nombre_apellido, direccion, cedula, telefono);

                    // Successfully inserted
                    metrics.imported++;

                } catch (rowError) {
                    metrics.errorCount++;
                    metrics.errorsDetails.push(`Fila ${filaVisual}: Error guardando el registro (${rowError.message})`);
                }
            });
        });

        // Run the transaction
        importTransaction(producers);

        return NextResponse.json({
            success: true,
            summary: metrics
        }, { status: 200 });

    } catch (globalError) {
        console.error("Critical error in bulk import:", globalError);
        return NextResponse.json({ error: globalError.message || 'Error interno del servidor.' }, { status: 500 });
    }
}
