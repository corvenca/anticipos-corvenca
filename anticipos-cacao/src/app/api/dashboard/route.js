import { NextResponse } from 'next/server';
import db from '@/db';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const filterYear = searchParams.get('year') || yyyy.toString();
        const filterMonth = searchParams.get('month') || mm;

        let startDate, endDate;
        if (filterMonth === 'TODOS') {
            startDate = `${filterYear}-01-01`;
            endDate = `${filterYear}-12-31`;
        } else {
            startDate = `${filterYear}-${filterMonth}-01`;
            const nextMonth = new Date(filterYear, parseInt(filterMonth), 1);
            const lastDayObj = new Date(nextMonth - 1);
            endDate = `${lastDayObj.getFullYear()}-${String(lastDayObj.getMonth() + 1).padStart(2, '0')}-${String(lastDayObj.getDate()).padStart(2, '0')}`;
        }
        
        // --- 1. Top 10 Debtors (Cumulative up to End Date) ---
        const topDebtorsQuery = `
            SELECT 
                codigo_productor as codigo, 
                nombre,
                (SUM(kg_credito) - SUM(kg_abono)) as deuda_kg,
                (SUM(latas_credito) - SUM(latas_abono)) as deuda_latas
            FROM operations
            WHERE fecha <= ?
            GROUP BY codigo_productor, nombre
            HAVING deuda_kg > 0 OR deuda_latas > 0
            ORDER BY deuda_kg DESC, deuda_latas DESC
            LIMIT 10
        `;
        const topDebtors = db.prepare(topDebtorsQuery).all(endDate);

        // --- 2. Period KPIS (Filtered by Start/End Dates) ---
        const kpisQuery = `
            SELECT 
                SUM(CASE WHEN operacion = 'CREDITO' THEN kg_credito ELSE 0 END) as kg_credito_mes,
                SUM(CASE WHEN operacion = 'CREDITO' THEN latas_credito ELSE 0 END) as latas_credito_mes,
                SUM(CASE WHEN operacion = 'ABONO' THEN kg_abono ELSE 0 END) as kg_abono_mes,
                SUM(CASE WHEN operacion = 'ABONO' THEN latas_abono ELSE 0 END) as latas_abono_mes
            FROM operations
            WHERE fecha >= ? AND fecha <= ?
        `;
        const kpisResult = db.prepare(kpisQuery).get(startDate, endDate) || {
            kg_credito_mes: 0, latas_credito_mes: 0,
            kg_abono_mes: 0, latas_abono_mes: 0
        };

        // --- 3. Monthly Charts (Evolution of Advances - Physical Units, Filtered by Date Range) ---
        const chartQuery = `
            SELECT 
                strftime('%Y-%m', fecha) as mes,
                SUM(CASE WHEN operacion = 'CREDITO' THEN kg_credito ELSE 0 END) as kg_credito,
                SUM(CASE WHEN operacion = 'ABONO' THEN kg_abono ELSE 0 END) as kg_abono,
                SUM(CASE WHEN operacion = 'CREDITO' THEN latas_credito ELSE 0 END) as latas_credito,
                SUM(CASE WHEN operacion = 'ABONO' THEN latas_abono ELSE 0 END) as latas_abono
            FROM operations
            WHERE fecha >= ? AND fecha <= ?
            GROUP BY mes
            ORDER BY mes ASC
        `;
        const monthlyChart = db.prepare(chartQuery).all(startDate, endDate);

        // --- 4. Low Payment Rate Alert (Top 10 Worst Rate - INDICE COBRO) ---
        const allOpsQuery = `
            SELECT 
                codigo_productor as codigo, 
                nombre, 
                fecha, 
                operacion, 
                kg_credito, 
                kg_abono, 
                latas_credito, 
                latas_abono
            FROM operations
            WHERE fecha <= ?
            ORDER BY codigo_productor ASC, fecha ASC
        `;
        const allOps = db.prepare(allOpsQuery).all(endDate);
        
        function getLowRateProducers(ops, type) {
            const credCol = type === 'KG' ? 'kg_credito' : 'latas_credito';
            const abonoCol = type === 'KG' ? 'kg_abono' : 'latas_abono';
            const deudaCol = type === 'KG' ? 'deuda_kg' : 'deuda_latas';
            const today = new Date();
            const normalizedToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
            
            const byProducer = {};
            for (const op of ops) {
                if (!byProducer[op.codigo]) {
                    byProducer[op.codigo] = { 
                        nombre: op.nombre, 
                        credito: 0, 
                        abono: 0, 
                        ultimoMovtoAbono: null, 
                        ultimoMovtoCredito: null 
                    };
                }
                const p = byProducer[op.codigo];
                const credito = op[credCol] || 0;
                const abono = op[abonoCol] || 0;
                
                p.credito += credito;
                p.abono += abono;
                
                // Mantener los últimos movimientos comparando fechas completas
                if (op.fecha) {
                    const opDate = new Date(op.fecha.substring(0, 10) + 'T00:00:00');
                    if (credito > 0) {
                        if (!p.ultimoMovtoCredito || opDate > p.ultimoMovtoCredito) {
                            p.ultimoMovtoCredito = opDate;
                        }
                    }
                    if (abono > 0) {
                        if (!p.ultimoMovtoAbono || opDate > p.ultimoMovtoAbono) {
                            p.ultimoMovtoAbono = opDate;
                        }
                    }
                }
            }
            
            const results = [];
            
            for (const codigo in byProducer) {
                const p = byProducer[codigo];
                
                // Excluir si no tiene crédito
                if (p.credito === 0) continue;
                
                const deudaActual = p.credito - p.abono;
                
                let diasSinAbonar = 0;
                if (p.ultimoMovtoAbono) {
                    diasSinAbonar = Math.floor((normalizedToday - p.ultimoMovtoAbono) / (1000 * 60 * 60 * 24));
                } else if (p.ultimoMovtoCredito) {
                    diasSinAbonar = Math.floor((normalizedToday - p.ultimoMovtoCredito) / (1000 * 60 * 60 * 24));
                }
                
                if (diasSinAbonar < 0) diasSinAbonar = 0;
                
                // Criterio original de riesgo
                if (deudaActual > 0 && diasSinAbonar >= 15) {
                    const tasaAbono = (p.abono / p.credito) * 100;
                    results.push({
                        codigo,
                        nombre: p.nombre,
                        [credCol]: p.credito,
                        [abonoCol]: p.abono,
                        [deudaCol]: deudaActual,
                        tasa_abono: tasaAbono,
                        dias_sin_abonar: diasSinAbonar
                    });
                }
            }
            
            results.sort((a, b) => {
                // 1) menor tasa de abono
                if (a.tasa_abono !== b.tasa_abono) return a.tasa_abono - b.tasa_abono;
                // 2) más días sin abonar
                if (b.dias_sin_abonar !== a.dias_sin_abonar) return b.dias_sin_abonar - a.dias_sin_abonar;
                // 3) mayor deuda
                return b[deudaCol] - a[deudaCol];
            });
            
            return results.slice(0, 10);
        }
        
        const lowRatesKg = getLowRateProducers(allOps, 'KG');
        const lowRatesLatas = getLowRateProducers(allOps, 'LATAS');

        return NextResponse.json({
            topDebtors,
            kpis: kpisResult,
            monthlyChart,
            lowRatesKg,
            lowRatesLatas,
            period: { startDate, endDate }
        });

    } catch (error) {
        console.error("Dashboard API Error:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
