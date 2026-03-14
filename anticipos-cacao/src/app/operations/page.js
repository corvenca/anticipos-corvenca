'use client';
import { useState, useEffect, useRef, Suspense } from 'react';
import { Plus, X, Edit, Trash2, FileText, Download, Eraser, Upload, CheckCircle2 } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import * as XLSX from 'xlsx';
import styles from './page.module.css';

function OperationsContent() {
    const searchParams = useSearchParams();
    const initialProducerCode = searchParams.get('producer') || '';
    const [operations, setOperations] = useState([]);
    const [producers, setProducers] = useState([]);
    const [search, setSearch] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isEditMode, setIsEditMode] = useState(false);
    const [showAutocomplete, setShowAutocomplete] = useState(false);
    const [producerSearchTerm, setProducerSearchTerm] = useState('');
    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [operationToDelete, setOperationToDelete] = useState(null);
    const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
    const [selectedOperations, setSelectedOperations] = useState([]);
    const [fechaDesde, setFechaDesde] = useState('');
    const [fechaHasta, setFechaHasta] = useState('');
    const [showMainAutocomplete, setShowMainAutocomplete] = useState(false);
    const [selectedProducerCode, setSelectedProducerCode] = useState(initialProducerCode);
    const [filtroProducto, setFiltroProducto] = useState('');
    const [filtroOperacion, setFiltroOperacion] = useState('');

    // Pagination & Totals State
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(50);
    const [totalPages, setTotalPages] = useState(1);
    const [totals, setTotals] = useState({
        kgCredito: 0, kgAbono: 0, latasCredito: 0, latasAbono: 0,
        monto: 0, saldoKg: 0, saldoLatas: 0, registros: 0
    });

    // Debounce Search State
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [userRole, setUserRole] = useState(null);

    // Inline Producer Flow
    const [isProducerModalOpen, setIsProducerModalOpen] = useState(false);
    const initialProducerForm = { nombre_apellido: '', direccion: '', cedula: '', telefono: '' };
    const [producerFormData, setProducerFormData] = useState(initialProducerForm);

    // Import Flow
    const fileInputRef = useRef(null);
    const [isImportPreviewOpen, setIsImportPreviewOpen] = useState(false);
    const [importData, setImportData] = useState([]);
    const [isImporting, setIsImporting] = useState(false);
    const [importReport, setImportReport] = useState(null);
    const [isReportOpen, setIsReportOpen] = useState(false);

    // Form State
    const initialForm = {
        nro_registro: '', fecha: new Date().toISOString().split('T')[0], codigo_productor: '',
        nombre: '', descripcion: '', nro_factura_nc: '', forma_adelanto: '',
        operacion: '', producto: '', precio: '', monto: '',
        kg_credito: '', kg_abono: '', latas_credito: '', latas_abono: ''
    };
    const [formData, setFormData] = useState(initialForm);

    const fetchData = async () => {
        try {
            const params = new URLSearchParams();
            params.append('page', page);
            params.append('limit', limit);
            if (debouncedSearch) params.append('search', debouncedSearch);
            if (selectedProducerCode) params.append('producer', selectedProducerCode);
            if (fechaDesde) params.append('fechaDesde', fechaDesde);
            if (fechaHasta) params.append('fechaHasta', fechaHasta);
            if (filtroProducto) params.append('producto', filtroProducto);
            if (filtroOperacion) params.append('operacion', filtroOperacion);

            const opsRes = await fetch(`/api/operations?${params.toString()}`);
            const opsData = await opsRes.json();

            if (!opsData.error) {
                setOperations(opsData.data || []);
                if (opsData.summary) {
                    setTotals(opsData.summary);
                    setTotalPages(opsData.summary.totalPages || 1);
                }
            }
        } catch (error) {
            console.error('Error fetching operations data:', error);
        }
    };

    const fetchProducers = async () => {
        try {
            const res = await fetch('/api/producers');
            const data = await res.json();
            if (!data.error) {
                setProducers(data);
                // Si venimos referidos por URL, auto-llenamos el buscador
                if (initialProducerCode && data.length > 0 && !producerSearchTerm) {
                    const matchedProducer = data.find(p => p.codigo === initialProducerCode);
                    if (matchedProducer) {
                        setProducerSearchTerm(`${matchedProducer.nombre_apellido} - ${matchedProducer.codigo}`);
                    }
                }
            }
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

    // Debounce effect for general search
    useEffect(() => {
        const handler = setTimeout(() => {
            setDebouncedSearch(search);
            setPage(1); // Reset page on new search
        }, 500);
        return () => clearTimeout(handler);
    }, [search]);

    // Data-fetching master effect
    useEffect(() => {
        fetchData();
        fetchProducers();
        fetchSession();
    }, [page, limit, debouncedSearch, selectedProducerCode, fechaDesde, fechaHasta, filtroProducto, filtroOperacion]);

    // Reset pagination when primary filters change externally
    useEffect(() => {
        setSelectedOperations([]);
        setPage(1);
    }, [fechaDesde, fechaHasta, selectedProducerCode, filtroProducto, filtroOperacion, debouncedSearch]);

    // Compute Outstanding Totals (Now entirely drawn passively from backend state 'totals')
    const totalKgPendientes = totals.saldoKg || 0;
    const totalLatasPendientes = totals.saldoLatas || 0;

    const producerRef = useRef(null);

    const handleOpenModal = async () => {
        setIsEditMode(false);
        // Preservar productor si ya habia uno. Si no, queda vacio natural.
        setFormData(prev => ({
            ...initialForm,
            nro_registro: 'Cargando...',
            codigo_productor: prev.codigo_productor || '',
            nombre: prev.nombre || ''
        }));
        setProducerSearchTerm(prev => prev || '');

        setIsModalOpen(true);
        setTimeout(() => producerRef.current?.focus(), 100);

        try {
            const res = await fetch('/api/operations/next-nro');
            const data = await res.json();
            if (data.nextCode) {
                setFormData(prev => ({ ...prev, nro_registro: data.nextCode }));
            }
        } catch (error) {
            console.error('Error fetching next operation number:', error);
            setFormData(prev => ({ ...prev, nro_registro: '' }));
        }
    };

    const handleEditClick = (operation) => {
        setIsEditMode(true);
        setProducerSearchTerm(`${operation.nombre} - ${operation.codigo_productor}`);
        setFormData({ ...operation });
        setIsModalOpen(true);
    };

    const handleDeleteClick = (operation) => {
        setOperationToDelete(operation);
        setDeleteModalOpen(true);
    };

    const confirmDelete = async () => {
        if (!operationToDelete) return;
        try {
            const res = await fetch(`/api/operations/${operationToDelete.nro_registro}`, { method: 'DELETE' });
            const data = await res.json();
            if (data.error) {
                alert(data.error);
                return;
            }
            alert(data.message || 'Operación eliminada correctamente.');
            setDeleteModalOpen(false);
            setOperationToDelete(null);
            fetchData();
        } catch (error) {
            console.error('Error deleting operation:', error);
            alert('Error: no se pudo eliminar la operación.');
        }
    };

    const handleSelectAll = (e, currentFilteredOps) => {
        if (e.target.checked) {
            setSelectedOperations(currentFilteredOps.map(op => op.nro_registro));
        } else {
            setSelectedOperations([]);
        }
    };

    const handleSelectRow = (nro_registro) => {
        setSelectedOperations(prev =>
            prev.includes(nro_registro)
                ? prev.filter(id => id !== nro_registro)
                : [...prev, nro_registro]
        );
    };

    const confirmBulkDelete = async () => {
        if (selectedOperations.length === 0) return;
        try {
            const res = await fetch('/api/operations/bulk-delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ids: selectedOperations })
            });
            const data = await res.json();
            if (data.error) {
                alert(data.error);
                return;
            }
            alert(data.message || 'Operaciones eliminadas correctamente.');
            setIsBulkDeleteModalOpen(false);
            setSelectedOperations([]);
            fetchData();
        } catch (error) {
            console.error('Error bulk deleting operations:', error);
            alert('Error: no se pudo ejecutar la eliminación masiva.');
        }
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setIsEditMode(false);
        setShowAutocomplete(false);
        // NO borramos searchTerm ni formData aqui, para que persistan hasta el prox 'handleOpenModal'
        // donde recuperamos el productor anterior.
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') {
            e.preventDefault();
            const form = e.target.form;
            if (!form) return;

            const focusableElements = Array.from(form.querySelectorAll('input:not([readOnly]), select, button[type="submit"]'));
            const index = focusableElements.indexOf(e.target);

            if (index > -1 && index < focusableElements.length - 1) {
                const nextEl = focusableElements[index + 1];
                if (nextEl.type === 'submit') {
                    nextEl.click();
                } else {
                    nextEl.focus();
                }
            }
        }
    };

    const handleChange = (e) => {
        const { name, value } = e.target;

        if (name === 'producerSearchTerm') {
            setProducerSearchTerm(value.toUpperCase().replace(/\s+/g, ' '));
            setShowAutocomplete(true);
            setFormData(prev => ({ ...prev, codigo_productor: '', nombre: '' })); // invalidates selection until click
            return;
        }

        let newFormData = { ...formData };

        const numericFields = ['precio', 'monto', 'kg_credito', 'kg_abono', 'latas_credito', 'latas_abono'];

        if (numericFields.includes(name)) {
            // Permite solo números y punto.
            let safeValue = value.replace(/[^0-9.]/g, '');
            // Previene multiples puntos decimales
            const parts = safeValue.split('.');
            if (parts.length > 2) {
                safeValue = parts[0] + '.' + parts.slice(1).join('');
            }
            newFormData[name] = safeValue;
        } else if (typeof value === 'string' && name !== 'fecha' && name !== 'operacion' && name !== 'producto' && name !== 'forma_adelanto') {
            // Text fields: uppercase and single spaces
            newFormData[name] = value.toUpperCase().replace(/\s+/g, ' ').trimStart();
        } else {
            newFormData[name] = value;
        }

        // Dynamic calculations for Quantity based on monto / precio (Only for CREDITO)
        if ((name === 'monto' || name === 'precio' || name === 'operacion' || name === 'producto') && (newFormData.monto && newFormData.precio)) {
            const monto = parseFloat(newFormData.monto) || 0;
            const precio = parseFloat(newFormData.precio) || 0;

            if (precio > 0 && newFormData.operacion === 'CREDITO') {
                const calculatedQty = (monto / precio).toFixed(2);

                if (newFormData.producto === 'CACAO_SECO') {
                    newFormData.kg_credito = calculatedQty;
                    newFormData.kg_abono = '';
                    newFormData.latas_credito = '';
                } else if (newFormData.producto === 'CACAO_BABA') {
                    newFormData.latas_credito = calculatedQty;
                    newFormData.latas_abono = '';
                    newFormData.kg_credito = '';
                }
            } else if (precio <= 0) {
                // Prevent garbage math values if they somehow spoof a 0 price
                newFormData.kg_credito = '';
                newFormData.latas_credito = '';
            }
        }

        // Dependent Field Clearing based on Selected Operation Type
        if (name === 'operacion') {
            if (value === 'CREDITO') {
                newFormData.nro_factura_nc = '';
                newFormData.kg_abono = '';
                newFormData.latas_abono = '';
            } else if (value === 'ABONO') {
                newFormData.forma_adelanto = '';
                newFormData.kg_credito = '';
                newFormData.latas_credito = '';
                newFormData.monto = '';
                newFormData.precio = '';
            } else {
                newFormData.forma_adelanto = '';
                newFormData.nro_factura_nc = '';
                newFormData.kg_credito = '';
                newFormData.latas_credito = '';
                newFormData.kg_abono = '';
                newFormData.latas_abono = '';
                newFormData.monto = '';
                newFormData.precio = '';
            }
        }

        // Dependent Field Clearing based on Selected Product Type
        if (name === 'producto') {
            if (value === 'CACAO_SECO') {
                newFormData.latas_credito = '';
                newFormData.latas_abono = '';
            } else if (value === 'CACAO_BABA') {
                newFormData.kg_credito = '';
                newFormData.kg_abono = '';
            } else {
                newFormData.kg_credito = '';
                newFormData.latas_credito = '';
                newFormData.kg_abono = '';
                newFormData.latas_abono = '';
            }
        }

        setFormData(newFormData);
    };

    const handleProducerChange = (e) => {
        const { name, value } = e.target;
        setProducerFormData({ ...producerFormData, [name]: value.toUpperCase() });
    };

    const handleProducerSubmit = async (e) => {
        e.preventDefault();
        try {
            const res = await fetch('/api/producers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(producerFormData)
            });
            const data = await res.json();

            console.log('--- DEPURACION: Respuesta POST /api/producers ---', data);

            if (!res.ok) {
                const errorMessage = data?.message || data?.error || 'No se pudo crear el productor';
                alert(`Error: ${errorMessage}`);
                return;
            }
            if (data.error) {
                alert(`Error: ${data.message || data.error}`);
                return;
            }

            // Reload producers list silently
            const prodRes = await fetch('/api/producers');
            const prodData = await prodRes.json();

            console.log('--- DEPURACION: Lista de productores actualizada ---', prodData ? `Total: ${prodData.length}` : 'falla');

            if (!prodData.error) setProducers(prodData);

            let producerToSelect = data?.producer;

            // Fallback: If backend didn't return the full object but insertion succeeded, find it in the new list manually
            if (!producerToSelect || !producerToSelect.codigo) {
                console.log('--- DEPURACION: Autoselección por fallback --- Buscando en lista actualizada...');
                if (Array.isArray(prodData)) {
                    producerToSelect = prodData.find(p => p.cedula === producerFormData.cedula) ||
                        prodData.find(p => p.nombre_apellido === producerFormData.nombre_apellido);
                }
            }

            if (!producerToSelect) {
                console.error('La respuesta guardando productor no contenía el objeto producer retornable ni un fallback en BD:', data);
                alert('Atención: El productor se guardó, pero no se pudo seleccionar automáticamente. Búscalo en la lista manualmente.');
                setIsProducerModalOpen(false);
                setProducerFormData(initialProducerForm);
                return;
            }

            console.log('--- DEPURACION: Producer detectado para seleccionar ---', producerToSelect);

            // Auto select new producer
            selectProducer(producerToSelect);
            setIsProducerModalOpen(false);
            setProducerFormData(initialProducerForm);
        } catch (error) {
            console.error('--- DEPURACION: CATCH handleProducerSubmit ---', error);
            alert(`Error: ${error.message || 'No se pudo crear o seleccionar el nuevo productor.'}`);
        }
    };

    const selectProducer = (producer) => {
        if (!producer || !producer.codigo || !producer.nombre_apellido) {
            console.error('Productor inválido en selectProducer:', producer);
            alert('Error: no se pudo seleccionar el productor creado o es inválido.');
            return;
        }

        setFormData(prev => ({ ...prev, codigo_productor: producer.codigo, nombre: producer.nombre_apellido }));
        setProducerSearchTerm(`${producer.nombre_apellido} - ${producer.codigo}`);
        setShowAutocomplete(false);
    };

    const getProducerGlobalBalance = () => {
        if (!formData.codigo_productor) return { kg: 0, latas: 0 };

        // Filtramos operaciones validas para el productor y sin la operacion actual (si esta editando)
        const ops = operations.filter(op => op.codigo_productor === formData.codigo_productor && op.nro_registro !== formData.nro_registro);

        // Extraemos sumatorias
        const kgCred = ops.reduce((acc, row) => acc + (parseFloat(row.kg_credito) || 0), 0);
        const kgAbo = ops.reduce((acc, row) => acc + (parseFloat(row.kg_abono) || 0), 0);

        const latasCred = ops.reduce((acc, row) => acc + (parseFloat(row.latas_credito) || 0), 0);
        const latasAbo = ops.reduce((acc, row) => acc + (parseFloat(row.latas_abono) || 0), 0);

        return {
            kg: kgCred - kgAbo,
            latas: latasCred - latasAbo
        };
    };

    const calculateBalanceForForm = () => {
        if (!formData.codigo_productor || !formData.producto) return 0;
        const globalBal = getProducerGlobalBalance();

        if (formData.producto === 'CACAO_SECO') return globalBal.kg;
        if (formData.producto === 'CACAO_BABA') return globalBal.latas;
        return 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!formData.codigo_productor) {
            alert('Debe seleccionar un productor.');
            return;
        }

        if (!formData.operacion || !formData.producto) {
            alert('Debe completar los campos de Operación y Producto antes de guardar.');
            return;
        }

        if (formData.operacion === 'CREDITO' && !formData.forma_adelanto) {
            alert('Debe seleccionar la Forma de Adelanto para las operaciones de Crédito.');
            return;
        }

        if (formData.operacion === 'ABONO' && formData.forma_adelanto !== '') {
            alert('La Forma de Adelanto debe estar vacía para las operaciones de Abono.');
            return;
        }

        if (formData.producto === 'CACAO_SECO' && (formData.latas_credito !== '' || formData.latas_abono !== '')) {
            alert('CACAO SECO no permite valores en Latas.');
            return;
        }

        if (formData.producto === 'CACAO_BABA' && (formData.kg_credito !== '' || formData.kg_abono !== '')) {
            alert('CACAO BABA no permite valores en KG.');
            return;
        }

        if (formData.operacion === 'CREDITO') {
            if (!formData.monto && !formData.kg_credito && !formData.latas_credito && formData.monto !== 0 && formData.kg_credito !== 0 && formData.latas_credito !== 0) {
                alert('Para CREDITO, debe ingresar al menos Monto, KG Crédito o Latas Crédito.');
                return;
            }
        }

        if (formData.operacion === 'ABONO') {
            if (!formData.kg_abono && !formData.latas_abono && formData.kg_abono !== 0 && formData.latas_abono !== 0) {
                alert('Para ABONO, debe ingresar al menos KG Abono o Latas Abono.');
                return;
            }

            // Abono validation against Balance
            const saldo = calculateBalanceForForm();
            if (saldo <= 0) {
                alert('Este productor no posee deuda pendiente para este producto.');
                return;
            }

            if (formData.producto === 'CACAO_SECO' && formData.kg_abono) {
                if (parseFloat(formData.kg_abono) > saldo) {
                    alert('El abono excede el saldo pendiente del productor.');
                    return;
                }
            } else if (formData.producto === 'CACAO_BABA' && formData.latas_abono) {
                if (parseFloat(formData.latas_abono) > saldo) {
                    alert('El abono excede el saldo pendiente del productor.');
                    return;
                }
            }
        }

        try {
            const url = isEditMode ? `/api/operations/${formData.nro_registro}` : '/api/operations';
            const method = isEditMode ? 'PUT' : 'POST';

            const res = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
            });
            const data = await res.json();

            if (data.error) {
                alert(data.error);
                return;
            }

            alert(isEditMode ? 'Operación actualizada correctamente.' : 'Operación registrada correctamente.');

            fetchData(); // Pre-fetch immediately 

            if (isEditMode) {
                // Return to main layout if we were only editing an existing item
                handleCloseModal();
            } else {
                // LOOP FORM: We are in "Registration Mode" -> Keep the modal Open! 
                // Wipe variables but Retain Producer Metadata naturally.
                setFormData(prev => ({
                    ...initialForm,
                    nro_registro: 'Cargando...', // refetch below
                    codigo_productor: prev.codigo_productor,
                    nombre: prev.nombre
                }));
                // Bring cursor back to Producer field for extremely fast multi-insertions
                setTimeout(() => producerRef.current?.focus(), 100);

                // Get next OP sequence number instantly for the looped UI
                try {
                    const seqRes = await fetch('/api/operations/next-nro');
                    const seqData = await seqRes.json();
                    if (seqData.nextCode) {
                        setFormData(prev => ({ ...prev, nro_registro: seqData.nextCode }));
                    }
                } catch (e) {
                    console.error('Error auto-fetching sequence in loop:', e);
                }
            }
        } catch (error) {
            console.error('Error saving operation:', error);
            alert(isEditMode ? 'Error: no se pudo actualizar la operación.' : 'Error: verifique la consola.');
        }
    };

    const clearFilters = () => {
        setSearch('');
        setDebouncedSearch('');
        setFechaDesde('');
        setFechaHasta('');
        setShowMainAutocomplete(false);
        setSelectedProducerCode('');
        setFiltroProducto('');
        setFiltroOperacion('');
        setPage(1);
    };

    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const bstr = evt.target.result;
                const wb = XLSX.read(bstr, { type: 'binary', cellDates: true });
                const wsname = wb.SheetNames[0];
                const ws = wb.Sheets[wsname];

                const rawData = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
                if (rawData.length < 2) {
                    alert('El archivo parece no tener suficientes datos.');
                    return;
                }

                // 1) & 2) NORMALIZACION DE ENCABEZADOS Y BUSQUEDA FLEXIBLE
                let headerRowIndex = 0;
                let foundHeaders = false;

                const normalizeHeader = (header) => {
                    if (!header) return '';
                    return String(header)
                        .toUpperCase()
                        .normalize("NFD")
                        .replace(/[\u0300-\u036f]/g, "") // Sin tildes
                        .replace(/\./g, '')             // Puntos por nada (FORM.ADLTO -> FORMADLTO)
                        .trim()
                        .replace(/\s+/g, ' ');          // Espacios dobles a simples
                };

                // Array base de detectables requeridos por el excel
                const expectedColumns = [
                    'FECHA', 'COD PRC', 'CODIGO', 'NOMBRE', 'DESCRIPCION',
                    'NC', 'FORM ADLTO', 'FORMA ADELANTO', 'PRODUCTO', 'PRECIO', 'MONTO', 'KG CREDITO', 'KG ABONO', 'LATAS CREDITO', 'LATAS ABONO'
                ];

                while (headerRowIndex < Math.min(30, rawData.length)) {
                    const row = rawData[headerRowIndex];
                    if (row) {
                        const rowNorm = row.map(normalizeHeader);

                        // 3) DETECTAR COMO FILA DE ENCABEZADOS
                        let hitCount = 0;
                        rowNorm.forEach(cell => {
                            if (cell && (expectedColumns.includes(cell) || expectedColumns.some(exp => cell.includes(exp)))) {
                                hitCount++;
                            }
                        });

                        // Basta con detectar al menos 5 o 6 de ellas para considerar válida la fila
                        if (hitCount >= 5) {
                            foundHeaders = true;
                            // 5) MOSTRAR DEPURACION TEMPORAL DIRECTAMENTE
                            console.log(`Fila de encabezado detectada: ${headerRowIndex + 1}`);
                            console.log(`Encabezados detectados originales:`, row.filter(Boolean).join(', '));
                            console.log(`Encabezados normalizados:`, rowNorm.filter(Boolean).join(', '));
                            break;
                        }
                    }
                    headerRowIndex++;
                }

                if (!foundHeaders || headerRowIndex >= rawData.length) {
                    alert('No se encontraron encabezados válidos en las primeras 30 filas del archivo.');
                    return;
                }

                // 4) USAR ESA FILA COMO HEADER
                const rawHeaders = rawData[headerRowIndex];

                // *************************************************************
                // DUMP EXACTO DE ENCABEZADOS PEDIDO POR EL USUARIO PARA DEPURAR
                // *************************************************************
                console.log("=== ENCABEZADOS REALES DETECTADOS POR SHEETJS ===");
                rawHeaders.forEach((hdr, idx) => {
                    if (hdr !== undefined && hdr !== null && String(hdr).trim() !== '') {
                        console.log(`- Columna ${idx}: "${hdr}"`);
                    }
                });
                console.log("=================================================");

                const normalizedHeaders = rawHeaders.map(normalizeHeader);

                // 6) MAPEO ESTRICTO POR ENCABEZADO
                const headerMap = {};
                normalizedHeaders.forEach((normHdr, colIndex) => {
                    if (!normHdr) return;
                    if (['FECHA', 'DATE'].includes(normHdr) || normHdr.includes('FECHA')) headerMap['fecha_excel'] = colIndex;
                    else if (['COD PRC', 'CODIGO PRODUCTOR', 'CODIGO'].includes(normHdr) || normHdr.includes('COD')) headerMap['_cod_prc'] = colIndex;
                    else if (['NOMBRE', 'PRODUCTOR', 'NOMBRE PRODUCTOR'].includes(normHdr) || normHdr.includes('NOMBRE')) headerMap['_nombre'] = colIndex;
                    else if (['DESCRIPCION', 'DETALLE', 'CONCEPTO'].includes(normHdr) || normHdr.includes('DESCRIPCION')) headerMap['descripcion'] = colIndex;
                    else if (['NC', 'FACTURA', 'NRO FACTURA', 'NRO NC'].includes(normHdr) || normHdr.includes('NC')) headerMap['nro_factura_nc'] = colIndex;
                    else if (['FORM ADLTO', 'FORMA ADELANTO', 'FORMA DE PAGO', 'FORMADLTO'].includes(normHdr) || normHdr.includes('FORM')) headerMap['_forma_adelanto'] = colIndex;
                    else if (['PRODUCTO', 'TIPO PRODUCTO'].includes(normHdr) || normHdr.includes('PRODUCTO')) headerMap['_producto'] = colIndex;
                    else if (['PRECIO', 'PRECIO UNITARIO'].includes(normHdr) || normHdr.includes('PRECIO')) headerMap['precio'] = colIndex;
                    else if (['MONTO'].includes(normHdr) || normHdr.includes('MONTO')) headerMap['_monto'] = colIndex;
                    else if (normHdr.includes('KG CREDITO') || normHdr.includes('KG_CREDITO')) headerMap['_kg_credito'] = colIndex;
                    else if (normHdr.includes('KG ABONO') || normHdr.includes('KG_ABONO')) headerMap['_kg_abono'] = colIndex;
                    else if (normHdr.includes('LATAS CREDITO') || normHdr.includes('LATAS_CREDITO') || normHdr.includes('LATA CREDITO')) headerMap['_latas_credito'] = colIndex;
                    else if (normHdr.includes('LATAS ABONO') || normHdr.includes('LATAS_ABONO') || normHdr.includes('LATA ABONO')) headerMap['_latas_abono'] = colIndex;
                });

                console.log("=== HEADER MAP FINAL ===", headerMap);

                const mappedData = [];

                for (let i = headerRowIndex + 1; i < rawData.length; i++) {
                    const row = rawData[i];
                    if (!row || !row.some(cell => String(cell).trim() !== '')) continue;

                    const rowObj = {};
                    Object.keys(headerMap).forEach(key => {
                        const colIdx = headerMap[key];
                        rowObj[key] = row[colIdx] !== undefined && row[colIdx] !== null ? row[colIdx] : '';
                    });

                    // Parse Date correctly handles String, Number and Date formats
                    let finalDate = '';
                    if (rowObj.fecha_excel instanceof Date) {
                        finalDate = rowObj.fecha_excel.toISOString().split('T')[0];
                    } else if (typeof rowObj.fecha_excel === 'string' && rowObj.fecha_excel) {
                        const parts = rowObj.fecha_excel.split(/[:/\- ]/);
                        if (parts.length >= 3) {
                            if (parts[2].length === 4) finalDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
                            else finalDate = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
                        } else {
                            finalDate = rowObj.fecha_excel;
                        }
                    } else if (typeof rowObj.fecha_excel === 'number') {
                        const excelEpoch = new Date(1899, 11, 30);
                        const d = new Date(excelEpoch.getTime() + rowObj.fecha_excel * 86400000);
                        finalDate = d.toISOString().split('T')[0];
                    }

                    // Parse Product
                    let finalProduct = '';
                    const rawProd = String(rowObj._producto || '').toUpperCase();
                    if (rawProd.includes('SECO') || rawProd === 'CACAO SECO') finalProduct = 'CACAO_SECO';
                    else if (rawProd.includes('BABA') || rawProd === 'CACAO BABA') finalProduct = 'CACAO_BABA';
                    else finalProduct = rawProd; // Fallback to raw if not exact matching

                    // Parse Forma Adelanto
                    let finalAdelanto = '';
                    const rawAdelanto = String(rowObj._forma_adelanto || '').toUpperCase();
                    if (rawAdelanto.includes('DOLARES EFECTIVO') || rawAdelanto === 'DOLARES' || rawAdelanto === 'USD') finalAdelanto = 'USD_EFECTIVO';
                    else if (rawAdelanto.includes('DOLARES CUENTA') || rawAdelanto.includes('ZELLE')) finalAdelanto = 'USD_CUENTA';
                    else if (rawAdelanto.includes('BS') || rawAdelanto.includes('BOLIVARES') || rawAdelanto.includes('PAGO MOVIL')) finalAdelanto = 'BS';
                    else if (!rawAdelanto.includes('ABONO A DEUDA')) finalAdelanto = rawAdelanto; // Keep other forms except exact ABONO text

                    const cleanNumNull = (val) => {
                        if (val === undefined || val === null || String(val).trim() === '') return '';
                        const strVal = String(val).replace(/,/g, '');
                        const num = parseFloat(strVal);
                        return isNaN(num) ? '' : num;
                    };

                    const cleanNum = (val) => {
                        if (val === undefined || val === null || val === '') return 0;
                        const strVal = String(val).replace(/,/g, '');
                        const num = parseFloat(strVal);
                        return isNaN(num) ? 0 : num;
                    };

                    const montoExcel = cleanNum(rowObj._monto);
                    let finalKgCredito = cleanNumNull(rowObj._kg_credito);
                    let finalKgAbono = cleanNumNull(rowObj._kg_abono);
                    let finalLatasCredito = cleanNumNull(rowObj._latas_credito);
                    let finalLatasAbono = cleanNumNull(rowObj._latas_abono);

                    let finalOperacion = '';

                    // 1: Deduce Operation
                    if (finalKgAbono !== '' || finalLatasAbono !== '' || rawAdelanto.includes('ABONO A DEUDA') || rawAdelanto.includes('ABONOS')) {
                        finalOperacion = 'ABONO';
                    } else if (finalKgCredito !== '' || finalLatasCredito !== '' || montoExcel > 0) {
                        finalOperacion = 'CREDITO';
                    }

                    // 2: Validate consistency by product, clearing mismatched values but keeping correct ones
                    if (finalProduct === 'CACAO_SECO') {
                        finalLatasCredito = '';
                        finalLatasAbono = '';
                    } else if (finalProduct === 'CACAO_BABA') {
                        finalKgCredito = '';
                        finalKgAbono = '';
                    }

                    if (finalOperacion === 'ABONO') {
                        finalAdelanto = ''; // Limpiar forma para abonos
                    }

                    const record = {
                        fila_excel: i + 1,
                        fecha: finalDate,
                        codigo_productor: String(rowObj._cod_prc || '').trim(),
                        nombre: String(rowObj._nombre || '').trim().toUpperCase(),
                        descripcion: String(rowObj.descripcion || '').trim().toUpperCase(),
                        nro_factura_nc: String(rowObj.nro_factura_nc || '').trim().toUpperCase(),
                        forma_adelanto: finalAdelanto,
                        producto: finalProduct,
                        precio: cleanNum(rowObj.precio) > 0 ? cleanNum(rowObj.precio) : '',
                        monto: montoExcel > 0 ? montoExcel : '',
                        operacion: finalOperacion,
                        kg_credito: finalKgCredito,
                        kg_abono: finalKgAbono,
                        latas_credito: finalLatasCredito,
                        latas_abono: finalLatasAbono
                    };

                    // Only push if there's sufficient data to even attempt (need a producer identifier)
                    if (record.codigo_productor || record.nombre) {
                        mappedData.push(record);
                    }
                }

                if (mappedData.length > 0) {
                    setImportData(mappedData);
                    setIsImportPreviewOpen(true);
                } else {
                    alert("No se encontraron filas válidas para importar basándonos en los encabezados provistos.");
                }

            } catch (err) {
                console.error("Error reading excel mapping:", err);
                alert("Ocurrió un error al procesar el Excel. Verifica el formato de las columnas.");
            }
        };
        reader.readAsBinaryString(file);
        e.target.value = '';
    };

    const confirmImport = async () => {
        setIsImporting(true);
        try {
            const res = await fetch('/api/operations/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ operations: importData })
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

            fetchData();

        } catch (error) {
            console.error('Error importing operations:', error);
            alert('Error de comunicación con el servidor al importar.');
        } finally {
            setIsImporting(false);
        }
    };

    const exportToExcel = async () => {
        if (totals.registros === 0) {
            alert("No hay datos para exportar.");
            return;
        }

        // Fetch ALL rows matching current filters bypassing pagination limits for export
        const params = new URLSearchParams();
        params.append('limit', '1000000');
        if (debouncedSearch) params.append('search', debouncedSearch);
        if (selectedProducerCode) params.append('producer', selectedProducerCode);
        if (fechaDesde) params.append('fechaDesde', fechaDesde);
        if (fechaHasta) params.append('fechaHasta', fechaHasta);
        if (filtroProducto) params.append('producto', filtroProducto);
        if (filtroOperacion) params.append('operacion', filtroOperacion);

        let dataToExportRaw = [];
        try {
            const expRes = await fetch(`/api/operations?${params.toString()}`);
            const expData = await expRes.json();
            if (expData.error) throw new Error(expData.error);
            dataToExportRaw = expData.data;
        } catch (e) {
            alert('Error al descargar registros globales para Excel.');
            return;
        }

        const dataToExport = dataToExportRaw.map(op => {
            const parseNumber = (val) => {
                const num = parseFloat(val);
                return isNaN(num) || num === 0 ? null : num;
            };

            const parseDate = (dateStr) => {
                if (!dateStr) return null;
                const parts = dateStr.split('-');
                if (parts.length === 3) {
                    // Create date as local time to avoid timezone shifts
                    return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
                }
                return new Date(dateStr);
            };

            return {
                'NRO_REGISTRO': op.nro_registro,
                'FECHA': parseDate(op.fecha),
                'CODIGO_PRODUCTOR': op.codigo_productor,
                'PRODUCTOR': op.nombre ? op.nombre.toUpperCase() : '',
                'DESCRIPCION': op.descripcion || '',
                'NC': op.nro_factura_nc || '',
                'FORMA_ADELANTO': op.forma_adelanto || '',
                'OPERACION': op.operacion,
                'PRODUCTO': op.producto ? op.producto.replace('_', ' ') : '',
                'MONTO': parseNumber(op.monto),
                'PRECIO': parseNumber(op.precio),
                'KG_CREDITO': parseNumber(op.kg_credito),
                'KG_ABONO': parseNumber(op.kg_abono),
                'LATAS_CREDITO': parseNumber(op.latas_credito),
                'LATAS_ABONO': parseNumber(op.latas_abono)
            };
        });

        // Crear hoja comenzando los datos en la fila 4 (A4)
        const ws = XLSX.utils.json_to_sheet(dataToExport, { origin: 'A4', cellDates: true, dateNF: 'dd/mm/yyyy' });

        // Insertar cabecera corporativa
        XLSX.utils.sheet_add_aoa(ws, [
            ["CORPORACION VENEZOLANA DE CACAO C.A."],
            ["ANTICIPOS DE COMPRA"]
        ], { origin: "A1" });

        // Combinar celdas para los encabezados (A1:O1 y A2:O2)
        if (!ws['!merges']) ws['!merges'] = [];
        ws['!merges'].push({ s: { r: 0, c: 0 }, e: { r: 0, c: 14 } });
        ws['!merges'].push({ s: { r: 1, c: 0 }, e: { r: 1, c: 14 } });

        // Autoajuste de Anchos de Columna
        ws['!cols'] = [
            { wch: 15 }, // NRO_REGISTRO
            { wch: 12 }, // FECHA
            { wch: 18 }, // CODIGO_PRODUCTOR
            { wch: 35 }, // PRODUCTOR
            { wch: 40 }, // DESCRIPCION
            { wch: 15 }, // NC
            { wch: 20 }, // FORMA_ADELANTO
            { wch: 15 }, // OPERACION
            { wch: 15 }, // PRODUCTO
            { wch: 15 }, // MONTO
            { wch: 10 }, // PRECIO
            { wch: 15 }, // KG_CREDITO
            { wch: 15 }, // KG_ABONO
            { wch: 15 }, // LATAS_CREDITO
            { wch: 15 }  // LATAS_ABONO
        ];

        // Añadir Filtros Automáticos a la fila de encabezados de la tabla (Fila 4)
        ws['!autofilter'] = { ref: `A4:O${dataToExport.length + 4}` };

        // Congelar los encabezados (para que al scrollear no se pierda la fila 4 ni el titulo)
        ws['!freeze'] = { xSplit: 0, ySplit: 4, topLeftCell: 'A5', activePane: 'bottomLeft', state: 'frozen' };

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "ANTICIPOS");
        XLSX.writeFile(wb, "ANTICIPOS_DE_COMPRA.xlsx");
    };

    return (
        <div className={styles.container}>
            <div className={styles.summaryCards}>
                <div className={styles.card}>
                    <div className={styles.cardTitle}>Total KG Pendientes</div>
                    <div className={`${styles.cardValue} ${totalKgPendientes > 0 ? styles.textDanger : styles.textSuccess}`}>
                        {totalKgPendientes.toFixed(2)} KG
                    </div>
                </div>
                <div className={styles.card}>
                    <div className={styles.cardTitle}>Total Latas Pendientes</div>
                    <div className={`${styles.cardValue} ${totalLatasPendientes > 0 ? styles.textDanger : styles.textSuccess}`}>
                        {totalLatasPendientes.toFixed(2)} Latas
                    </div>
                </div>
            </div>

            <div className={styles.header}>
                <div className={styles.filtersGroup}>
                    <div className={styles.relative}>
                        <input
                            type="text"
                            placeholder="Buscar productor o registro..."
                            className={styles.searchInput}
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                // Si el usuario borra o edita manualmente la búsqueda, se rompe la selección estricta.
                                setSelectedProducerCode('');
                            }}
                            onFocus={() => setShowMainAutocomplete(true)}
                        />
                        {showMainAutocomplete && search && (
                            <div className={styles.autocompleteList}>
                                {producers
                                    .filter(p => p.nombre_apellido.toLowerCase().includes(search.toLowerCase()) || p.codigo.toLowerCase().includes(search.toLowerCase()))
                                    .map(p => (
                                        <div
                                            key={p.codigo}
                                            className={styles.autocompleteItem}
                                            onClick={() => {
                                                // 1. Mostrar formato de lectura "NOMBRE - CODIGO"
                                                setSearch(`${p.nombre_apellido} - ${p.codigo}`);
                                                // 2. Guardar el CODIGO real para filtrar exacto
                                                setSelectedProducerCode(p.codigo);
                                                setShowMainAutocomplete(false);
                                            }}
                                        >
                                            {p.nombre_apellido} - {p.codigo}
                                        </div>
                                    ))}
                            </div>
                        )}
                    </div>
                    <div className={styles.dateFilters}>
                        <div className={styles.dateInputWrapper}>
                            <label>Desde:</label>
                            <input
                                type="date"
                                value={fechaDesde}
                                onChange={(e) => setFechaDesde(e.target.value)}
                                className={styles.dateInput}
                            />
                        </div>
                        <div className={styles.dateInputWrapper}>
                            <label>Hasta:</label>
                            <input
                                type="date"
                                value={fechaHasta}
                                onChange={(e) => setFechaHasta(e.target.value)}
                                className={styles.dateInput}
                            />
                        </div>
                    </div>

                    <div className={styles.selectFilters}>
                        <div className={styles.dateInputWrapper}>
                            <label>Producto:</label>
                            <select
                                value={filtroProducto}
                                onChange={(e) => setFiltroProducto(e.target.value)}
                                className={styles.filterSelect}
                            >
                                <option value="">TODOS</option>
                                <option value="CACAO_SECO">CACAO SECO</option>
                                <option value="CACAO_BABA">CACAO BABA</option>
                            </select>
                        </div>
                        <div className={styles.dateInputWrapper}>
                            <label>Operación:</label>
                            <select
                                value={filtroOperacion}
                                onChange={(e) => setFiltroOperacion(e.target.value)}
                                className={styles.filterSelect}
                            >
                                <option value="">TODAS</option>
                                <option value="CREDITO">CRÉDITO</option>
                                <option value="ABONO">ABONO</option>
                            </select>
                        </div>
                    </div>

                    {selectedOperations.length > 0 && userRole === 'ADMIN' && (
                        <button className={styles.btnDanger} onClick={() => setIsBulkDeleteModalOpen(true)} title="Eliminar Seleccionadas">
                            <Trash2 size={18} />
                            Eliminar ({selectedOperations.length})
                        </button>
                    )}

                    <button className={styles.btnClear} onClick={clearFilters} title="Limpiar Filtros">
                        <Eraser size={18} />
                        Limpiar
                    </button>
                    <button className={styles.btnExport} onClick={exportToExcel} title="Exportar a Excel">
                        <Download size={18} />
                        Exportar Excel
                    </button>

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
                </div>
                {userRole !== 'CONSULTA' && (
                   <button className={styles.btnPrimary} onClick={handleOpenModal}>
                       <Plus size={20} />
                       Registrar Operación
                   </button>
                )}
            </div>

            <div className={styles.filteredSummary}>
                <h3>RESUMEN FILTRADO</h3>
                <div className={styles.filteredSummaryGrid}>
                    <div className={styles.summaryItem}><span>Registros:</span> {totals.registros}</div>
                    <div className={styles.summaryItem}><span>Total Monto:</span> {totals.monto.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                    <div className={styles.summaryItem}><span>KG Crédito:</span> {totals.kgCredito.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                    <div className={styles.summaryItem}><span>KG Abono:</span> {totals.kgAbono.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                    <div className={`${styles.summaryItem} ${styles.saldoItem}`}><span>SALDO KG:</span> {totals.saldoKg.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                    <div className={styles.summaryItem}><span>Latas Crédito:</span> {totals.latasCredito.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                    <div className={styles.summaryItem}><span>Latas Abono:</span> {totals.latasAbono.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                    <div className={`${styles.summaryItem} ${styles.saldoItem}`}><span>SALDO LATAS:</span> {totals.saldoLatas.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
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
                                        checked={operations.length > 0 && selectedOperations.length === operations.length && operations.length <= limit}
                                        onChange={(e) => handleSelectAll(e, operations)}
                                        style={{ cursor: 'pointer' }}
                                    />
                                </th>
                            )}
                            <th>Nro Reg</th>
                            <th>Fecha</th>
                            <th>Productor</th>
                            <th>Operación</th>
                            <th>Producto</th>
                            <th>Monto</th>
                            <th>Precio</th>
                            <th>NC</th>
                            <th>KG</th>
                            <th>Latas</th>
                            <th>Notas</th>
                            <th>Usuario</th>
                            {userRole !== 'CONSULTA' && <th>Acciones</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {operations.map(op => (
                            <tr key={op.nro_registro} style={{ backgroundColor: selectedOperations.includes(op.nro_registro) ? 'rgba(59, 130, 246, 0.05)' : 'inherit' }}>
                                {userRole === 'ADMIN' && (
                                   <td style={{ textAlign: 'center' }}>
                                       <input
                                           type="checkbox"
                                           checked={selectedOperations.includes(op.nro_registro)}
                                           onChange={() => handleSelectRow(op.nro_registro)}
                                           style={{ cursor: 'pointer' }}
                                       />
                                   </td>
                                )}
                                <td>{op.nro_registro}</td>
                                <td>{op.fecha}</td>
                                <td>{op.codigo_productor} - {op.nombre}</td>
                                <td>
                                    <span style={{
                                        padding: '0.25rem 0.5rem',
                                        borderRadius: '4px',
                                        fontSize: '0.75rem',
                                        fontWeight: 600,
                                        backgroundColor: op.operacion === 'CREDITO' ? 'rgba(239,68,68,0.2)' : 'rgba(16,185,129,0.2)',
                                        color: op.operacion === 'CREDITO' ? 'var(--danger)' : 'var(--success)'
                                    }}>
                                        {op.operacion}
                                    </span>
                                </td>
                                <td style={{ fontSize: '0.8rem' }}>{op.producto.replace('_', ' ')}</td>
                                <td>{op.monto ? `${parseFloat(op.monto).toFixed(2)}` : '-'}</td>
                                <td>{op.precio ? `${parseFloat(op.precio).toFixed(2)}` : '-'}</td>
                                <td>{op.nro_factura_nc || '-'}</td>
                                <td style={{ textAlign: 'center' }}>
                                    <span className={styles.textDanger}>{op.kg_credito ? parseFloat(op.kg_credito).toFixed(2) : '-'}</span> / <span className={styles.textSuccess}>{op.kg_abono ? parseFloat(op.kg_abono).toFixed(2) : '-'}</span>
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                    <span className={styles.textDanger}>{op.latas_credito ? parseFloat(op.latas_credito).toFixed(2) : '-'}</span> / <span className={styles.textSuccess}>{op.latas_abono ? parseFloat(op.latas_abono).toFixed(2) : '-'}</span>
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                    {op.descripcion ? (
                                        <div className={styles.tooltipContainer}>
                                            <FileText size={18} />
                                            <div className={styles.tooltipText}>
                                                {op.descripcion}
                                            </div>
                                        </div>
                                    ) : (
                                        <span style={{ color: 'var(--text-secondary)' }}>-</span>
                                    )}
                                </td>
                                <td>
                                   <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: '1.2'}}>
                                      {op.creado_por && <div>C: {op.creado_por}</div>}
                                      {op.modificado_por && <div>M: {op.modificado_por}</div>}
                                      {!op.creado_por && !op.modificado_por && <span>-</span>}
                                   </div>
                                </td>
                                {userRole !== 'CONSULTA' && (
                                   <td>
                                       <div className={styles.actionCell}>
                                           <button className={`${styles.actionBtn} ${styles.editBtn}`} onClick={() => handleEditClick(op)} title="Editar">
                                               <Edit size={16} />
                                           </button>
                                           {userRole === 'ADMIN' && (
                                              <button className={`${styles.actionBtn} ${styles.deleteBtn}`} onClick={() => handleDeleteClick(op)} title="Eliminar">
                                                  <Trash2 size={16} />
                                              </button>
                                           )}
                                       </div>
                                   </td>
                                )}
                            </tr>
                        ))}
                        {operations.length === 0 && (
                            <tr>
                                <td colSpan={userRole === 'ADMIN' ? "14" : "13"} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                                    No se encontraron operaciones registradas.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', padding: '0.5rem 1rem' }}>
                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                            Mostrando {operations.length} de {totals.registros} registros
                        </span>
                        <select
                            value={limit}
                            onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}
                            style={{ padding: '0.2rem', borderRadius: '4px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                        >
                            <option value="50">50 por página</option>
                            <option value="100">100 por página</option>
                            <option value="250">250 por página</option>
                        </select>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        <button
                            className={styles.btnSecondary}
                            onClick={() => setPage(p => Math.max(1, p - 1))}
                            disabled={page === 1}
                            style={{ padding: '0.3rem 0.6rem', fontSize: '0.85rem' }}
                        >
                            Ant
                        </button>
                        <span style={{ fontSize: '0.85rem' }}>Página {page} de {totalPages}</span>
                        <button
                            className={styles.btnSecondary}
                            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                            disabled={page === totalPages || totalPages === 0}
                            style={{ padding: '0.3rem 0.6rem', fontSize: '0.85rem' }}
                        >
                            Sig
                        </button>
                    </div>
                </div>
            </div>

            {isModalOpen && (
                <div className={styles.modalOverlay}>
                    <div className={styles.modal}>
                        <div className={styles.modalHeader}>
                            <h2>{isEditMode ? 'Editar Operación' : 'Registrar Operación'}</h2>
                            <button className={styles.closeBtn} onClick={handleCloseModal}>
                                <X size={24} />
                            </button>
                        </div>
                        <form className={styles.form} onSubmit={handleSubmit} onKeyDown={handleKeyDown}>
                            <div className={styles.formGrid}>
                                <div className={styles.formGroup}>
                                    <label className={styles.label}>Nro. Registro</label>
                                    <input type="text" name="nro_registro" value={formData.nro_registro} readOnly style={{ backgroundColor: 'var(--bg-tertiary)', cursor: 'not-allowed' }} required />
                                </div>
                                <div className={styles.formGroup}>
                                    <label className={styles.label}>Fecha</label>
                                    <input type="date" name="fecha" value={formData.fecha} onChange={handleChange} required />
                                </div>

                                <div className={`${styles.formGroup} ${styles.relative} ${styles.full}`}>
                                    <label className={styles.label}>Productor (Buscar por Nombre o Código)</label>
                                    <div className={styles.producerSearchWrapper}>
                                        <input
                                            type="text"
                                            name="producerSearchTerm"
                                            value={producerSearchTerm}
                                            onChange={handleChange}
                                            onFocus={() => setShowAutocomplete(true)}
                                            placeholder="Ej. MARIA ACEVEDO..."
                                            required
                                            autoComplete="off"
                                            className={styles.producerInput}
                                            ref={producerRef}
                                        />
                                        <button
                                            type="button"
                                            className={styles.addProducerBtn}
                                            onClick={() => setIsProducerModalOpen(true)}
                                            title="Nuevo Productor"
                                        >
                                            <Plus size={20} />
                                        </button>
                                    </div>

                                    {formData.codigo_productor && (
                                        <div className={styles.compactBalance}>
                                            SALDO | KG: <span>{getProducerGlobalBalance().kg.toFixed(2)}</span> | LATAS: <span>{getProducerGlobalBalance().latas.toFixed(2)}</span>
                                        </div>
                                    )}
                                    {showAutocomplete && producerSearchTerm && (
                                        <div className={styles.autocompleteList}>
                                            {producers
                                                .filter(p => p.codigo.toLowerCase().includes(producerSearchTerm.toLowerCase()) || p.nombre_apellido.toLowerCase().includes(producerSearchTerm.toLowerCase()))
                                                .map(p => (
                                                    <div key={p.codigo} className={styles.autocompleteItem} onClick={() => selectProducer(p)}>
                                                        {p.nombre_apellido} - {p.codigo}
                                                    </div>
                                                ))}
                                        </div>
                                    )}
                                </div>

                                <div className={`${styles.formGroup} ${styles.full}`}>
                                    <label className={styles.label}>Descripción</label>
                                    <input type="text" name="descripcion" value={formData.descripcion} onChange={handleChange} />
                                </div>

                                <div className={styles.formGroup}>
                                    <label className={styles.label}>Operación</label>
                                    <select name="operacion" value={formData.operacion} onChange={handleChange} required>
                                        <option value="">Seleccione...</option>
                                        <option value="ABONO">Abono (Pagos o Entregas de Producto)</option>
                                        <option value="CREDITO">Crédito (Adelanto otorgado)</option>
                                    </select>
                                </div>
                                <div className={styles.formGroup}>
                                    <label className={styles.label}>Forma de Adelanto</label>
                                    <select name="forma_adelanto" value={formData.forma_adelanto} onChange={handleChange} disabled={formData.operacion !== 'CREDITO'} style={{ backgroundColor: formData.operacion !== 'CREDITO' ? 'var(--bg-tertiary)' : undefined, cursor: formData.operacion !== 'CREDITO' ? 'not-allowed' : undefined }}>
                                        <option value="">Seleccione...</option>
                                        <option value="USD_EFECTIVO">DOLARES EFECTIVO</option>
                                        <option value="USD_CUENTA">DOLARES CUENTA</option>
                                        <option value="BS">BOLIVARES</option>
                                    </select>
                                </div>

                                <div className={styles.formGroup}>
                                    <label className={styles.label}>Producto</label>
                                    <select name="producto" value={formData.producto} onChange={handleChange} required>
                                        <option value="">Seleccione...</option>
                                        <option value="CACAO_SECO">Cacao Seco</option>
                                        <option value="CACAO_BABA">Cacao Baba</option>
                                    </select>
                                </div>
                                <div className={styles.formGroup}>
                                    <label className={styles.label}>Nro Factura / NC</label>
                                    <input type="text" name="nro_factura_nc" value={formData.nro_factura_nc} onChange={handleChange} disabled={formData.operacion !== 'ABONO'} style={{ backgroundColor: formData.operacion !== 'ABONO' ? 'var(--bg-tertiary)' : undefined, cursor: formData.operacion !== 'ABONO' ? 'not-allowed' : undefined }} />
                                </div>

                                <div className={styles.formGroup}>
                                    <label className={styles.label}>Monto Total</label>
                                    <input type="text" name="monto" value={formData.monto} onChange={handleChange} placeholder="Ej: 1500" disabled={formData.operacion !== 'CREDITO'} style={{ backgroundColor: formData.operacion !== 'CREDITO' ? 'var(--bg-tertiary)' : undefined, cursor: formData.operacion !== 'CREDITO' ? 'not-allowed' : undefined }} />
                                </div>
                                <div className={styles.formGroup}>
                                    <label className={styles.label}>Precio</label>
                                    <input type="text" name="precio" value={formData.precio} onChange={handleChange} placeholder="Ej: 5.20" disabled={formData.operacion !== 'CREDITO'} style={{ backgroundColor: formData.operacion !== 'CREDITO' ? 'var(--bg-tertiary)' : undefined, cursor: formData.operacion !== 'CREDITO' ? 'not-allowed' : undefined }} />
                                </div>

                                <div className={styles.formGroup}>
                                    <label className={styles.label}>KG Crédito (Debe)</label>
                                    <input type="text" name="kg_credito" value={formData.kg_credito} onChange={handleChange} disabled={formData.operacion !== 'CREDITO' || formData.producto !== 'CACAO_SECO'} style={{ backgroundColor: (formData.operacion !== 'CREDITO' || formData.producto !== 'CACAO_SECO') ? 'var(--bg-tertiary)' : undefined, cursor: (formData.operacion !== 'CREDITO' || formData.producto !== 'CACAO_SECO') ? 'not-allowed' : undefined }} />
                                </div>
                                <div className={styles.formGroup}>
                                    <label className={styles.label}>KG Abono (Haber)</label>
                                    <input type="text" name="kg_abono" value={formData.kg_abono} onChange={handleChange} disabled={formData.operacion !== 'ABONO' || formData.producto !== 'CACAO_SECO'} style={{ backgroundColor: (formData.operacion !== 'ABONO' || formData.producto !== 'CACAO_SECO') ? 'var(--bg-tertiary)' : undefined, cursor: (formData.operacion !== 'ABONO' || formData.producto !== 'CACAO_SECO') ? 'not-allowed' : undefined }} />
                                </div>

                                <div className={styles.formGroup}>
                                    <label className={styles.label}>Latas Crédito</label>
                                    <input type="text" name="latas_credito" value={formData.latas_credito} onChange={handleChange} disabled={formData.operacion !== 'CREDITO' || formData.producto !== 'CACAO_BABA'} style={{ backgroundColor: (formData.operacion !== 'CREDITO' || formData.producto !== 'CACAO_BABA') ? 'var(--bg-tertiary)' : undefined, cursor: (formData.operacion !== 'CREDITO' || formData.producto !== 'CACAO_BABA') ? 'not-allowed' : undefined }} />
                                </div>
                                <div className={styles.formGroup}>
                                    <label className={styles.label}>Latas Abono</label>
                                    <input type="text" name="latas_abono" value={formData.latas_abono} onChange={handleChange} disabled={formData.operacion !== 'ABONO' || formData.producto !== 'CACAO_BABA'} style={{ backgroundColor: (formData.operacion !== 'ABONO' || formData.producto !== 'CACAO_BABA') ? 'var(--bg-tertiary)' : undefined, cursor: (formData.operacion !== 'ABONO' || formData.producto !== 'CACAO_BABA') ? 'not-allowed' : undefined }} />
                                </div>

                                <div className={styles.formActions}>
                                    <button type="button" className={styles.btnSecondary} onClick={handleCloseModal}>
                                        Cancelar
                                    </button>
                                    <button type="submit" className={styles.btnPrimary}>
                                        {isEditMode ? 'Actualizar' : 'Registrar Operación'}
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {deleteModalOpen && (
                <div className={styles.deleteModalOverlay}>
                    <div className={styles.deleteModal}>
                        <div className={styles.deleteModalIcon}>
                            <Trash2 size={48} />
                        </div>
                        <h3>Confirmar eliminación</h3>
                        <p>¿Está seguro de eliminar esta operación? Esta acción no se puede deshacer.</p>
                        <div className={styles.deleteModalActions}>
                            <button className={styles.btnSecondary} onClick={() => setDeleteModalOpen(false)}>
                                Cancelar
                            </button>
                            <button className={styles.btnDanger} onClick={confirmDelete}>
                                Eliminar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {isBulkDeleteModalOpen && (
                <div className={styles.deleteModalOverlay}>
                    <div className={styles.deleteModal}>
                        <div className={styles.deleteModalIcon}>
                            <Trash2 size={48} />
                        </div>
                        <h3>Confirmar eliminación masiva</h3>
                        <p>¿Está seguro de eliminar las {selectedOperations.length} operaciones seleccionadas? Esta acción no se puede deshacer.</p>
                        <div className={styles.deleteModalActions}>
                            <button className={styles.btnSecondary} onClick={() => setIsBulkDeleteModalOpen(false)}>
                                Cancelar
                            </button>
                            <button className={styles.btnDanger} onClick={confirmBulkDelete}>
                                Eliminar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {isProducerModalOpen && (
                <div className={styles.producerModalOverlay}>
                    <div className={styles.modal} style={{ maxWidth: '600px' }}>
                        <div className={styles.modalHeader}>
                            <h2>Registrar Nuevo Productor</h2>
                            <button type="button" className={styles.closeBtn} onClick={() => setIsProducerModalOpen(false)}>
                                <X size={24} />
                            </button>
                        </div>
                        <form className={styles.form} onSubmit={handleProducerSubmit}>
                            <div className={styles.formGroup}>
                                <label className={styles.label}>Nombres y Apellidos</label>
                                <input type="text" name="nombre_apellido" value={producerFormData.nombre_apellido} onChange={handleProducerChange} required />
                            </div>
                            <div className={styles.formGroup}>
                                <label className={styles.label}>Dirección</label>
                                <input type="text" name="direccion" value={producerFormData.direccion} onChange={handleProducerChange} />
                            </div>
                            <div className={styles.formGrid}>
                                <div className={styles.formGroup}>
                                    <label className={styles.label}>Cédula (Opcional)</label>
                                    <input type="text" name="cedula" value={producerFormData.cedula} onChange={handleProducerChange} />
                                </div>
                                <div className={styles.formGroup}>
                                    <label className={styles.label}>Teléfono</label>
                                    <input type="text" name="telefono" value={producerFormData.telefono} onChange={handleProducerChange} />
                                </div>
                            </div>
                            <div className={styles.formActions}>
                                <button type="button" className={styles.btnSecondary} onClick={() => setIsProducerModalOpen(false)}>
                                    Cancelar
                                </button>
                                <button type="submit" className={styles.btnPrimary}>
                                    Guardar y Seleccionar
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {isImportPreviewOpen && (
                <div className={styles.importModalOverlay}>
                    <div className={styles.importModal}>
                        <div className={styles.importModalHeader}>
                            <h2>Previsualización de Importación ({importData.length} filas detectadas)</h2>
                            <button className={styles.closeBtn} onClick={() => setIsImportPreviewOpen(false)} disabled={isImporting}>
                                <X size={24} />
                            </button>
                        </div>
                        <div className={styles.importDisclaimer}>
                            <p><strong>ATENCIÓN:</strong> Solo se importarán las operaciones cuyos productores (buscados por Código o Nombre) existan verificablemente en la base de datos.</p>
                        </div>
                        <div className={styles.importTableContainer}>
                            <table className={styles.importTable}>
                                <thead>
                                    <tr>
                                        <th>Fila</th>
                                        <th>Fecha</th>
                                        <th>Código</th>
                                        <th>Nombre</th>
                                        <th>Operación</th>
                                        <th>Producto</th>
                                        <th>Monto</th>
                                        <th>KG C.</th>
                                        <th>KG A.</th>
                                        <th>LT C.</th>
                                        <th>LT A.</th>
                                        <th>Forma</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {importData.map((row, idx) => {
                                        const hasMissingEssential = !row.operacion || !row.producto || (!row.codigo_productor && !row.nombre);
                                        return (
                                            <tr key={idx} style={{ backgroundColor: hasMissingEssential ? 'rgba(239, 68, 68, 0.05)' : 'inherit' }}>
                                                <td>{row.fila_excel}</td>
                                                <td>{row.fecha || <span style={{ color: 'var(--danger)' }}>Falta</span>}</td>
                                                <td>{row.codigo_productor}</td>
                                                <td>{row.nombre}</td>
                                                <td style={{ color: row.operacion ? 'inherit' : 'var(--danger)' }}>
                                                    {row.operacion === 'CREDITO' ? <span style={{ color: 'var(--danger)', fontWeight: 600 }}>C</span> :
                                                        row.operacion === 'ABONO' ? <span style={{ color: 'var(--success)', fontWeight: 600 }}>A</span> : 'ERR'}
                                                </td>
                                                <td style={{ fontSize: '0.7rem' }}>{row.producto.replace('_', ' ')}</td>
                                                <td>{row.monto ? parseFloat(row.monto).toFixed(2) : ''}</td>
                                                <td>{row.kg_credito ? parseFloat(row.kg_credito).toFixed(2) : ''}</td>
                                                <td>{row.kg_abono ? parseFloat(row.kg_abono).toFixed(2) : ''}</td>
                                                <td>{row.latas_credito ? parseFloat(row.latas_credito).toFixed(2) : ''}</td>
                                                <td>{row.latas_abono ? parseFloat(row.latas_abono).toFixed(2) : ''}</td>
                                                <td style={{ fontSize: '0.7rem' }}>{row.forma_adelanto}</td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                        <div className={styles.importModalActions}>
                            <button className={styles.btnSecondary} onClick={() => setIsImportPreviewOpen(false)} disabled={isImporting}>
                                Cancelar
                            </button>
                            <button className={styles.btnPrimary} onClick={confirmImport} disabled={isImporting}>
                                {isImporting ? 'Importando...' : 'Confirmar Importación'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {isReportOpen && importReport && (
                <div className={styles.reportModalOverlay}>
                    <div className={styles.reportModal}>
                        <div className={styles.reportIcon}>
                            <CheckCircle2 size={48} />
                        </div>
                        <h2>Reporte de Importación</h2>

                        <div className={styles.reportStatsRow}>
                            <div className={styles.reportStatBox}>
                                <h4>Importadas</h4>
                                <span className={styles.statSuccess}>{importReport.imported}</span>
                            </div>
                            <div className={styles.reportStatBox}>
                                <h4>Productor No Hallado</h4>
                                <span className={styles.statWarning}>{importReport.notFound}</span>
                            </div>
                            <div className={styles.reportStatBox}>
                                <h4>Errores Formato</h4>
                                <span className={styles.statDanger}>{importReport.errors}</span>
                            </div>
                        </div>

                        {(importReport.errorsDetails && importReport.errorsDetails.length > 0) && (
                            <div className={styles.reportDetailsContainer}>
                                <h4>Detalles y Omisiones:</h4>
                                <ul className={styles.reportLists}>
                                    {importReport.errorsDetails.map((err, idx) => (
                                        <li key={idx}>{err}</li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        <div className={styles.reportActions}>
                            <button className={styles.btnPrimary} onClick={() => setIsReportOpen(false)}>
                                Cerrar y Continuar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function OperationsPage() {
    return (
        <Suspense fallback={<div>Cargando operaciones...</div>}>
            <OperationsContent />
        </Suspense>
    );
}
