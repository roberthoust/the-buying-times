// The Comparisons tab in /admin: "X vs Y" articles waiting for approval,
// shown exactly as they will look on the site.
import { useState } from 'react';
import { call } from './useComparisons.js';
import ComparisonArticle from '../../components/ComparisonArticle';
import { getVerdict } from '../../lib/verdicts';
import { putLiveTime } from './status.js';
import { usePutLiveState } from './usePutLive.js';
import styles from '../Admin.module.css';

const day = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '');
const nameOf = (slug) => getVerdict(slug)?.productName || slug;

export default function ComparisonsTab({ comparisons }) {
  const { items, error, refresh } = comparisons;
  const [open, setOpen] = useState(null);
  const { isWaiting, refresh: refreshWaiting } = usePutLiveState();
  const refreshAll = () => Promise.all([refresh(), refreshWaiting()]);
  const pending = (items || []).filter((d) => d.status === 'pending');
  const live = (items || []).filter((d) => d.status === 'approved');

  if (open) {
    const draft = (items || []).find((d) => d.id === open);
    if (draft) return <ComparisonDraft draft={draft} onBack={() => setOpen(null)} onChanged={refreshAll} />;
  }

  return (
    <>
      <p className={styles.hint}>Head-to-head articles written from two published verdicts. Open one to read it and publish.</p>
      {error && <p className={styles.error}>{error}</p>}
      {items && !pending.length && <p className={styles.empty}>No comparisons waiting. New ones appear here after <code>npm run compare</code>.</p>}
      <ul className={styles.rows}>
        {pending.map((d) => (
          <li key={d.id}>
            <span>
              <strong>{nameOf(d.comparison.a)} vs {nameOf(d.comparison.b)}</strong>
              <span className={styles.reason}>{d.comparison.winner === 'depends' ? 'Verdict: it depends on the buyer' : `Pick: ${nameOf(d.comparison[d.comparison.winner])}`}</span>
              <span className={styles.meta}>{day(d.createdAt)} · cost ${d.cost?.totalUsd?.toFixed(2) ?? '-'}{d.problems?.length ? ` · ${d.problems.length} to fix` : ''}</span>
            </span>
            <button type="button" className={styles.secondary} onClick={() => setOpen(d.id)}>Open</button>
          </li>
        ))}
      </ul>
      {live.length > 0 && (
        <>
          <h2 className={styles.panelTitle} style={{ marginTop: 24 }}>Published</h2>
          <ul className={styles.rows}>
            {live.map((d) => (
              <li key={d.id}>
                <span>
                  <strong>{nameOf(d.comparison.a)} vs {nameOf(d.comparison.b)}</strong>
                  <span className={styles.meta}>{isWaiting('comparison', d.comparison.slug) ? `Approved ${day(d.approvedAt)}, goes live at the next update` : `Published ${day(d.approvedAt)}`}</span>
                </span>
                <a className={styles.secondary} style={{ textDecoration: 'none' }} href={`/compare/${d.comparison.slug}`} target="_blank" rel="noopener">View</a>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function ComparisonDraft({ draft, onBack, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [reason, setReason] = useState('');
  const c = draft.comparison;
  const verdicts = { [c.a]: getVerdict(c.a), [c.b]: getVerdict(c.b) };
  const blocked = draft.problems?.length > 0 || !verdicts[c.a] || !verdicts[c.b];

  const act = async (action) => {
    setBusy(true);
    setMessage(null);
    try {
      await call('/api/admin/comparisons', { method: 'POST', body: JSON.stringify({ id: draft.id, action, reason }) });
      setMessage({ good: true, text: action === 'approve' ? `Approved. It goes live at the next update (daily around ${putLiveTime()}), or press “Put live now” at the top.` : 'Rejected.' });
      await onChanged();
    } catch (err) {
      setMessage({ good: false, text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className={styles.back} onClick={onBack}>← All comparisons</button>
      {blocked && (
        <div className={styles.panel}>
          <h2 className={styles.panelTitle}>Can&apos;t publish this one yet</h2>
          <ul className={styles.blockers}>
            {!verdicts[c.a] && <li>{c.a} isn&apos;t live on the site.</li>}
            {!verdicts[c.b] && <li>{c.b} isn&apos;t live on the site.</li>}
            {(draft.problems || []).map((p) => <li key={p}>{p}</li>)}
          </ul>
          <p className={styles.hint}>Reject it and run <code>npm run compare</code> again to get a fresh one.</p>
        </div>
      )}
      {draft.status === 'pending' && (
        <div className={styles.actionBar} style={{ position: 'static', margin: '0 0 16px' }}>
          <button type="button" className={styles.primary} disabled={busy || blocked} onClick={() => act('approve')}>{busy ? 'Saving…' : 'Publish comparison'}</button>
          <span className={styles.spacer} />
          <span className={styles.rejectRow}>
            <input type="text" placeholder="Why reject? (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <button type="button" className={styles.quiet} disabled={busy} onClick={() => act('reject')}>Reject</button>
          </span>
        </div>
      )}
      {message && <p className={message.good ? styles.msgGood : styles.msgBad}>{message.text}</p>}
      <div className={styles.preview}>
        <ComparisonArticle c={c} verdicts={verdicts} />
      </div>
    </>
  );
}
