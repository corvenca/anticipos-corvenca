import './globals.css';
import Sidebar from '@/components/Sidebar';
import Header from '@/components/Header';
import styles from './layout.module.css';

export const metadata = {
  title: 'Anticipos Cacao',
  description: 'Sistema de control de anticipos para productores de cacao',
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>
        <Sidebar />
        <Header />
        <main className={styles.main}>
          {children}
        </main>
      </body>
    </html>
  );
}
