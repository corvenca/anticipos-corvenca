import { NextResponse } from 'next/server';
import db from '../../../../db';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const producto = searchParams.get('producto');
        const search = searchParams.get('search'); // Productor name or code
        const minKg = searchParams.get('minKg');
        const minLatas = searchParams.get('minLatas');
        const sortField = searchParams.get('sortField') || 'deuda_kg';
        const sortDirection = searchParams.get('sortDirection') || 'DESC';

        let query = `
            SELECT 
                p.codigo as codigo_productor, 
                p.nombre_apellido as nombre,
                SUM(COALESCE(o.kg_credito, 0)) as total_kg_credito,
                SUM(COALESCE(o.kg_abono, 0)) as total_kg_abono,
                SUM(COALESCE(o.latas_credito, 0)) as total_latas_credito,
                SUM(COALESCE(o.latas_abono, 0)) as total_latas_abono,
                (SUM(COALESCE(o.kg_credito, 0)) - SUM(COALESCE(o.kg_abono, 0))) as deuda_kg,
                (SUM(COALESCE(o.latas_credito, 0)) - SUM(COALESCE(o.latas_abono, 0))) as deuda_latas
            FROM producers p
            LEFT JOIN operations o ON p.codigo = o.codigo_productor
        `;

        const conditions = [];
        const params = [];

        if (producto) {
            conditions.push("o.producto = ?");
            params.push(producto);
        }

        if (search) {
            conditions.push("(p.codigo LIKE ? OR p.nombre_apellido LIKE ?)");
            params.push(`%${search}%`, `%${search}%`);
        }

        if (conditions.length > 0) {
            query += " WHERE " + conditions.join(" AND ");
        }

        // Group by producer
        query += " GROUP BY p.codigo, p.nombre_apellido ";

        // Dynamic Having Filters
        const havingConditions = [];
        
        if (minKg && parseFloat(minKg) >= 0) {
            havingConditions.push("(SUM(COALESCE(o.kg_credito, 0)) - SUM(COALESCE(o.kg_abono, 0))) > ?");
            params.push(parseFloat(minKg));
        }
        
        if (minLatas && parseFloat(minLatas) >= 0) {
            havingConditions.push("(SUM(COALESCE(o.latas_credito, 0)) - SUM(COALESCE(o.latas_abono, 0))) > ?");
            params.push(parseFloat(minLatas));
        }

        if (havingConditions.length > 0) {
            // Using OR logic if both exist according to rules (cumplen al menos una condicion si se pasan variables)
            query += " HAVING " + havingConditions.join(" OR ");
        }

        // Dynamic Sorting logic
        const validSortFields = {
            'codigo_productor': 'p.codigo',
            'nombre': 'p.nombre_apellido',
            'deuda_kg': 'deuda_kg',
            'deuda_latas': 'deuda_latas'
        };

        const finalSortField = validSortFields[sortField] || 'deuda_kg';
        const finalSortDir = sortDirection.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

        query += ` ORDER BY ${finalSortField} ${finalSortDir}`;
        if (finalSortField !== 'deuda_kg') {
            query += `, deuda_kg DESC`; // Fallback secondary sort
        } else {
            query += `, deuda_latas DESC`; // Original fallback
        }

        const stmt = db.prepare(query);
        const debtors = stmt.all(...params);

        // Pre-calculate summary accurately based on the returned filtered rows
        const summary = {
            totalProductores: debtors.length,
            totalKgDeuda: 0,
            totalLatasDeuda: 0
        };

        debtors.forEach(d => {
            // Summarize all debts mathematically (including those in favor of the producer) to match operations summary
            summary.totalKgDeuda += d.deuda_kg;
            summary.totalLatasDeuda += d.deuda_latas;
            
            // Format fallback values if no movements (left join outputs null natively treated by coalesce to 0, but good to be explicit for frontend)
            d.deuda_kg = d.deuda_kg || 0;
            d.deuda_latas = d.deuda_latas || 0;
        });

        // Use precise formatting for JSON transmission
        summary.totalKgDeuda = parseFloat(summary.totalKgDeuda.toFixed(2));
        summary.totalLatasDeuda = parseFloat(summary.totalLatasDeuda.toFixed(2));

        return NextResponse.json({ debtors, summary }, { status: 200 });
    } catch (error) {
        console.error('Error fetching debtors report:', error);
        return NextResponse.json({ error: 'Failed to fetch debtors report' }, { status: 500 });
    }
}
