import { NextResponse } from 'next/server';
import db from '@/db';
import { getSession } from '@/lib/session';

export async function POST(request) {
    try {
        const session = await getSession();
        if (!session || session.role !== 'ADMIN') {
            return NextResponse.json({ error: 'No Autorizado: Solo los Administradores pueden importar operaciones.' }, { status: 403 });
        }

        const body = await request.json();
        const { operations } = body;

        if (!Array.isArray(operations)) {
            return NextResponse.json({ error: 'El formato de datos provisto no es un arreglo válido.' }, { status: 400 });
        }

        const metrics = {
            imported: 0,
            notFound: 0,
            errors: 0,
            errorsDetails: []
        };

        const existingProducersMapByCodigo = new Map();
        const existingProducersMapByName = new Map();

        // 1. Pre-load all producers to memory to avoid 10,000 DB lookups if the file is massive (perfomance boost)
        const allProducers = db.prepare("SELECT codigo, REPLACE(UPPER(nombre_apellido), ' ', '') as normalized_name FROM producers").all();
        allProducers.forEach(p => {
            existingProducersMapByCodigo.set(p.codigo, true);
            existingProducersMapByName.set(p.normalized_name, p.codigo);
        });

        // 2. Obtain current max operation sequence number
        const seqRow = db.prepare("SELECT nro_registro FROM operations ORDER BY rowid DESC LIMIT 1").get();
        let nextNumber = 1;
        if (seqRow && seqRow.nro_registro) {
            const match = seqRow.nro_registro.match(/OP-(\d+)/);
            if (match) {
                nextNumber = parseInt(match[1], 10) + 1;
            }
        }

        // 3. (Removed Duplicity Checks)

        // 4. Prepare insert Statement
        const insertStmt = db.prepare(`
            INSERT INTO operations (
                nro_registro, fecha, codigo_productor, nombre, descripcion,
                nro_factura_nc, forma_adelanto, operacion, producto,
                precio, monto, kg_credito, kg_abono, latas_credito, latas_abono
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        // Transaction block to make insertion instantaneous
        const ingestTransaction = db.transaction((opsArray) => {
            for (const op of opsArray) {
                const filaVisual = op.fila_excel;

                try {
                    let internalCodigo = op.codigo_productor;
                    let normalizedOpName = op.nombre ? op.nombre.replace(/\s+/g, '') : '';

                    // Try matching explicit Codigo first
                    let isKnown = internalCodigo && existingProducersMapByCodigo.has(internalCodigo);

                    // Fallback to name matching
                    if (!isKnown && normalizedOpName && existingProducersMapByName.has(normalizedOpName)) {
                        isKnown = true;
                        internalCodigo = existingProducersMapByName.get(normalizedOpName);
                    }

                    if (!isKnown) {
                        metrics.notFound++;
                        metrics.errorsDetails.push(`Fila ${filaVisual}: Productor no registrado (Cód: ${op.codigo_productor || 'N/A'}, Nombre: ${op.nombre || 'N/A'}).`);
                        continue;
                    }

                    // Strict mandatory business rules
                    if (!op.fecha || !op.operacion || !op.producto) {
                        metrics.errors++;
                        metrics.errorsDetails.push(`Fila ${filaVisual}: Faltan datos esenciales (Fecha, Operación o Producto).`);
                        continue;
                    }

                    // 4. (Removed duplicated verification block as requested)

                    // Sequence Generation
                    const internalNroRegistro = `OP-${String(nextNumber).padStart(6, '0')}`;
                    nextNumber++;

                    // Execution
                    insertStmt.run(
                        internalNroRegistro,
                        op.fecha,
                        internalCodigo, // using derived reliable internal code 
                        op.nombre || '',
                        op.descripcion || '',
                        op.nro_factura_nc || '',
                        op.forma_adelanto || '',
                        op.operacion,
                        op.producto,
                        op.precio || null,
                        op.monto || null,
                        op.kg_credito || 0,
                        op.kg_abono || 0,
                        op.latas_credito || 0,
                        op.latas_abono || 0
                    );

                    metrics.imported++;

                } catch (rowError) {
                    console.error(`Error procesando fila ${filaVisual}:`, rowError);
                    metrics.errors++;
                    metrics.errorsDetails.push(`Fila ${filaVisual}: Error al insertar en BD. (${rowError.message})`);
                }
            }
        });

        // Run the mass ingestion in a single locked thread transaction
        ingestTransaction(operations);

        return NextResponse.json({
            success: true,
            summary: metrics
        }, { status: 200 });

    } catch (globalError) {
        console.error('API Import Operations Mass Error:', globalError);
        return NextResponse.json({ error: globalError.message || 'Error interno del servidor.' }, { status: 500 });
    }
}
