'use client';
import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { User } from 'lucide-react';
import styles from './Header.module.css';

export default function Header() {
    const pathname = usePathname();
    const [user, setUser] = useState(null);

    useEffect(() => {
        let mounted = true;
        fetch('/api/auth/session')
            .then(res => res.json())
            .then(data => {
                if (mounted && data.authenticated) setUser(data.user);
            })
            .catch(console.error);
        return () => { mounted = false; };
    }, [pathname]); // Refresh on route change maybe optional but safe

    const getTitle = () => {
        if (pathname === '/') return 'Resumen General';
        if (pathname.startsWith('/producers')) return 'Gestión de Productores';
        if (pathname.startsWith('/operations')) return 'Registro de Operaciones';
        if (pathname.startsWith('/reports')) return 'Reportes del Sistema';
        if (pathname.startsWith('/usuarios')) return 'Administración de Usuarios';
        return 'Panel de Control';
    };

    return (
        <header className={styles.header}>
            <h1 className={styles.title}>{getTitle()}</h1>
            {user && (
                <div className={styles.userInfo}>
                    <User size={16} />
                    <span>{user.name}</span>
                    <span style={{ color: 'var(--border-color)', margin: '0 4px' }}>|</span>
                    <span className={styles.userRole}>{user.role}</span>
                </div>
            )}
        </header>
    );
}
