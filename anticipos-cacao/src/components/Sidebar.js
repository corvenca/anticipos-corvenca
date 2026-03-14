'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LayoutDashboard, Users, Replace, FileText, UserCog, LogOut } from 'lucide-react';
import styles from './Sidebar.module.css';

const navItems = [
    { href: '/dashboard', label: 'Resumen General', icon: LayoutDashboard },
    { href: '/producers', label: 'Productores', icon: Users },
    { href: '/operations', label: 'Operaciones', icon: Replace },
    { href: '/reports', label: 'Reportes', icon: FileText },
    { href: '/usuarios', label: 'Usuarios', icon: UserCog },
];

export default function Sidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const [user, setUser] = useState(null);

    useEffect(() => {
        fetch('/api/auth/session')
            .then(res => res.json())
            .then(data => {
                if (data.authenticated) setUser(data.user);
            })
            .catch(console.error);
    }, []);

    const handleLogout = async () => {
        await fetch('/api/auth/logout', { method: 'POST' });
        router.push('/login');
        router.refresh();
    };

    const visibleNavItems = navItems.filter(item => {
        if (item.href === '/usuarios' && user?.role !== 'ADMIN') return false;
        return true;
    });

    return (
        <aside className={styles.sidebar}>
            <div className={styles.logo}>
                <Replace size={28} />
                <span>ANTICIPOS CACAO</span>
            </div>
            <nav className={styles.nav}>
                {visibleNavItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = pathname === item.href || pathname.startsWith(item.href);
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={`${styles.navItem} ${isActive ? styles.active : ''}`}
                        >
                            <Icon size={20} />
                            {item.label}
                        </Link>
                    );
                })}
            </nav>
            <div className={styles.userSection}>
                {user && (
                    <div className={styles.userInfo}>
                        <span className={styles.userName}>{user.name}</span>
                        <span className={styles.userRole}>{user.role}</span>
                    </div>
                )}
                <button className={styles.logoutBtn} onClick={handleLogout}>
                    <LogOut size={18} /> CERRAR SESIÓN
                </button>
            </div>
        </aside>
    );
}
