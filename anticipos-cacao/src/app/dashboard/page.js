'use client';
import { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line } from 'recharts';
import { TrendingUp, TrendingDown, AlertTriangle, Users } from 'lucide-react';
import styles from './page.module.css';

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const today = new Date();
  const currentYear = today.getFullYear();
  const [filterYear, setFilterYear] = useState(currentYear.toString());
  const [filterMonth, setFilterMonth] = useState(String(today.getMonth() + 1).padStart(2, '0'));
  const [chartMode, setChartMode] = useState('KG'); // 'KG' or 'LATAS'
  const [lowRatesTab, setLowRatesTab] = useState('KG'); // 'KG' or 'LATAS'

  const months = [
    { value: 'TODOS', label: 'TODOS' },
    { value: '01', label: 'Enero' }, { value: '02', label: 'Febrero' },
    { value: '03', label: 'Marzo' }, { value: '04', label: 'Abril' },
    { value: '05', label: 'Mayo' }, { value: '06', label: 'Junio' },
    { value: '07', label: 'Julio' }, { value: '08', label: 'Agosto' },
    { value: '09', label: 'Septiembre' }, { value: '10', label: 'Octubre' },
    { value: '11', label: 'Noviembre' }, { value: '12', label: 'Diciembre' }
  ];

  const years = Array.from({ length: 5 }, (_, i) => (currentYear - i).toString());

  useEffect(() => {
    fetchDashboardData();
  }, [filterYear, filterMonth]);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/dashboard?year=${filterYear}&month=${filterMonth}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading || !data) {
    return (
      <div className={styles.container} style={{ justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
        <p style={{ color: 'var(--text-secondary)' }}>Cargando indicadores gerenciales...</p>
      </div>
    );
  }

  const { kpis, topDebtors, monthlyChart, lowRatesKg, lowRatesLatas } = data;

  const formatNum = (val) => {
    if (!val) return '0.00';
    return parseFloat(val).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  return (
    <div className={styles.container}>
      
      {/* Header and Compact Filters */}
      <div className={styles.headerRow}>
        <h2 className={styles.pageTitle}>Resumen General</h2>
        <div className={styles.compactFilters}>
          <div className={styles.compactFilterGroup}>
            <label>Mes:</label>
            <select className={styles.compactSelect} value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)}>
              {months.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
          <div className={styles.compactFilterGroup}>
            <label>Año:</label>
            <select className={styles.compactSelect} value={filterYear} onChange={(e) => setFilterYear(e.target.value)}>
              {years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* KPIs Cards */}
      <div className={styles.summaryCards}>
        <div className={`${styles.card} ${styles.cardCredit}`}>
          <TrendingDown size={48} className={styles.cardIcon} />
          <div className={styles.cardTitle}>KG Créditos del Mes</div>
          <div className={styles.cardValue}>{formatNum(kpis.kg_credito_mes)} <span style={{fontSize:'1rem'}}>KG</span></div>
          <div style={{fontSize: '0.8rem', color: 'var(--text-secondary)'}}>{formatNum(kpis.latas_credito_mes)} Latas</div>
        </div>

        <div className={`${styles.card} ${styles.cardAbono}`}>
          <TrendingUp size={48} className={styles.cardIcon} />
          <div className={styles.cardTitle}>KG Abonos del Mes</div>
          <div className={styles.cardValue}>{formatNum(kpis.kg_abono_mes)} <span style={{fontSize:'1rem'}}>KG</span></div>
          <div style={{fontSize: '0.8rem', color: 'var(--text-secondary)'}}>{formatNum(kpis.latas_abono_mes)} Latas</div>
        </div>
        
        <div className={styles.card}>
           <Users size={48} className={styles.cardIcon} />
           <div className={styles.cardTitle}>Productores en Riesgo</div>
           <div className={styles.cardValue}>{new Set([...(lowRatesKg || []).map(r=>r.codigo), ...(lowRatesLatas || []).map(r=>r.codigo)]).size} <span style={{fontSize:'1rem'}}>casos</span></div>
           <div style={{fontSize: '0.8rem', color: 'var(--text-secondary)'}}>Con tasa baja de abono</div>
        </div>
      </div>

      {/* Main Grid: Top Debtors & Low Rates */}
      <div className={styles.dashboardGrid}>
        
        {/* Top 10 Debtors */}
        <div className={styles.panel}>
           <div className={styles.panelHeader}>
              <AlertTriangle size={20} color="var(--danger)" />
              <h3 className={styles.panelTitle}>TOP 10 PRODUCTORES CON MAYOR DEUDA</h3>
           </div>
           <div className={styles.panelBody}>
              <table className={styles.table}>
                 <thead>
                    <tr>
                       <th>Código</th>
                       <th>Productor</th>
                       <th className={styles.textRight}>Deuda KG</th>
                       <th className={styles.textRight}>Deuda Latas</th>
                    </tr>
                 </thead>
                 <tbody>
                    {topDebtors.map(d => (
                       <tr key={d.codigo}>
                          <td><strong>{d.codigo}</strong></td>
                          <td style={{fontWeight: 500}}>{d.nombre}</td>
                          <td className={`${styles.textRight} ${styles.textDanger}`} style={{fontWeight: 600}}>
                             {d.deuda_kg > 0 ? formatNum(d.deuda_kg) : '-'}
                          </td>
                          <td className={`${styles.textRight} ${styles.textDanger}`} style={{fontWeight: 600}}>
                             {d.deuda_latas > 0 ? formatNum(d.deuda_latas) : '-'}
                          </td>
                       </tr>
                    ))}
                    {topDebtors.length === 0 && (
                       <tr><td colSpan="4" className={styles.textCenter}>No hay deudas registradas</td></tr>
                    )}
                 </tbody>
              </table>
           </div>
        </div>

        {/* Low Rate Alerts */}
        <div className={styles.panel}>
           <div className={styles.panelHeader} style={{ justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                 <TrendingDown size={20} color="var(--accent-primary)" />
                 <h3 className={styles.panelTitle}>Productores con tasa baja de abono</h3>
              </div>
              <div className={styles.toggleGroup}>
                <button 
                  className={`${styles.toggleBtn} ${lowRatesTab === 'KG' ? styles.activeToggle : ''}`}
                  onClick={() => setLowRatesTab('KG')}
                >
                  VER KG
                </button>
                <button 
                  className={`${styles.toggleBtn} ${lowRatesTab === 'LATAS' ? styles.activeToggle : ''}`}
                  onClick={() => setLowRatesTab('LATAS')}
                >
                  VER LATAS
                </button>
              </div>
           </div>
           <div className={styles.panelBody}>
              <table className={styles.table}>
                  <thead>
                     {lowRatesTab === 'KG' ? (
                        <tr>
                           <th>CODIGO</th>
                           <th>PRODUCTOR</th>
                           <th className={styles.textRight}>KG ADELANTADOS</th>
                           <th className={styles.textRight}>KG ABONADOS</th>
                           <th className={styles.textRight}>DEUDA KG</th>
                           <th className={styles.textCenter}>TASA ABONO %</th>
                           <th className={styles.textCenter}>DIAS SIN ABONAR</th>
                        </tr>
                     ) : (
                        <tr>
                           <th>CODIGO</th>
                           <th>PRODUCTOR</th>
                           <th className={styles.textRight}>LATAS ADELANTADAS</th>
                           <th className={styles.textRight}>LATAS ABONADAS</th>
                           <th className={styles.textRight}>DEUDA LATAS</th>
                           <th className={styles.textCenter}>TASA ABONO %</th>
                           <th className={styles.textCenter}>DIAS SIN ABONAR</th>
                        </tr>
                     )}
                  </thead>
                  <tbody>
                     {lowRatesTab === 'KG' && lowRatesKg.map(r => (
                        <tr key={r.codigo}>
                           <td style={{fontWeight: 500}}>{r.codigo}</td>
                           <td style={{fontWeight: 500}}>{r.nombre}</td>
                           <td className={styles.textRight}>{formatNum(r.kg_credito)}</td>
                           <td className={styles.textRight}>{formatNum(r.kg_abono)}</td>
                           <td className={styles.textRight} style={{color: 'var(--danger)', fontWeight: 600}}>{formatNum(r.deuda_kg)}</td>
                           <td className={styles.textCenter} style={{fontWeight: 600}}>
                                 {Number(r.tasa_abono).toFixed(2)}%
                           </td>
                           <td className={styles.textCenter}>{r.dias_sin_abonar}</td>
                        </tr>
                     ))}
                     {lowRatesTab === 'KG' && lowRatesKg.length === 0 && (
                        <tr><td colSpan="7" className={styles.textCenter}>No hay productores con riesgo de cobro en KG.</td></tr>
                     )}

                     {lowRatesTab === 'LATAS' && lowRatesLatas.map(r => (
                        <tr key={r.codigo}>
                           <td style={{fontWeight: 500}}>{r.codigo}</td>
                           <td style={{fontWeight: 500}}>{r.nombre}</td>
                           <td className={styles.textRight}>{formatNum(r.latas_credito)}</td>
                           <td className={styles.textRight}>{formatNum(r.latas_abono)}</td>
                           <td className={styles.textRight} style={{color: 'var(--danger)', fontWeight: 600}}>{formatNum(r.deuda_latas)}</td>
                           <td className={styles.textCenter} style={{fontWeight: 600}}>
                                 {Number(r.tasa_abono).toFixed(2)}%
                           </td>
                           <td className={styles.textCenter}>{r.dias_sin_abonar}</td>
                        </tr>
                     ))}
                     {lowRatesTab === 'LATAS' && lowRatesLatas.length === 0 && (
                        <tr><td colSpan="7" className={styles.textCenter}>No hay productores con riesgo de cobro en Latas.</td></tr>
                     )}
                  </tbody>
               </table>
           </div>
        </div>

      </div>

      {/* Chart Full Width */}
      <div className={styles.panel} style={{ marginTop: '0.5rem' }}>
         <div className={styles.panelHeader} style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
               <TrendingUp size={20} color="var(--primary)" />
               <h3 className={styles.panelTitle}>Evolución de Movimientos ({chartMode})</h3>
            </div>
            
            {/* Chart Mode Toggle */}
            <div className={styles.toggleGroup}>
              <button 
                className={`${styles.toggleBtn} ${chartMode === 'KG' ? styles.activeToggle : ''}`}
                onClick={() => setChartMode('KG')}
              >
                VER KG
              </button>
              <button 
                className={`${styles.toggleBtn} ${chartMode === 'LATAS' ? styles.activeToggle : ''}`}
                onClick={() => setChartMode('LATAS')}
              >
                VER LATAS
              </button>
            </div>
         </div>
         <div className={styles.panelBody}>
            <div className={styles.chartContainer}>
            {monthlyChart.length > 0 ? (
               <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyChart} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                     <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
                     <XAxis dataKey="mes" stroke="var(--text-secondary)" tickLine={false} axisLine={false} />
                     <YAxis stroke="var(--text-secondary)" tickLine={false} axisLine={false} />
                     <Tooltip
                        contentStyle={{ backgroundColor: 'var(--bg-tertiary)', borderColor: 'var(--border-color)', color: 'var(--text-primary)', borderRadius: '8px' }}
                        itemStyle={{ color: 'var(--text-primary)' }}
                        formatter={(value) => [`${formatNum(value)} ${chartMode}`, undefined]}
                     />
                     <Legend wrapperStyle={{ paddingTop: '20px' }} />
                     {chartMode === 'KG' ? (
                       <>
                         <Bar dataKey="kg_credito" name="Créditos (KG)" fill="var(--danger)" radius={[4, 4, 0, 0]} maxBarSize={50} />
                         <Bar dataKey="kg_abono" name="Abonos (KG)" fill="var(--success)" radius={[4, 4, 0, 0]} maxBarSize={50} />
                       </>
                     ) : (
                       <>
                         <Bar dataKey="latas_credito" name="Créditos (LATAS)" fill="var(--danger)" radius={[4, 4, 0, 0]} maxBarSize={50} />
                         <Bar dataKey="latas_abono" name="Abonos (LATAS)" fill="var(--success)" radius={[4, 4, 0, 0]} maxBarSize={50} />
                       </>
                     )}
                  </BarChart>
               </ResponsiveContainer>
            ) : (
               <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)'}}>
                  No hay datos para el rango seleccionado.
               </div>
            )}
            </div>
         </div>
      </div>
      
    </div>
  );
}
