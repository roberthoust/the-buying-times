// "On hold" on a verdict draft or problems page: the reason with a Release
// button, or a small form to put it on hold.
import { useState } from 'react';
import styles from '../Admin.module.css';

export function OnHold({ hold, busy, onRelease }) {
  return (
    <div className={`${styles.panel} ${styles.stoppedBox}`} role="note">
      <strong>On hold. It can’t be published until you release it.</strong>
      <p>{hold.reason}</p>
      <p className={styles.hint}>Since {new Date(hold.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}. Releasing it doesn’t publish it, unless you had already approved it: then it goes live at the next update.</p>
      <button type="button" className={styles.secondary} disabled={busy} onClick={onRelease}>Release hold</button>
    </div>
  );
}

export function PutOnHold({ busy, onHold }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  if (!open) return <button type="button" className={styles.quiet} onClick={() => setOpen(true)}>Put on hold…</button>;
  return (
    <span className={styles.rejectRow}>
      <input type="text" placeholder="Why is it on hold?" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason for the hold" />
      <button type="button" className={styles.secondary} disabled={busy || !reason.trim()} onClick={() => onHold(reason)}>Put on hold</button>
      <button type="button" className={styles.quiet} onClick={() => setOpen(false)}>Cancel</button>
    </span>
  );
}
