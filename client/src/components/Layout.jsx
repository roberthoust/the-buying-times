import styles from './Layout.module.css';

function Layout({ children }) {
  return (
    <div className={styles.layout}>
      <aside className={`${styles.sidebar} ${styles.left}`}>
        <div className={styles.ad}>Left Ad</div>
      </aside>

      <main className={styles.main}>
        {children}
      </main>

      <aside className={`${styles.sidebar} ${styles.right}`}>
        <div className={styles.ad}>Right Ad</div>
      </aside>
    </div>
  );
}

export default Layout;