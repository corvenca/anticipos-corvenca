import { NextResponse } from 'next/server';
import db from '@/db';
import { getSession } from '@/lib/session';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const page = parseInt(searchParams.get('page') || '1', 10);
        const limit = parseInt(searchParams.get('limit') || '50', 10);
        const search = searchParams.get('search') || '';
        const selectedProducerCode = searchParams.get('producer') || '';
        const fechaDesde = searchParams.get('fechaDesde') || '';
        const fechaHasta = searchParams.get('fechaHasta') || '';
        const filtroProducto = searchParams.get('producto') || '';
        const filtroOperacion = searchParams.get('operacion') || '';

        let whereClauses = [];
        let params = [];

        if (selectedProducerCode) {
            whereClauses.push('codigo_productor = ?');
            params.push(selectedProducerCode);
        } else if (search) {
            whereClauses.push('(LOWER(nombre) LIKE ? OR LOWER(codigo_productor) LIKE ? OR LOWER(nro_registro) LIKE ?)');
            const searchPattern = `%${search.toLowerCase()}%`;
            params.push(searchPattern, searchPattern, searchPattern);
        }

        if (fechaDesde) {
            whereClauses.push('fecha >= ?');
            params.push(fechaDesde);
        }
        if (fechaHasta) {
            whereClauses.push('fecha <= ?');
            params.push(fechaHasta);
        }
        if (filtroProducto) {
            whereClauses.push('producto = ?');
            params.push(filtroProducto);
        }
        if (filtroOperacion) {
            whereClauses.push('operacion = ?');
            params.push(filtroOperacion);
        }

        const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';

        // 1. Get Aggregated Totals + Count
        const countQuery = `
            SELECT 
                COUNT(*) as totalRegistros,
                SUM(monto) as totalMonto,
                SUM(kg_credito) as totalKgCredito,
                SUM(kg_abono) as totalKgAbono,
                SUM(latas_credito) as totalLatasCredito,
                SUM(latas_abono) as totalLatasAbono
            FROM operations
            ${whereSql}
        `;
        const totals = db.prepare(countQuery).get(...params);

        // 2. Get Paginated Rows
        const offset = (page - 1) * limit;
        const dataQuery = `
            SELECT * FROM operations 
            ${whereSql}
            ORDER BY fecha DESC, nro_registro DESC
            LIMIT ? OFFSET ?
        `;
        const operations = db.prepare(dataQuery).all(...params, limit, offset);

        const summary = {
            registros: totals.totalRegistros || 0,
            monto: parseFloat((totals.totalMonto || 0).toFixed(2)),
            kgCredito: parseFloat((totals.totalKgCredito || 0).toFixed(2)),
            kgAbono: parseFloat((totals.totalKgAbono || 0).toFixed(2)),
            latasCredito: parseFloat((totals.totalLatasCredito || 0).toFixed(2)),
            latasAbono: parseFloat((totals.totalLatasAbono || 0).toFixed(2)),
            saldoKg: parseFloat(((totals.totalKgCredito || 0) - (totals.totalKgAbono || 0)).toFixed(2)),
            saldoLatas: parseFloat(((totals.totalLatasCredito || 0) - (totals.totalLatasAbono || 0)).toFixed(2)),
            totalPages: Math.ceil((totals.totalRegistros || 0) / limit)
        };

        return NextResponse.json({
            data: operations,
            summary: summary,
            page: page,
            limit: limit
        });
    } catch (error) {
        console.error("GET Operations Error:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const session = await getSession();
        if (!session || session.role === 'CONSULTA') {
            return NextResponse.json({ error: 'No Autorizado: Nivel de acceso insuficiente.' }, { status: 403 });
        }

        const data = await request.json();
        let {
            nro_registro, fecha, codigo_productor, nombre, descripcion,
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
            const ops = db.prepare('SELECT * FROM operations WHERE codigo_productor = ? AND producto = ?').all(codigo_productor, producto);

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

        // Generar nro_registro automáticamente antes de insertar
        const result = db.prepare("SELECT nro_registro FROM operations WHERE nro_registro LIKE 'OP-%' ORDER BY CAST(SUBSTR(nro_registro, 4) AS INTEGER) DESC LIMIT 1").get();
        let nextNumber = 1;
        if (result && result.nro_registro) {
            const currentNum = parseInt(result.nro_registro.substring(3), 10);
            if (!isNaN(currentNum)) {
                nextNumber = currentNum + 1;
            }
        }
        const actualNroRegistro = `OP-${nextNumber.toString().padStart(6, '0')}`;

        const stmt = db.prepare(`
      INSERT INTO operations (
        nro_registro, fecha, codigo_productor, nombre, descripcion,
        nro_factura_nc, forma_adelanto, operacion, producto,
        precio, monto, kg_credito, kg_abono, latas_credito, latas_abono,
        creado_por
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

        stmt.run(
            actualNroRegistro, fecha, codigo_productor, nombre, descripcion || '',
            nro_factura_nc || '', forma_adelanto, operacion, producto,
            precio || null, monto || null, kg_credito || 0, kg_abono || 0, latas_credito || 0, latas_abono || 0,
            session.name
        );

        return NextResponse.json({ success: true, nro_registro: actualNroRegistro }, { status: 201 });
    } catch (error) {
        if (error.code === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
            return NextResponse.json({ error: 'Error: número de operación duplicado.' }, { status: 400 });
        }
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
