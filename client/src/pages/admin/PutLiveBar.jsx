// The bar at the top of /admin: what is approved but not on the site yet,
// and a button to put it all live now (one deploy).
import { useState } from 'react';
import { brokenPage, putLiveSummary, putLiveTime } from './status.js';
import styles from '../Admin.module.css';

export default function PutLiveBar({ state, onDone }) {
  const { waiting, held, last, error, busy, putLive, store } = state;
  const [message, setMessage] = useState(null);
  if (store === 'local') return null;

  const go = async () => {
    setMessage(null);
    const result = await putLive();
    if (!result) return;
    setMessage(result.committed ? 'Done. The site updates in about 2 minutes.' : result.held?.length ? 'Nothing new to put live: what is approved is on hold.' : 'Nothing new to put live.');
    await onDone?.();
  };

  return (
    <div className={styles.putLiveBar} role="status">
      {waiting.length ? (
        <>
          <span>
            <strong>{putLiveSummary(waiting)} approved, not on the site yet.</strong>{' '}
            {waiting.map((w) => w.slug).filter((s, i, all) => all.indexOf(s) === i).join(', ')}. They go live together at the next update, daily around {putLiveTime()}.
          </span>
          <button type="button" className={styles.primary} disabled={busy} onClick={go}>{busy ? 'Putting live…' : 'Put live now'}</button>
        </>
      ) : (
        !held.length && <span className={styles.meta}>
          Everything you approved is live.{last?.committed ? ` Last update ${new Date(last.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.` : ''}
        </span>
      )}
      {held.filter((h) => h.hold).map((h) => (
        <div key={`${h.kind}:${h.slug}`} className={styles.putLiveHeld}><strong>On hold: {brokenPage(h).label}.</strong> {h.hold} It’s approved, but it won’t go live until you open it and release the hold.</div>
      ))}
      {held.filter((h) => h.breaks).map((h) => (
        <div key={h.slug} className={styles.putLiveHeld}>
          <strong>On hold: {h.slug}.</strong> These live pages cite sources its new version doesn’t have. Rewrite and approve them, and they all go live together:
          <ul>{h.breaks.map((b) => <li key={`${b.kind}:${b.slug}`}>{brokenPage(b).label}: <code>{brokenPage(b).command}</code></li>)}</ul>
        </div>
      ))}
      {message && <span className={styles.msgGood}>{message}</span>}
      {error && <span className={styles.error}>{error}</span>}
    </div>
  );
}
