import { NextResponse } from 'next/server';
import db from '@/db';
import { getSession } from '@/lib/session';

export async function POST(request) {
    try {
        const session = await getSession();
        if (!session || session.role !== 'ADMIN') {
            return NextResponse.json({ error: 'No Autorizado: Se requiere perfil de Administrador para eliminar masivamente.' }, { status: 403 });
        }

        const body = await request.json();
        const { codigos } = body;

        if (!Array.isArray(codigos)) {
            return NextResponse.json({ error: 'Formato de datos inválido. Se esperaba un arreglo de códigos.' }, { status: 400 });
        }

        const report = {
            deleted: 0,
            skipped: 0,
            notFound: 0,
            errorsDetails: []
        };

        // ------------------ DEBUGGING ----------------------
        console.log("--- INICIANDO BULK DELETE ---");
        console.log("Columnas de producers: codigo, nombre_apellido, direccion, cedula, telefono, created_at");
        console.log("Columnas de operations: nro_registro, fecha, codigo_productor, nombre, descripcion, ... (FK codigo_productor -> producers.codigo)");
        console.log("Consulta a usar:", "SELECT COUNT(*) as count FROM operations WHERE codigo_productor = ?");
        // ---------------------------------------------------

        // Prepare statements for efficiency
        const checkProducerStmt = db.prepare('SELECT nombre_apellido FROM producers WHERE codigo = ?');
        const checkOperationsStmt = db.prepare('SELECT COUNT(*) as count FROM operations WHERE codigo_productor = ?');
        const deleteStmt = db.prepare('DELETE FROM producers WHERE codigo = ?');

        // Execute sequentially to gather detailed metrics per producer
        // We use a transaction to guarantee atomicity and speed for the delete operations
        const bulkDeleteTransaction = db.transaction((targets) => {
            targets.forEach((codigo) => {
                try {
                    // Check if producer exists and get name for logs
                    const producer = checkProducerStmt.get(codigo);
                    if (!producer) {
                        report.notFound++;
                        report.errorsDetails.push(`Código ${codigo}: Productor no encontrado.`);
                        return; // continue to next iteration
                    }

                    // Check for operations dependency
                    const opsCheck = checkOperationsStmt.get(codigo);
                    if (opsCheck && opsCheck.count > 0) {
                        report.skipped++;
                        report.errorsDetails.push(`${producer.nombre_apellido} (Cód: ${codigo}) no pudo ser eliminado porque tiene ${opsCheck.count} operación(es) registrada(s).`);
                        return; // continue to next iteration
                    }

                    // Delete the producer
                    const info = deleteStmt.run(codigo);
                    if (info.changes > 0) {
                        report.deleted++;
                    } else {
                        // Edge case where it was deleted between the lookup and the DELETE statement
                        report.notFound++;
                    }

                } catch (rowError) {
                    report.errorsDetails.push(`Código ${codigo}: Error interno (${rowError.message})`);
                }
            });
        });

        bulkDeleteTransaction(codigos);

        return NextResponse.json({
            success: true,
            summary: report
        }, { status: 200 });

    } catch (globalError) {
        console.error("Critical error in bulk delete:", globalError);
        return NextResponse.json({ error: globalError.message || 'Error interno del servidor.' }, { status: 500 });
    }
}
