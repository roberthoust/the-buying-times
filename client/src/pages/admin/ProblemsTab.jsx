// The Problem pages tab in /admin: "common problems" articles waiting for
// approval, shown exactly as they will look on the site.
import { useState } from 'react';
import { call } from './useComparisons.js';
import ProblemsArticle from '../../components/ProblemsArticle';
import { getVerdict } from '../../lib/verdicts';
import { putLiveTime } from './status.js';
import { usePutLiveState } from './usePutLive.js';
import styles from '../Admin.module.css';

const day = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '');
const nameOf = (slug) => getVerdict(slug)?.productName || slug;

export default function ProblemsTab({ problems }) {
  const { items, error, refresh } = problems;
  const [open, setOpen] = useState(null);
  const { isWaiting, refresh: refreshWaiting } = usePutLiveState();
  const refreshAll = () => Promise.all([refresh(), refreshWaiting()]);
  const pending = (items || []).filter((d) => d.status === 'pending');
  const live = (items || []).filter((d) => d.status === 'approved');

  if (open) {
    const draft = (items || []).find((d) => d.id === open);
    if (draft) return <ProblemsDraft draft={draft} onBack={() => setOpen(null)} onChanged={refreshAll} />;
  }

  return (
    <>
      <p className={styles.hint}>&ldquo;Common problems&rdquo; pages written from one published verdict. Open one to read it and publish.</p>
      {error && <p className={styles.error}>{error}</p>}
      {items && !pending.length && <p className={styles.empty}>No problem pages waiting. New ones appear here after <code>npm run problems</code>.</p>}
      <ul className={styles.rows}>
        {pending.map((d) => (
          <li key={d.id}>
            <span>
              <strong>{nameOf(d.problems.slug)} problems</strong>
              <span className={styles.reason}>{d.problems.problems.map((x) => x.heading).join(' · ')}</span>
              <span className={styles.meta}>{day(d.createdAt)} · cost ${d.cost?.totalUsd?.toFixed(2) ?? '-'}{d.issues?.length ? ` · ${d.issues.length} to fix` : ''}</span>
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
                  <strong>{nameOf(d.problems.slug)} problems</strong>
                  <span className={styles.meta}>{isWaiting('problems', d.problems.slug) ? `Approved ${day(d.approvedAt)}, goes live at the next update` : `Published ${day(d.approvedAt)}`}</span>
                </span>
                <a className={styles.secondary} style={{ textDecoration: 'none' }} href={`/problems/${d.problems.slug}`} target="_blank" rel="noopener">View</a>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function ProblemsDraft({ draft, onBack, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [reason, setReason] = useState('');
  const p = draft.problems;
  const v = getVerdict(p.slug);
  const blocked = draft.issues?.length > 0 || !v;

  const act = async (action) => {
    setBusy(true);
    setMessage(null);
    try {
      await call('/api/admin/problems', { method: 'POST', body: JSON.stringify({ id: draft.id, action, reason }) });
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
      <button type="button" className={styles.back} onClick={onBack}>← All problem pages</button>
      {blocked && (
        <div className={styles.panel}>
          <h2 className={styles.panelTitle}>Can&apos;t publish this one yet</h2>
          <ul className={styles.blockers}>
            {!v && <li>{p.slug} isn&apos;t live on the site.</li>}
            {(draft.issues || []).map((i) => <li key={i}>{i}</li>)}
          </ul>
          <p className={styles.hint}>Reject it and run <code>npm run problems</code> again to get a fresh one.</p>
        </div>
      )}
      {draft.status === 'pending' && (
        <div className={styles.actionBar} style={{ position: 'static', margin: '0 0 16px' }}>
          <button type="button" className={styles.primary} disabled={busy || blocked} onClick={() => act('approve')}>{busy ? 'Saving…' : 'Publish problems page'}</button>
          <span className={styles.spacer} />
          <span className={styles.rejectRow}>
            <input type="text" placeholder="Why reject? (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <button type="button" className={styles.quiet} disabled={busy} onClick={() => act('reject')}>Reject</button>
          </span>
        </div>
      )}
      {message && <p className={message.good ? styles.msgGood : styles.msgBad}>{message.text}</p>}
      <div className={styles.preview}>
        <ProblemsArticle p={p} v={v} />
      </div>
    </>
  );
}
