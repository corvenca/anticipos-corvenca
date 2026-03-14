import { NextResponse } from 'next/server';
import db from '@/db';
import { getSession } from '@/lib/session';

export async function POST(request) {
    try {
        const session = await getSession();
        if (!session || session.role !== 'ADMIN') {
            return NextResponse.json({ error: 'No Autorizado: Acción restringida a Administradores.' }, { status: 403 });
        }

        const body = await request.json();
        const { ids } = body;

        if (!Array.isArray(ids) || ids.length === 0) {
            return NextResponse.json({ error: 'No se enviaron identificadores válidos para eliminar.' }, { status: 400 });
        }

        let successCount = 0;

        // Utilizamos una transacción para asegurar atomaticidad (o todos o ninguno, aunque aquí es iterativo)
        const deleteMany = db.transaction((operationsIds) => {
            const stmt = db.prepare('DELETE FROM operations WHERE nro_registro = ?');
            for (const id of operationsIds) {
                const info = stmt.run(id);
                if (info.changes > 0) {
                    successCount++;
                }
            }
        });

        deleteMany(ids);

        return NextResponse.json({
            success: true,
            message: `Se eliminaron ${successCount} operaciones correctamente.`,
            deletedCount: successCount
        }, { status: 200 });

    } catch (error) {
        console.error("Bulk Delete Error:", error);
        return NextResponse.json({ error: error.message || 'Error executing bulk deletion' }, { status: 500 });
    }
}
