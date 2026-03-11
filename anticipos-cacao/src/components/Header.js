'use client';
import { usePathname } from 'next/navigation';
import styles from './Header.module.css';

export default function Header() {
    const pathname = usePathname();

    const getTitle = () => {
        if (pathname === '/') return 'Resumen General';
        if (pathname.startsWith('/producers')) return 'Gestión de Productores';
        if (pathname.startsWith('/operations')) return 'Registro de Operaciones';
        if (pathname.startsWith('/reports')) return 'Reportes del Sistema';
        return 'Panel de Control';
    };

    return (
        <header className={styles.header}>
            <h1 className={styles.title}>{getTitle()}</h1>
        </header>
    );
}
