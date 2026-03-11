'use client';
import { useState, useEffect } from 'react';
import { Download, Search } from 'lucide-react';
import * as XLSX from 'xlsx';
import styles from './page.module.css';

export default function ReportsPage() {
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [operations, setOperations] = useState([]);

    const fetchReports = async () => {
        let url = '/api/reports';
        if (startDate && endDate) {
            url += `?startDate=${startDate}&endDate=${endDate}`;
        }
        try {
            const res = await fetch(url);
            const data = await res.json();
            if (!data.error && data.operations) {
                setOperations(data.operations);
            }
        } catch (err) {
            console.error(err);
        }
    };

    useEffect(() => {
        fetchReports();
    }, []);

    const handleExportExcel = () => {
        const dataToExport = operations.map(op => ({
            nro_registro: op.nro_registro,
            fecha: op.fecha,
            codigo_productor: op.codigo_productor,
            nombre: op.nombre,
            descripcion: op.descripcion,
            nro_factura_nc: op.nro_factura_nc,
            forma_adelanto: op.forma_adelanto,
            operacion: op.operacion,
            producto: op.producto,
            precio: op.precio,
            monto: op.monto,
            kg_credito: op.kg_credito,
            kg_abono: op.kg_abono,
            latas_credito: op.latas_credito,
            latas_abono: op.latas_abono
        }));

        const worksheet = XLSX.utils.json_to_sheet(dataToExport);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Operaciones');
        XLSX.writeFile(workbook, `Reporte_Anticipos_${new Date().toISOString().split('T')[0]}.xlsx`);
    };

    return (
        <div className={styles.container}>
            <div className={styles.filters}>
                <div className={styles.filterGroup}>
                    <label className={styles.label}>Fecha Inicio</label>
                    <input type="date" className={styles.input} value={startDate} onChange={e => setStartDate(e.target.value)} />
                </div>
                <div className={styles.filterGroup}>
                    <label className={styles.label}>Fecha Fin</label>
                    <input type="date" className={styles.input} value={endDate} onChange={e => setEndDate(e.target.value)} />
                </div>
                <button className={styles.btnPrimary} onClick={fetchReports}>
                    <Search size={18} /> Filtrar
                </button>
                <div style={{ flex: 1 }}></div>
                <button className={styles.btnSecondary} onClick={handleExportExcel} disabled={operations.length === 0}>
                    <Download size={18} /> DESCARGAR EXCEL
                </button>
            </div>

            <div className={styles.tableContainer}>
                <table>
                    <thead>
                        <tr>
                            <th>Nro Reg</th>
                            <th>Fecha</th>
                            <th>Productor</th>
                            <th>Operación</th>
                            <th>Producto</th>
                            <th>Monto</th>
                            <th>KG (Cd / Ab)</th>
                        </tr>
                    </thead>
                    <tbody>
                        {operations.map(op => (
                            <tr key={op.nro_registro}>
                                <td>{op.nro_registro}</td>
                                <td>{op.fecha}</td>
                                <td>{op.codigo_productor} - {op.nombre}</td>
                                <td>
                                    <span style={{
                                        padding: '0.25rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600,
                                        backgroundColor: op.operacion === 'CREDITO' ? 'rgba(239,68,68,0.2)' : 'rgba(16,185,129,0.2)',
                                        color: op.operacion === 'CREDITO' ? 'var(--danger)' : 'var(--success)'
                                    }}>
                                        {op.operacion}
                                    </span>
                                </td>
                                <td>{op.producto.replace('_', ' ')}</td>
                                <td>{op.monto ? `${op.monto}` : '-'}</td>
                                <td>
                                    <span style={{ color: 'var(--danger)' }}>{op.kg_credito || 0}</span> / <span style={{ color: 'var(--success)' }}>{op.kg_abono || 0}</span>
                                </td>
                            </tr>
                        ))}
                        {operations.length === 0 && (
                            <tr>
                                <td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                                    No hay operaciones en este rango.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
