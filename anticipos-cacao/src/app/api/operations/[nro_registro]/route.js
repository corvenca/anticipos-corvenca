import { NextResponse } from 'next/server';
import db from '@/db';
import { getSession } from '@/lib/session';

export async function PUT(request, { params }) {
    try {
        const session = await getSession();
        if (!session || session.role === 'CONSULTA') {
            return NextResponse.json({ error: 'No Autorizado: Nivel de acceso insuficiente para editar operaciones.' }, { status: 403 });
        }

        const paramsAwaited = await params;
        const nro_registro = paramsAwaited.nro_registro;
        const data = await request.json();

        let {
            fecha, codigo_productor, nombre, descripcion,
            nro_factura_nc, forma_adelanto, operacion, producto,
            precio, monto, kg_credito, kg_abono, latas_credito, latas_abono
        } = data;

        if (!fecha || !codigo_productor || !operacion || !producto) {
            return NextResponse.json({ error: 'Faltan campos obligatorios' }, { status: 400 });
        }

        if (operacion === 'CREDITO' && !forma_adelanto) {
            return NextResponse.json({ error: 'Falta Forma de Adelanto para operaciones de CRÉDITO' }, { status: 400 });
        }

        // Sanitize and Uppercase text fields
        nombre = (nombre || '').toUpperCase().trim();
        descripcion = (descripcion || '').toUpperCase().trim();
        nro_factura_nc = (nro_factura_nc || '').toUpperCase().trim();

        // Validate numeric fields
        const isInvalidNumber = (val) => val !== null && val !== '' && isNaN(Number(val));

        if (
            isInvalidNumber(precio) || isInvalidNumber(monto) ||
            isInvalidNumber(kg_credito) || isInvalidNumber(kg_abono) ||
            isInvalidNumber(latas_credito) || isInvalidNumber(latas_abono)
        ) {
            return NextResponse.json({ error: 'El campo solo admite valores numéricos.' }, { status: 400 });
        }

        // Enforce Producto type locking
        if (producto === 'CACAO_SECO') {
            latas_credito = 0;
            latas_abono = 0;
        } else if (producto === 'CACAO_BABA') {
            kg_credito = 0;
            kg_abono = 0;
        }

        // Enforce ABONO vs CREDITO business rules
        if (operacion === 'CREDITO') {
            nro_factura_nc = '';
            kg_abono = 0;
            latas_abono = 0;

            const hasC = Number(monto) > 0 || Number(kg_credito) > 0 || Number(latas_credito) > 0;
            if (!hasC) {
                return NextResponse.json({ error: 'Para CREDITO, debe ingresar al menos Monto, KG Crédito o Latas Crédito.' }, { status: 400 });
            }
        } else if (operacion === 'ABONO') {
            forma_adelanto = '';
            monto = null;
            precio = null;
            kg_credito = 0;
            latas_credito = 0;

            const hasA = Number(kg_abono) > 0 || Number(latas_abono) > 0;
            if (!hasA) {
                return NextResponse.json({ error: 'Para ABONO, debe ingresar al menos KG Abono o Latas Abono.' }, { status: 400 });
            }

            // Abono Balance Validation
            const ops = db.prepare('SELECT * FROM operations WHERE codigo_productor = ? AND producto = ? AND nro_registro != ?').all(codigo_productor, producto, nro_registro);

            let saldo = 0;
            if (producto === 'CACAO_SECO') {
                const sumCred = ops.reduce((acc, row) => acc + (parseFloat(row.kg_credito) || 0), 0);
                const sumAbono = ops.reduce((acc, row) => acc + (parseFloat(row.kg_abono) || 0), 0);
                saldo = sumCred - sumAbono;

                if (saldo <= 0) {
                    return NextResponse.json({ error: 'Este productor no posee deuda pendiente para este producto.' }, { status: 400 });
                }
                if (Number(kg_abono) > saldo) {
                    return NextResponse.json({ error: 'El abono excede el saldo pendiente del productor.' }, { status: 400 });
                }
            } else if (producto === 'CACAO_BABA') {
                const sumCred = ops.reduce((acc, row) => acc + (parseFloat(row.latas_credito) || 0), 0);
                const sumAbono = ops.reduce((acc, row) => acc + (parseFloat(row.latas_abono) || 0), 0);
                saldo = sumCred - sumAbono;

                if (saldo <= 0) {
                    return NextResponse.json({ error: 'Este productor no posee deuda pendiente para este producto.' }, { status: 400 });
                }
                if (Number(latas_abono) > saldo) {
                    return NextResponse.json({ error: 'El abono excede el saldo pendiente del productor.' }, { status: 400 });
                }
            }
        }

        const stmt = db.prepare(`
            UPDATE operations 
            SET fecha = ?, codigo_productor = ?, nombre = ?, descripcion = ?,
                nro_factura_nc = ?, forma_adelanto = ?, operacion = ?, producto = ?,
                precio = ?, monto = ?, kg_credito = ?, kg_abono = ?, latas_credito = ?, latas_abono = ?,
                modificado_por = ?
            WHERE nro_registro = ?
        `);

        const info = stmt.run(
            fecha, codigo_productor, nombre, descripcion || '',
            nro_factura_nc || '', forma_adelanto, operacion, producto,
            precio || null, monto || null, kg_credito || 0, kg_abono || 0, latas_credito || 0, latas_abono || 0,
            session.name,
            nro_registro
        );

        if (info.changes === 0) {
            return NextResponse.json({ error: 'Operación no encontrada' }, { status: 404 });
        }

        return NextResponse.json({ success: true, message: 'Operación actualizada correctamente.' }, { status: 200 });
    } catch (error) {
        console.error('Update operation error:', error);
        return NextResponse.json({ error: 'Error: no se pudo actualizar la operación.' }, { status: 500 });
    }
}

export async function DELETE(request, { params }) {
    try {
        const session = await getSession();
        if (!session || session.role !== 'ADMIN') {
            return NextResponse.json({ error: 'No Autorizado: Eliminar requiere privilegios de Administrador.' }, { status: 403 });
        }

        const paramsAwaited = await params;
        const nro_registro = paramsAwaited.nro_registro;

        const stmt = db.prepare('DELETE FROM operations WHERE nro_registro = ?');
        const info = stmt.run(nro_registro);

        if (info.changes === 0) {
            return NextResponse.json({ error: 'Operación no encontrada' }, { status: 404 });
        }

        return NextResponse.json({ success: true, message: 'Operación eliminada correctamente.' }, { status: 200 });
    } catch (error) {
        console.error('Delete operation error:', error);
        return NextResponse.json({ error: 'Error: no se pudo eliminar la operación.' }, { status: 500 });
    }
}
