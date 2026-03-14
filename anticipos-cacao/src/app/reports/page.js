'use client';
import { useState, useEffect } from 'react';
import { Search, Users, Scale, Package, Eraser, ArrowUp, ArrowDown, FileText, FileSpreadsheet } from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useRouter } from 'next/navigation';
import { logoBase64 } from '@/utils/logoBase64';
import styles from './page.module.css';

export default function ReportsPage() {
    const router = useRouter();

    // Tabs
    const [activeTab, setActiveTab] = useState('DEUDORES'); // 'OPERACIONES' | 'DEUDORES'

    // Form: Operaciones
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [operations, setOperations] = useState([]);

    // Form: Deudores
    const [debtSearch, setDebtSearch] = useState('');
    const [debtProduct, setDebtProduct] = useState('');
    const [minKg, setMinKg] = useState('');
    const [minLatas, setMinLatas] = useState('');
    const [sortConfig, setSortConfig] = useState({ field: 'deuda_kg', direction: 'DESC' });
    const [debtors, setDebtors] = useState([]);
    const [debtSummary, setDebtSummary] = useState({ totalProductores: 0, totalKgDeuda: 0, totalLatasDeuda: 0 });

    const fetchOperations = async () => {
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

    const fetchDebtors = async () => {
        let url = '/api/reports/debtors';
        const params = new URLSearchParams();
        if (debtSearch) params.append('search', debtSearch);
        if (debtProduct) params.append('producto', debtProduct);
        if (minKg) params.append('minKg', minKg);
        if (minLatas) params.append('minLatas', minLatas);
        params.append('sortField', sortConfig.field);
        params.append('sortDirection', sortConfig.direction);

        if (params.toString()) {
            url += `?${params.toString()}`;
        }

        try {
            const res = await fetch(url);
            const data = await res.json();
            if (!data.error && data.debtors) {
                setDebtors(data.debtors);
                if (data.summary) {
                    setDebtSummary(data.summary);
                }
            }
        } catch (err) {
            console.error('Error fetching debtors:', err);
        }
    };

    useEffect(() => {
        if (activeTab === 'OPERACIONES') {
            fetchOperations();
        } else if (activeTab === 'DEUDORES') {
            const delayDebounceFn = setTimeout(() => {
                fetchDebtors();
            }, 300); // 300ms debounce for text search and numerical inputs
            return () => clearTimeout(delayDebounceFn);
        }
    }, [activeTab, startDate, endDate, debtSearch, debtProduct, minKg, minLatas, sortConfig]);

    const handleSort = (field) => {
        setSortConfig((prev) => {
            if (prev.field === field) {
                return { field, direction: prev.direction === 'ASC' ? 'DESC' : 'ASC' };
            }
            return { field, direction: 'DESC' }; // Default to DESC for new fields (prioritizing major debts)
        });
    };

    const clearDebtorFilters = () => {
        setDebtSearch('');
        setDebtProduct('');
        setMinKg('');
        setMinLatas('');
        setSortConfig({ field: 'deuda_kg', direction: 'DESC' });
    };

    const handleExportExcelOps = () => {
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

    const handleExportExcelDebts = () => {
        if (!debtors || debtors.length === 0) {
            alert("No hay datos para exportar.");
            return;
        }

        // 1. Create Headers
        const headers = ["CODIGO", "NOMBRE", "CANT_KG", "CANT_LATAS"];

        // 2. Create Data Rows with valid numbers
        const dataRows = debtors.map(d => [
            d.codigo_productor,
            d.nombre,
            Number(d.deuda_kg),
            Number(d.deuda_latas)
        ]);

        // 3. Create Total Row using Excel SUM formulas natively
        // E.g., if there are 10 data rows, headers are on row 1 (index 0). Data is rows 2 to 11.
        // Formula should be SUM(C2:C11) and SUM(D2:D11)
        const lastDataRowExcelIndex = dataRows.length + 1; // 1 for header + data rows
        const totalRow = [
            "TOTAL",
            "",
            { t: 'n', f: `SUM(C2:C${lastDataRowExcelIndex})` },
            { t: 'n', f: `SUM(D2:D${lastDataRowExcelIndex})` }
        ];

        // 4. Build strict Array of Arrays matrix
        const aoa = [headers, ...dataRows, totalRow];
        const worksheet = XLSX.utils.aoa_to_sheet(aoa);

        // 5. Apply number formatting safely (if !ref exists)
        if (worksheet['!ref']) {
            const range = XLSX.utils.decode_range(worksheet['!ref']);
            // Apply format '0.00' to columns 2 (CANT_KG) and 3 (CANT_LATAS)
            for (let R = range.s.r + 1; R <= range.e.r; ++R) {
                const cellKg = worksheet[XLSX.utils.encode_cell({c: 2, r: R})];
                const cellLatas = worksheet[XLSX.utils.encode_cell({c: 3, r: R})];
                if (cellKg) cellKg.z = '0.00';
                if (cellLatas) cellLatas.z = '0.00';
            }

            // 6. Safe Autofilter (Does NOT include the Total Row)
            worksheet['!autofilter'] = {
                ref: XLSX.utils.encode_range({
                    s: { c: 0, r: 0 },
                    e: { c: 3, r: dataRows.length }
                })
            };

            // 7. Auto-width columns for aesthetics
            worksheet['!cols'] = [
                { wch: 15 }, // CODIGO
                { wch: 40 }, // NOMBRE
                { wch: 15 }, // CANT_KG
                { wch: 15 }  // CANT_LATAS
            ];
        }

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'tabla_productores_deuda');

        // 8. File Naming
        const today = new Date();
        const dd = String(today.getDate()).padStart(2, '0');
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const yyyy = today.getFullYear();
        XLSX.writeFile(workbook, `cuentas_por_cobrar_cacao_${yyyy}_${mm}_${dd}.xlsx`);
    };

    const handleExportPDFDebts = async () => {
        const doc = new jsPDF();
        
        // Date formatting: DD/MM/YYYY for title, YYYY_MM_DD for filename
        const today = new Date();
        const dd = String(today.getDate()).padStart(2, '0');
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const yyyy = today.getFullYear();
        const formattedDateTitle = `${dd}/${mm}/${yyyy}`;
        const formattedDateFile = `${yyyy}_${mm}_${dd}`;

        // --- Render Header ---
        let logoWidth = 0;
        const targetHeight = 18; // Desired height in mm

        if (logoBase64) {
            try {
                const imgProps = doc.getImageProperties(logoBase64);
                // Maintain aspect ratio
                logoWidth = (imgProps.width * targetHeight) / imgProps.height;
                doc.addImage(logoBase64, 'PNG', 14, 12, logoWidth, targetHeight);
            } catch (err) {
                console.warn("No se pudo cargar las propiedades del logo:", err);
            }
        }

        // Positioning for Text (Next to logo if it exists, otherwise standard left)
        const textStartX = logoBase64 && logoWidth > 0 ? 14 + logoWidth + 5 : 14;

        // Company Details
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text('CORPORACIÓN VENEZOLANA DE CACAO, C.A.', textStartX, 18);
        
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        doc.text('RIF: J-40614679-0', textStartX, 24);

        // Date right-aligned on the same level as RIF
        doc.setFontSize(10);
        doc.text(`Fecha: ${formattedDateTitle}`, 196, 24, { align: 'right' });

        // Report Title
        doc.setFontSize(14);
        doc.setFont("helvetica", "bold");
        doc.text('CUENTAS POR COBRAR', 14, 40);

        // Add autoTable
        autoTable(doc, {
            startY: 45,
            head: [["CODIGO", "NOMBRE", "CANT KG", "CANT LATAS"]],
            body: debtors.map(d => [
                d.codigo_productor,
                d.nombre,
                Number(d.deuda_kg).toFixed(2),
                Number(d.deuda_latas).toFixed(2)
            ]),
            foot: [["", "TOTAL EN KG Y LATAS", Number(debtSummary.totalKgDeuda).toFixed(2), Number(debtSummary.totalLatasDeuda).toFixed(2)]],
            theme: 'striped',
            styles: {
                fontSize: 10,
                cellPadding: 4,
                font: 'helvetica'
            },
            headStyles: {
                fillColor: [54, 54, 54],
                textColor: 255,
                halign: 'left'
            },
            footStyles: {
                fillColor: [240, 240, 240],
                textColor: [0, 0, 0],
                fontStyle: 'bold'
            },
            columnStyles: {
                0: { halign: 'left', cellWidth: 30 },
                1: { halign: 'left', cellWidth: 'auto' },
                2: { halign: 'right', cellWidth: 40 },
                3: { halign: 'right', cellWidth: 40 }
            }
        });

        doc.save(`cuentas_por_cobrar_cacao_${formattedDateFile}.pdf`);
    };

    const navigateToProducerOps = (codigo_productor) => {
        router.push(`/operations?producer=${codigo_productor}`);
    };

    const SortIcon = ({ field }) => {
        if (sortConfig.field !== field) return <span style={{ width: '16px', display: 'inline-block' }}></span>;
        return sortConfig.direction === 'ASC' 
            ? <ArrowUp size={14} style={{ display: 'inline-block', verticalAlign: 'middle', marginLeft: '4px' }} /> 
            : <ArrowDown size={14} style={{ display: 'inline-block', verticalAlign: 'middle', marginLeft: '4px' }} />;
    };

    return (
        <div className={styles.container}>
            <div className={styles.tabs}>
                <button 
                    className={`${styles.tab} ${activeTab === 'DEUDORES' ? styles.activeTab : ''}`}
                    onClick={() => setActiveTab('DEUDORES')}
                >
                    Productores con Deuda
                </button>
                <button 
                    className={`${styles.tab} ${activeTab === 'OPERACIONES' ? styles.activeTab : ''}`}
                    onClick={() => setActiveTab('OPERACIONES')}
                >
                    Historial de Operaciones
                </button>
            </div>

            {activeTab === 'OPERACIONES' && (
                <>
                    <div className={styles.filters}>
                        <div className={styles.filterGroup}>
                            <label className={styles.label}>Fecha Inicio</label>
                            <input type="date" className={styles.input} value={startDate} onChange={e => setStartDate(e.target.value)} />
                        </div>
                        <div className={styles.filterGroup}>
                            <label className={styles.label}>Fecha Fin</label>
                            <input type="date" className={styles.input} value={endDate} onChange={e => setEndDate(e.target.value)} />
                        </div>
                        <button className={styles.btnPrimary} onClick={fetchOperations}>
                            <Search size={18} /> Filtrar
                        </button>
                        <div style={{ flex: 1 }}></div>
                        <div className={styles.exportButtonsGroup}>
                            <button className={styles.btnExcel} onClick={handleExportExcelOps} disabled={operations.length === 0}>
                                <FileSpreadsheet size={16} /> Exportar Excel
                            </button>
                        </div>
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
                </>
            )}

            {activeTab === 'DEUDORES' && (
                <>
                    <div className={styles.summaryGrid}>
                        <div className={styles.summaryCard}>
                            <span className={styles.summaryLabel}><Users size={16} /> Productores Mostrados</span>
                            <span className={styles.summaryValue}>{debtSummary.totalProductores}</span>
                        </div>
                        <div className={styles.summaryCard}>
                            <span className={styles.summaryLabel}><Scale size={16} /> Total KG Deuda Mostrada</span>
                            <span className={`${styles.summaryValue} ${debtSummary.totalKgDeuda > 0 ? styles.danger : ''}`}>
                                {Number(debtSummary.totalKgDeuda).toFixed(2)} KG
                            </span>
                        </div>
                        <div className={styles.summaryCard}>
                            <span className={styles.summaryLabel}><Package size={16} /> Total LATAS Deuda Mostrada</span>
                            <span className={`${styles.summaryValue} ${debtSummary.totalLatasDeuda > 0 ? styles.danger : ''}`}>
                                {Number(debtSummary.totalLatasDeuda).toFixed(2)} LATAS
                            </span>
                        </div>
                    </div>

                    <div className={styles.filters}>
                        <div className={styles.filterGroup} style={{ flex: 1, minWidth: '200px' }}>
                            <label className={styles.label}>Buscar Productor (Nombre o Código)</label>
                            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                <Search size={18} style={{ position: 'absolute', left: '0.75rem', color: 'var(--text-secondary)' }} />
                                <input 
                                    type="text" 
                                    className={styles.input} 
                                    style={{ paddingLeft: '2.5rem', width: '100%' }}
                                    placeholder="Ej: 0001, Juan..." 
                                    value={debtSearch} 
                                    onChange={e => setDebtSearch(e.target.value)} 
                                />
                            </div>
                        </div>

                        <div className={styles.filterGroup}>
                            <label className={styles.label}>KG MAYOR A</label>
                            <input 
                                type="number" 
                                min="0" step="0.01" 
                                className={styles.input} 
                                placeholder="Ej: 100" 
                                value={minKg} 
                                onChange={e => setMinKg(e.target.value)} 
                            />
                        </div>

                        <div className={styles.filterGroup}>
                            <label className={styles.label}>LATAS MAYOR A</label>
                            <input 
                                type="number" 
                                min="0" step="0.01" 
                                className={styles.input} 
                                placeholder="Ej: 5" 
                                value={minLatas} 
                                onChange={e => setMinLatas(e.target.value)} 
                            />
                        </div>

                        <div className={styles.filterGroup}>
                            <label className={styles.label}>Producto</label>
                            <select 
                                className={styles.input} 
                                value={debtProduct} 
                                onChange={e => setDebtProduct(e.target.value)}
                            >
                                <option value="">Todos</option>
                                <option value="CACAO_SECO">Cacao Seco (KG)</option>
                                <option value="CACAO_BABA">Cacao en Baba (Latas)</option>
                            </select>
                        </div>
                        
                        <div className={styles.filterGroup} style={{ justifyContent: 'flex-end', paddingBottom: '2px' }}>
                            <button className={styles.btnPrimary} style={{ backgroundColor: 'var(--text-secondary)' }} onClick={clearDebtorFilters} title="Limpiar Filtros">
                                <Eraser size={18} />
                                LIMPIAR
                            </button>
                        </div>

                        <div style={{ flex: 1 }}></div>

                        <div className={styles.exportButtonsGroup}>
                            <button className={styles.btnExcel} onClick={handleExportExcelDebts} disabled={debtors.length === 0}>
                                <FileSpreadsheet size={16} /> Exportar Excel
                            </button>
                            <button className={styles.btnPdf} onClick={handleExportPDFDebts} disabled={debtors.length === 0}>
                                <FileText size={16} /> Exportar PDF
                            </button>
                        </div>
                    </div>

                    <div className={styles.tableContainer}>
                        <table>
                            <thead>
                                <tr>
                                    <th onClick={() => handleSort('codigo_productor')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                                        CÓDIGO <SortIcon field="codigo_productor" />
                                    </th>
                                    <th onClick={() => handleSort('nombre')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                                        PRODUCTOR <SortIcon field="nombre" />
                                    </th>
                                    <th onClick={() => handleSort('deuda_kg')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                                        TOTAL KG DEUDA <SortIcon field="deuda_kg" />
                                    </th>
                                    <th onClick={() => handleSort('deuda_latas')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                                        TOTAL LATAS DEUDA <SortIcon field="deuda_latas" />
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {debtors.map(d => (
                                    <tr 
                                        key={d.codigo_productor} 
                                        className={styles.clickableRow} 
                                        onClick={() => navigateToProducerOps(d.codigo_productor)}
                                        title="Haga clic para ver el detalle de operaciones de este productor"
                                    >
                                        <td><strong>{d.codigo_productor}</strong></td>
                                        <td>{d.nombre}</td>
                                        <td style={{ color: d.deuda_kg > 0 ? 'var(--danger)' : 'inherit', fontWeight: d.deuda_kg > 0 ? '600' : 'normal' }}>
                                            {Number(d.deuda_kg).toFixed(2)}
                                        </td>
                                        <td style={{ color: d.deuda_latas > 0 ? 'var(--danger)' : 'inherit', fontWeight: d.deuda_latas > 0 ? '600' : 'normal' }}>
                                            {Number(d.deuda_latas).toFixed(2)}
                                        </td>
                                    </tr>
                                ))}
                                {debtors.length === 0 && (
                                    <tr>
                                        <td colSpan="4" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                                            No se encontraron productores con deuda que coincidan con la búsqueda.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </div>
    );
}
