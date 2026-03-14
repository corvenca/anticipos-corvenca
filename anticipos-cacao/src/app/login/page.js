'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogIn, Loader2 } from 'lucide-react';
import styles from './page.module.css';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    
    if (!username || !password) {
      setError('Por favor completa todos los campos.');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Error al autenticar');
      }

      // Login successful, Next.js middleware will now allow access
      router.push('/productores');
      router.refresh(); // Force reload to ensure middleware & layout catches new state

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.loginContainer}>
      <form onSubmit={handleLogin} className={styles.loginBox}>
        <div className={styles.header}>
          <h1>Corporación Venezolana de Cacao</h1>
          <p>Ingresa tus credenciales para continuar</p>
        </div>

        {error && <div className={styles.errorAlert}>{error}</div>}

        <div className={styles.formGroup}>
          <label htmlFor="username">Usuario</label>
          <input
            id="username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Ej. admin"
            autoComplete="username"
            disabled={loading}
          />
        </div>

        <div className={styles.formGroup}>
          <label htmlFor="password">Contraseña</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="current-password"
            disabled={loading}
          />
        </div>

        <button type="submit" className={styles.btnSubmit} disabled={loading}>
          {loading ? <Loader2 className="animate-spin" size={20} /> : <LogIn size={20} />}
          <span>{loading ? 'Verificando...' : 'INGRESAR'}</span>
        </button>
      </form>
    </div>
  );
}
