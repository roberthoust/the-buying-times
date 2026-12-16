import styles from './ScoreBadge.module.css';

const tone = { Buy: styles.buy, Consider: styles.consider, Skip: styles.skip };

export function VerdictLabel({ label, preliminary }) {
  if (!label) return null;
  return (
    <span className={`${styles.label} ${tone[label] || ''}`}>
      {label}
      {preliminary && <span className={styles.prelim}> · preliminary</span>}
    </span>
  );
}

export default function ScoreBadge({ score, label, size = 'md' }) {
  if (score === null || score === undefined) {
    return <span className={`${styles.badge} ${styles[size]} ${styles.none}`} aria-label="No score yet">–</span>;
  }
  return (
    <span className={`${styles.badge} ${styles[size]} ${tone[label] || ''}`} aria-label={`Score ${score} out of 10`}>
      <span className={styles.num}>{score.toFixed(1)}</span>
      <span className={styles.of}>/10</span>
    </span>
  );
}
