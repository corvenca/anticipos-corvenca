'use client';
import { useState, useEffect, useRef } from 'react';
import { Plus, Edit2, Trash2, X, Upload, CheckCircle2 } from 'lucide-react';
import * as XLSX from 'xlsx';
import styles from './page.module.css';

export default function ProducersPage() {
    const [producers, setProducers] = useState([]);
    const [search, setSearch] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [error, setError] = useState(null);
    const [formData, setFormData] = useState({
        codigo: '', nombre_apellido: '', direccion: '', cedula: '', telefono: ''
    });
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [producerToDelete, setProducerToDelete] = useState(null);
    const [deleteError, setDeleteError] = useState(null);
    const [successMessage, setSuccessMessage] = useState(null);
    const [userRole, setUserRole] = useState(null);

    // Bulk Import State
    const [isImportPreviewOpen, setIsImportPreviewOpen] = useState(false);
    const [importData, setImportData] = useState([]);
    const [isImporting, setIsImporting] = useState(false);
    const [isReportOpen, setIsReportOpen] = useState(false);
    const [importReport, setImportReport] = useState(null);

    // Bulk Delete State
    const [selectedProducers, setSelectedProducers] = useState([]);
    const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
    const [isBulkDeleting, setIsBulkDeleting] = useState(false);
    const [bulkDeleteReport, setBulkDeleteReport] = useState(null);
    const [isBulkDeleteReportOpen, setIsBulkDeleteReportOpen] = useState(false);

    // Refs for sequential focus and file inputs
    const nombreRef = useRef(null);
    const direccionRef = useRef(null);
    const cedulaRef = useRef(null);
    const telefonoRef = useRef(null);
    const fileInputRef = useRef(null);

    const fetchProducers = async () => {
        try {
            const res = await fetch('/api/producers');
            const data = await res.json();
            if (!data.error) setProducers(data);
        } catch (error) {
            console.error('Error fetching producers:', error);
        }
    };

    const fetchSession = async () => {
        try {
           const res = await fetch('/api/auth/session');
           const data = await res.json();
           if (data.authenticated) setUserRole(data.user.role);
        } catch (e) { console.error(e) }
    };

    useEffect(() => {
        fetchProducers();
        fetchSession();
    }, []);

    const handleOpenModal = (producer = null) => {
        if (producer) {
            setFormData(producer);
            setIsEditing(true);
        } else {
            setFormData({ codigo: '', nombre_apellido: '', direccion: '', cedula: '', telefono: '' });
            setIsEditing(false);
        }
        setIsModalOpen(true);
        setTimeout(() => {
            if (nombreRef.current) {
                nombreRef.current.focus();
            }
        }, 50);
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setError(null);
        setFormData({ codigo: '', nombre_apellido: '', direccion: '', cedula: '', telefono: '' });
    };

    const handleChange = (e) => {
        let { name, value } = e.target;
        if (name === 'nombre_apellido' || name === 'direccion') {
            value = value.toUpperCase();
        }
        if (name === 'cedula' || name === 'telefono') {
            value = value.replace(/\D/g, ''); // Remove non-numeric characters
        }
        setError(null);
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleKeyDown = (e, nextRef, isLast = false) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (!isLast && nextRef?.current) {
                nextRef.current.focus();
            } else if (isLast) {
                // Determine if valid before submitting
                if (formData.nombre_apellido.trim() && formData.cedula.trim() && formData.telefono.trim() && formData.direccion.trim()) {
                    handleSubmit(e);
                }
            }
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const url = isEditing ? `/api/producers/${formData.codigo}` : '/api/producers';
        const method = isEditing ? 'PUT' : 'POST';

        try {
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
            });
            const data = await res.json();

            if (!res.ok) {
                const errorMsg = data.message || data.error || 'ERROR: No se pudo guardar el productor. Verifique los datos.';
                setError(errorMsg);

                // Try to focus errored field based on backend code/message keywords
                setTimeout(() => {
                    const lowercaseMsg = errorMsg.toLowerCase();
                    if (lowercaseMsg.includes('nombre')) nombreRef.current?.focus();
                    else if (lowercaseMsg.includes('cédula') || lowercaseMsg.includes('cedula')) cedulaRef.current?.focus();
                    else if (lowercaseMsg.includes('direcci')) direccionRef.current?.focus();
                    else if (lowercaseMsg.includes('tel')) telefonoRef.current?.focus();
                }, 50);

                return;
            }

            handleCloseModal();
            fetchProducers();
        } catch (error) {
            console.error('Error saving producer:', error);
            setError('ERROR: Fallo en la comunicación con el servidor.');
        }
    };

    const triggerDelete = (codigo) => {
        setProducerToDelete(codigo);
        setDeleteError(null);
        setIsDeleteModalOpen(true);
    };

    const confirmDelete = async () => {
        try {
            const res = await fetch(`/api/producers/${producerToDelete}`, { method: 'DELETE' });
            const data = await res.json();

            if (!res.ok) {
                setDeleteError(data.message || data.error || 'ERROR: No se pudo eliminar el productor.');
                return;
            }

            setIsDeleteModalOpen(false);
            setProducerToDelete(null);
            fetchProducers();

            setSuccessMessage("Productor eliminado correctamente.");
            setTimeout(() => setSuccessMessage(null), 3000);
        } catch (error) {
            console.error('Error deleting producer:', error);
            setDeleteError('ERROR: Fallo en la comunicación con el servidor.');
        }
    };

    const cancelDelete = () => {
        setIsDeleteModalOpen(false);
        setProducerToDelete(null);
        setDeleteError(null);
    };

    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const bstr = evt.target.result;
                const wb = XLSX.read(bstr, { type: 'binary' });
                const wsname = wb.SheetNames[0];
                const ws = wb.Sheets[wsname];

                // Read as array of arrays first to grab the exact headers
                const rawData = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
                if (rawData.length < 2) {
                    alert('El archivo parece no tener suficientes datos.');
                    return;
                }

                // Find the first actual header row (ignoring completely blank top rows)
                let headerRowIndex = 0;
                while (headerRowIndex < rawData.length) {
                    const row = rawData[headerRowIndex];
                    // If row has at least one string, we consider it the header row
                    if (row && row.some(cell => String(cell).trim() !== '')) {
                        break;
                    }
                    headerRowIndex++;
                }

                if (headerRowIndex >= rawData.length) {
                    alert('No se encontraron encabezados válidos en el archivo.');
                    return;
                }

                const rawHeaders = rawData[headerRowIndex];

                // Normalize Headers function
                const normalizeHeader = (header) => {
                    if (!header) return '';
                    let norm = String(header).toUpperCase();
                    // Remove accents/tildes
                    norm = norm.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
                    // Remove extra spaces
                    norm = norm.trim().replace(/\s{2,}/g, ' ');
                    return norm;
                };

                const normalizedHeaders = rawHeaders.map(normalizeHeader);

                // Keep track for debugging/logging
                console.log('--- EXCEL IMPORT DEBUG ---');
                console.log('Raw Headers Read:', rawHeaders);
                console.log('Normalized Headers:', normalizedHeaders);

                // Mapping functions for known columns
                const getMappedKey = (normHdr) => {
                    if (['CODIGO', 'CÓDIGO', 'COD'].includes(normHdr)) return 'codigo';
                    if (['NOMBRE_APELLIDO', 'NOMBRE Y APELLIDO', 'NOMBRES Y APELLIDOS', 'NOMBRE', 'PRODUCTOR', 'NOMBRES'].includes(normHdr)) return 'nombre_apellido';
                    if (['CEDULA', 'C.I.', 'CI', 'DOCUMENTO', 'ID'].includes(normHdr)) return 'cedula';
                    if (['TELEFONO', 'TEL', 'CELULAR', 'CEL'].includes(normHdr)) return 'telefono';
                    if (['DIRECCION', 'DIR', 'UBICACION', 'DOMICILIO'].includes(normHdr)) return 'direccion';
                    return normHdr.toLowerCase().replace(/\s+/g, '_'); // fallback
                };

                const mappedKeys = normalizedHeaders.map(getMappedKey);
                console.log('Mapped Internal Keys:', mappedKeys);
                console.log('--------------------------');

                // Now construct the JSON payload mapping the rest of the rows
                const mappedData = [];
                for (let i = headerRowIndex + 1; i < rawData.length; i++) {
                    const row = rawData[i];
                    // Skip completely empty rows
                    if (!row || !row.some(cell => String(cell).trim() !== '')) continue;

                    const rowObj = {};
                    mappedKeys.forEach((key, colIndex) => {
                        if (key) {
                            rowObj[key] = row[colIndex] !== undefined && row[colIndex] !== null ? String(row[colIndex]).trim() : '';
                        }
                    });

                    // Add debugging field to the object for preview window
                    rowObj._raw_leido = JSON.stringify(rowObj);
                    mappedData.push(rowObj);
                }

                if (mappedData.length > 0) {
                    setImportData(mappedData);
                    setIsImportPreviewOpen(true);
                } else {
                    alert("El archivo Excel está vacío o no contiene filas de datos.");
                }
            } catch (err) {
                console.error("Error reading excel:", err);
                alert("No se pudo leer el archivo Excel. Asegúrese de que sea un formato válido.");
            }
        };
        reader.readAsBinaryString(file);

        // Reset input for next time
        e.target.value = '';
    };

    const confirmImport = async () => {
        setIsImporting(true);
        try {
            const res = await fetch('/api/producers/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ producers: importData })
            });
            const data = await res.json();

            if (!res.ok) {
                alert(data.error || 'Error en la importación masiva.');
                setIsImporting(false);
                return;
            }

            setIsImportPreviewOpen(false);
            setImportData([]);
            setImportReport(data.summary);
            setIsReportOpen(true);

            fetchProducers();

        } catch (error) {
            console.error('Error importing:', error);
            alert('Error de comunicación con el servidor al importar.');
        } finally {
            setIsImporting(false);
        }
    };



    const filteredProducers = producers.filter(p =>
        p.nombre_apellido.toLowerCase().includes(search.toLowerCase()) ||
        p.codigo.toLowerCase().includes(search.toLowerCase())
    );

    const handleSelectAll = (e) => {
        if (e.target.checked) {
            setSelectedProducers(filteredProducers.map(p => p.codigo));
        } else {
            setSelectedProducers([]);
        }
    };

    const handleSelectOne = (e, codigo) => {
        if (e.target.checked) {
            setSelectedProducers(prev => [...prev, codigo]);
        } else {
            setSelectedProducers(prev => prev.filter(c => c !== codigo));
        }
    };

    const confirmBulkDelete = async () => {
        setIsBulkDeleting(true);
        try {
            const res = await fetch('/api/producers/bulk-delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ codigos: selectedProducers })
            });
            const data = await res.json();

            if (!res.ok) {
                alert(data.error || 'Error en la eliminación masiva.');
            } else {
                setBulkDeleteReport(data.summary);
                setIsBulkDeleteReportOpen(true);
                setSelectedProducers([]);
                fetchProducers();
            }
            setIsBulkDeleteModalOpen(false);
        } catch (error) {
            console.error('Error bulk deleting producers:', error);
            alert('Error de comunicación con el servidor al eliminar masivamente.');
            setIsBulkDeleteModalOpen(false);
        } finally {
            setIsBulkDeleting(false);
        }
    };

    return (
        <div className={styles.container}>
            <div className={styles.header}>
                <div className={styles.actions}>
                    <div className={styles.searchWrapper}>
                        <input
                            type="text"
                            placeholder="Buscar por código o nombre..."
                            className={styles.searchInput}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                </div>
                <div style={{ display: 'flex', gap: '1rem' }}>
                    {selectedProducers.length > 0 && userRole === 'ADMIN' && (
                        <button className={`${styles.btnPrimary} ${styles.btnDanger}`} onClick={() => setIsBulkDeleteModalOpen(true)} style={{ backgroundColor: 'var(--danger)', borderColor: 'var(--danger)' }}>
                            <Trash2 size={18} />
                            Eliminar Seleccionados ({selectedProducers.length})
                        </button>
                    )}

                    {userRole === 'ADMIN' && (
                       <>
                          <input
                              type="file"
                              ref={fileInputRef}
                              hidden
                              accept=".xlsx, .xls, .csv"
                              onChange={handleFileUpload}
                          />
                          <button className={styles.btnImport} onClick={() => fileInputRef.current?.click()}>
                              <Upload size={18} />
                              IMPORTAR EXCEL
                          </button>
                       </>
                    )}

                    {userRole !== 'CONSULTA' && (
                       <button className={styles.btnPrimary} onClick={() => handleOpenModal()}>
                           <Plus size={20} />
                           Nuevo Productor
                       </button>
                    )}
                </div>
            </div>

            <div className={styles.tableContainer}>
                <table>
                    <thead>
                        <tr>
                            {userRole === 'ADMIN' && (
                                <th style={{ width: '40px', textAlign: 'center' }}>
                                    <input
                                        type="checkbox"
                                        checked={filteredProducers.length > 0 && selectedProducers.length === filteredProducers.length}
                                        onChange={handleSelectAll}
                                    />
                                </th>
                            )}
                            <th>Código</th>
                            <th>Nombres y Apellidos</th>
                            <th>Cédula</th>
                            <th>Teléfono</th>
                            <th>Dirección</th>
                            {userRole !== 'CONSULTA' && <th>Acciones</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {filteredProducers.map(producer => (
                            <tr key={producer.codigo} className={selectedProducers.includes(producer.codigo) ? styles.selectedRow : ''}>
                                {userRole === 'ADMIN' && (
                                   <td style={{ textAlign: 'center' }}>
                                       <input
                                           type="checkbox"
                                           checked={selectedProducers.includes(producer.codigo)}
                                           onChange={(e) => handleSelectOne(e, producer.codigo)}
                                       />
                                   </td>
                                )}
                                <td>{producer.codigo}</td>
                                <td>{producer.nombre_apellido}</td>
                                <td>{producer.cedula}</td>
                                <td>{producer.telefono}</td>
                                <td>{producer.direccion}</td>
                                {userRole !== 'CONSULTA' && (
                                   <td>
                                       <button className={styles.actionBtn} onClick={() => handleOpenModal(producer)}>
                                           <Edit2 size={18} />
                                       </button>
                                       {userRole === 'ADMIN' && (
                                          <button className={`${styles.actionBtn} ${styles.delete}`} onClick={() => triggerDelete(producer.codigo)}>
                                              <Trash2 size={18} />
                                          </button>
                                       )}
                                   </td>
                                )}
                            </tr>
                        ))}
                        {filteredProducers.length === 0 && (
                            <tr>
                                <td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                                    No se encontraron productores.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {isModalOpen && (
                <div className={styles.modalOverlay}>
                    <div className={styles.modal}>
                        <div className={styles.modalHeader}>
                            <h2>{isEditing ? 'Editar Productor' : 'Registrar Productor'}</h2>
                            <button className={styles.closeBtn} onClick={handleCloseModal}>
                                <X size={24} />
                            </button>
                        </div>
                        {error && (
                            <div style={{ backgroundColor: 'rgba(239,68,68,0.1)', color: 'var(--danger)', padding: '0.75rem', borderRadius: '4px', marginTop: '1rem', border: '1px solid var(--danger)', fontSize: '0.875rem', fontWeight: 500 }}>
                                {error}
                            </div>
                        )}
                        <form className={styles.form} onSubmit={handleSubmit} style={{ marginTop: '1.5rem' }}>
                            <div className={styles.formGroup}>
                                <label className={styles.label}>Código</label>
                                <input
                                    type="text"
                                    name="codigo"
                                    value={isEditing ? formData.codigo : 'Autogenerado'}
                                    onChange={handleChange}
                                    required={isEditing}
                                    disabled
                                />
                            </div>
                            <div className={styles.formGroup}>
                                <label className={styles.label}>Nombres y Apellidos *</label>
                                <input
                                    type="text"
                                    name="nombre_apellido"
                                    ref={nombreRef}
                                    value={formData.nombre_apellido}
                                    onChange={handleChange}
                                    onKeyDown={(e) => handleKeyDown(e, direccionRef)}
                                    required
                                />
                            </div>
                            <div className={styles.formGroup}>
                                <label className={styles.label}>Dirección *</label>
                                <input
                                    type="text"
                                    name="direccion"
                                    ref={direccionRef}
                                    value={formData.direccion}
                                    onChange={handleChange}
                                    onKeyDown={(e) => handleKeyDown(e, cedulaRef)}
                                    required
                                />
                            </div>
                            <div className={styles.formGroup}>
                                <label className={styles.label}>Cédula *</label>
                                <input
                                    type="text"
                                    name="cedula"
                                    ref={cedulaRef}
                                    value={formData.cedula}
                                    onChange={handleChange}
                                    onKeyDown={(e) => handleKeyDown(e, telefonoRef)}
                                    required
                                />
                            </div>
                            <div className={styles.formGroup}>
                                <label className={styles.label}>Teléfono *</label>
                                <input
                                    type="text"
                                    name="telefono"
                                    ref={telefonoRef}
                                    value={formData.telefono}
                                    onChange={handleChange}
                                    onKeyDown={(e) => handleKeyDown(e, null, true)}
                                    required
                                />
                            </div>
                            <div className={styles.formActions}>
                                <button type="button" className={styles.btnSecondary} onClick={handleCloseModal}>
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    className={styles.btnPrimary}
                                    disabled={!formData.nombre_apellido.trim() || !formData.cedula.trim() || !formData.telefono.trim() || !formData.direccion.trim()}
                                    style={{ opacity: (!formData.nombre_apellido.trim() || !formData.cedula.trim() || !formData.telefono.trim() || !formData.direccion.trim()) ? 0.5 : 1, cursor: (!formData.nombre_apellido.trim() || !formData.cedula.trim() || !formData.telefono.trim() || !formData.direccion.trim()) ? 'not-allowed' : 'pointer' }}
                                >
                                    Guardar
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {isDeleteModalOpen && (
                <div className={styles.modalOverlay}>
                    <div className={styles.modal} style={{ maxWidth: '400px' }}>
                        <div className={styles.modalHeader}>
                            <h2>Confirmar eliminación</h2>
                            <button className={styles.closeBtn} onClick={cancelDelete}>
                                <X size={24} />
                            </button>
                        </div>
                        <div style={{ marginTop: '1.5rem', marginBottom: '1.5rem' }}>
                            <p style={{ color: 'var(--text-secondary)' }}>¿Estás seguro de eliminar este productor? Esta acción no se puede deshacer.</p>
                            {deleteError && (
                                <div style={{ backgroundColor: 'rgba(239,68,68,0.1)', color: 'var(--danger)', padding: '0.75rem', borderRadius: '4px', marginTop: '1rem', border: '1px solid var(--danger)', fontSize: '0.875rem', fontWeight: 500 }}>
                                    {deleteError}
                                </div>
                            )}
                        </div>
                        <div className={styles.formActions}>
                            <button type="button" className={styles.btnSecondary} onClick={cancelDelete}>
                                Cancelar
                            </button>
                            <button
                                type="button"
                                className={styles.btnPrimary}
                                style={{ backgroundColor: 'var(--danger)', borderColor: 'var(--danger)' }}
                                onClick={confirmDelete}
                            >
                                Eliminar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {successMessage && (
                <div style={{ position: 'fixed', bottom: '20px', right: '20px', backgroundColor: '#10b981', color: 'white', padding: '1rem 1.5rem', borderRadius: '8px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)', zIndex: 1000, display: 'flex', alignItems: 'center', fontWeight: '500', transition: 'all 0.3s ease' }}>
                    {successMessage}
                </div>
            )}

            {isImportPreviewOpen && (
                <div className={styles.modalOverlay}>
                    <div className={`${styles.modal} ${styles.modalWide}`}>
                        <div className={styles.modalHeader}>
                            <h2>Previsualización de Importación</h2>
                            <button className={styles.closeBtn} onClick={() => { setIsImportPreviewOpen(false); setImportData([]); }} disabled={isImporting}>
                                <X size={24} />
                            </button>
                        </div>
                        <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>Se detectaron <strong>{importData.length}</strong> productores en el archivo Excel. Revisa los datos antes de introducirlos masivamente. El sistema respetará el código proveniente de la columna CODIGO.</p>

                        <div className={styles.modalScrollable}>
                            <table className={styles.previewTable}>
                                <thead>
                                    <tr>
                                        <th>CÓDIGO</th>
                                        <th>NOMBRE Y APELLIDO</th>
                                        <th>CÉDULA</th>
                                        <th>TELÉFONO</th>
                                        <th>DIRECCIÓN</th>
                                        <th>(DEBUG LECTURA INTERNA)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {importData.slice(0, 100).map((row, idx) => (
                                        <tr key={idx}>
                                            <td>{row.codigo || '-'}</td>
                                            <td>{row.nombre_apellido || '-'}</td>
                                            <td>{row.cedula || '-'}</td>
                                            <td>{row.telefono || '-'}</td>
                                            <td>{row.direccion || '-'}</td>
                                            <td style={{ fontSize: '0.7rem', color: '#666', maxWidth: '250px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row._raw_leido}>
                                                {row._raw_leido}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            {importData.length > 100 && (
                                <p style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-secondary)' }}>...y {importData.length - 100} registros más.</p>
                            )}
                        </div>

                        <div className={styles.formActions}>
                            <button type="button" className={styles.btnSecondary} onClick={() => { setIsImportPreviewOpen(false); setImportData([]); }} disabled={isImporting}>
                                Cancelar
                            </button>
                            <button
                                type="button"
                                className={styles.btnPrimary}
                                onClick={confirmImport}
                                disabled={isImporting}
                            >
                                {isImporting ? 'Procesando...' : `Importar ${importData.length} Productores`}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {isReportOpen && importReport && (
                <div className={styles.modalOverlay}>
                    <div className={styles.modal}>
                        <div className={styles.modalHeader}>
                            <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}><CheckCircle2 color="var(--success)" /> Reporte de Importación</h2>
                            <button className={styles.closeBtn} onClick={() => setIsReportOpen(false)}>
                                <X size={24} />
                            </button>
                        </div>

                        <div className={styles.reportSummary}>
                            <div className={styles.statBox} style={{ borderColor: 'var(--success)' }}>
                                <span className={styles.statLabel}>Importados</span>
                                <span className={styles.statValue} style={{ color: 'var(--success)' }}>{importReport.imported}</span>
                            </div>
                            <div className={styles.statBox} style={{ borderColor: 'var(--warning)' }}>
                                <span className={styles.statLabel}>Omitidos Duplicados</span>
                                <span className={styles.statValue} style={{ color: 'var(--warning)' }}>{importReport.skipped}</span>
                            </div>
                            <div className={styles.statBox} style={{ borderColor: 'var(--danger)' }}>
                                <span className={styles.statLabel}>Errores</span>
                                <span className={styles.statValue} style={{ color: 'var(--danger)' }}>{importReport.errorCount}</span>
                            </div>
                        </div>

                        {importReport.errorsDetails && importReport.errorsDetails.length > 0 && (
                            <div className={styles.reportDetails}>
                                <h3>Detalle de Omisiones y Errores:</h3>
                                <ul className={styles.errorList}>
                                    {importReport.errorsDetails.map((err, i) => (
                                        <li key={i}>{err}</li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        <div className={styles.formActions} style={{ marginTop: '1.5rem' }}>
                            <button className={styles.btnPrimary} onClick={() => setIsReportOpen(false)}>
                                Cerrar Reporte
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {isBulkDeleteModalOpen && (
                <div className={styles.modalOverlay}>
                    <div className={styles.modal} style={{ maxWidth: '450px' }}>
                        <div className={styles.modalHeader}>
                            <h2>Confirmar eliminación masiva</h2>
                            <button className={styles.closeBtn} disabled={isBulkDeleting} onClick={() => setIsBulkDeleteModalOpen(false)}>
                                <X size={24} />
                            </button>
                        </div>
                        <div style={{ padding: '1rem 0' }}>
                            <p>¿Está seguro de eliminar los <strong>{selectedProducers.length}</strong> productores seleccionados?</p>
                            <p style={{ fontSize: '0.875rem', color: 'var(--danger)', marginTop: '0.5rem' }}>Esta acción no se puede deshacer.</p>
                        </div>
                        <div className={styles.formActions} style={{ marginTop: '1.5rem' }}>
                            <button type="button" className={styles.btnSecondary} onClick={() => setIsBulkDeleteModalOpen(false)} disabled={isBulkDeleting}>
                                Cancelar
                            </button>
                            <button type="button" className={`${styles.btnPrimary} ${styles.btnDanger}`} onClick={confirmBulkDelete} disabled={isBulkDeleting}>
                                {isBulkDeleting ? 'Eliminando...' : 'Eliminar seleccionados'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {isBulkDeleteReportOpen && bulkDeleteReport && (
                <div className={styles.modalOverlay}>
                    <div className={styles.modal}>
                        <div className={styles.modalHeader}>
                            <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}><CheckCircle2 color="var(--success)" /> Resumen de Eliminación Masiva</h2>
                            <button className={styles.closeBtn} onClick={() => setIsBulkDeleteReportOpen(false)}>
                                <X size={24} />
                            </button>
                        </div>

                        <div className={styles.reportSummary} style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                            <div className={styles.statBox} style={{ borderColor: 'var(--danger)' }}>
                                <span className={styles.statLabel}>Eliminados Correctamente</span>
                                <span className={styles.statValue} style={{ color: 'var(--danger)' }}>{bulkDeleteReport.deleted}</span>
                            </div>
                            <div className={styles.statBox} style={{ borderColor: 'var(--warning)' }}>
                                <span className={styles.statLabel}>Omitidos (Con Operaciones)</span>
                                <span className={styles.statValue} style={{ color: 'var(--warning)' }}>{bulkDeleteReport.skipped}</span>
                            </div>
                        </div>

                        {(bulkDeleteReport.notFound > 0 || (bulkDeleteReport.errorsDetails && bulkDeleteReport.errorsDetails.length > 0)) && (
                            <div className={styles.reportDetails}>
                                <h3>Detalles de la Operación:</h3>
                                {bulkDeleteReport.notFound > 0 && <p style={{ color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>No encontrados: {bulkDeleteReport.notFound}</p>}
                                <ul className={styles.errorList}>
                                    {bulkDeleteReport.errorsDetails.map((err, i) => (
                                        <li key={i}>{err}</li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        <div className={styles.formActions} style={{ marginTop: '1.5rem' }}>
                            <button className={styles.btnPrimary} onClick={() => setIsBulkDeleteReportOpen(false)}>
                                Cerrar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
