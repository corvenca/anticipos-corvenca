'use client';
import { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import styles from './page.module.css';

export default function Dashboard() {
  const [data, setData] = useState({ debtors: [], monthlyData: [], thisMonthAdvances: 0 });

  useEffect(() => {
    fetch('/api/reports')
      .then(res => res.json())
      .then(d => {
        if (!d.error) setData(d);
      })
      .catch(err => console.error(err));
  }, []);

  return (
    <div className={styles.container}>
      <div className={styles.row}>
        <div className={styles.col}>
          <div className={styles.card}>
            <div className={styles.cardTitle}>Total Adelantos del Mes</div>
            <div>
              <div className={styles.statValue}>${parseFloat(data.thisMonthAdvances || 0).toFixed(2)}</div>
              <div className={styles.statSubtitle}>Adelantos otorgados (Créditos) este mes</div>
            </div>
          </div>
        </div>
        <div className={styles.col}>
          <div className={styles.card}>
            <div className={styles.cardTitle}>Productores con Deuda (Top 5)</div>
            <div className={styles.tableContainer}>
              {data.debtors.slice(0, 5).map(debtor => (
                <div key={debtor.codigo} className={styles.debtRow}>
                  <div>
                    <div className={styles.debtName}>{debtor.nombre}</div>
                    <div className={styles.debtLabel}>{debtor.codigo}</div>
                  </div>
                  <div>
                    {debtor.kg_pendientes > 0 && <div className={styles.debtAmount}>{debtor.kg_pendientes.toFixed(2)} KG</div>}
                    {debtor.latas_pendientes > 0 && <div className={styles.debtAmount}>{debtor.latas_pendientes.toFixed(2)} Latas</div>}
                  </div>
                </div>
              ))}
              {data.debtors.length === 0 && (
                <div style={{ color: 'var(--text-secondary)', padding: '1rem 0' }}>No hay productores con deudas pendientes.</div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className={styles.row}>
        <div className={styles.card} style={{ flex: '1 1 100%' }}>
          <div className={styles.cardTitle}>Movimientos por Mes</div>
          <div style={{ width: '100%', height: 350 }}>
            {data.monthlyData.length > 0 ? (
              <ResponsiveContainer>
                <BarChart data={data.monthlyData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                  <XAxis dataKey="mes" stroke="var(--text-secondary)" />
                  <YAxis stroke="var(--text-secondary)" />
                  <Tooltip
                    contentStyle={{ backgroundColor: 'var(--bg-tertiary)', borderColor: 'var(--border-color)', color: 'var(--text-primary)' }}
                  />
                  <Legend />
                  <Bar dataKey="total_creditos" name="Créditos ($)" fill="var(--danger)" />
                  <Bar dataKey="total_abonos" name="Abonos ($)" fill="var(--success)" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', color: 'var(--text-secondary)' }}>
                No hay datos para mostrar en el gráfico
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
