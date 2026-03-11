'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Users, Replace, FileText } from 'lucide-react';
import styles from './Sidebar.module.css';

const navItems = [
    { href: '/', label: 'Resumen General', icon: LayoutDashboard },
    { href: '/producers', label: 'Productores', icon: Users },
    { href: '/operations', label: 'Operaciones', icon: Replace },
    { href: '/reports', label: 'Reportes', icon: FileText },
];

export default function Sidebar() {
    const pathname = usePathname();

    return (
        <aside className={styles.sidebar}>
            <div className={styles.logo}>
                <Replace size={28} />
                <span>ANTICIPOS CACAO</span>
            </div>
            <nav className={styles.nav}>
                {navItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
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
        </aside>
    );
}
