import { NextResponse } from 'next/server';
import db from '@/db';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const startDate = searchParams.get('startDate');
        const endDate = searchParams.get('endDate');

        // Filter operations
        let dateFilter = '';
        let params = [];
        if (startDate && endDate) {
            dateFilter = 'WHERE fecha >= ? AND fecha <= ?';
            params = [startDate, endDate];
        }

        const operationsList = db.prepare(`SELECT * FROM operations ${dateFilter} ORDER BY fecha DESC`).all(...params);

        // Debtors (Producers who owe KG or Latas)
        const debtorsQuery = `
      SELECT 
        codigo_productor as codigo, 
        nombre,
        SUM(kg_credito) - SUM(kg_abono) as kg_pendientes,
        SUM(latas_credito) - SUM(latas_abono) as latas_pendientes
      FROM operations
      GROUP BY codigo_productor, nombre
      HAVING kg_pendientes > 0 OR latas_pendientes > 0
      ORDER BY kg_pendientes DESC
    `;
        const debtors = db.prepare(debtorsQuery).all();

        // Monthly aggregation for charts
        const monthlyQuery = `
      SELECT 
        strftime('%Y-%m', fecha) as mes,
        SUM(CASE WHEN operacion = 'CREDITO' THEN monto ELSE 0 END) as total_creditos,
        SUM(CASE WHEN operacion = 'ABONO' THEN monto ELSE 0 END) as total_abonos,
        SUM(kg_credito) as total_kg_credito,
        SUM(kg_abono) as total_kg_abono
      FROM operations
      GROUP BY mes
      ORDER BY mes ASC
      LIMIT 12
    `;
        const monthlyData = db.prepare(monthlyQuery).all();

        // Total Advances this month
        const thisMonth = new Date().toISOString().slice(0, 7); // YYYY-MM
        const currentMonthAdvancesQuery = `
      SELECT 
        SUM(monto) as total
      FROM operations
      WHERE operacion = 'CREDITO' AND strftime('%Y-%m', fecha) = ?
    `;
        const thisMonthAdvancesObj = db.prepare(currentMonthAdvancesQuery).get(thisMonth);
        const thisMonthAdvances = thisMonthAdvancesObj.total || 0;

        return NextResponse.json({
            operations: operationsList,
            debtors,
            monthlyData,
            thisMonthAdvances
        });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
