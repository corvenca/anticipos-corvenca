'use client';

import { usePathname } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import Header from '@/components/Header';
import styles from './layout.module.css';

export default function ClientLayout({ children }) {
    const pathname = usePathname();
    const isLogin = pathname === '/login';

    return (
        <div className={styles.container}>
            {!isLogin && <Sidebar />}
            <div className={isLogin ? styles.mainLoginWrapper : styles.mainWrapper}>
                {!isLogin && <Header />}
                <main className={styles.content}>
                    {children}
                </main>
            </div>
        </div>
    );
}
