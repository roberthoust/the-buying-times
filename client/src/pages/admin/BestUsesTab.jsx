// The Best-for pages tab in /admin: the AI's ranking of how well each
// reviewed product fits each use, for one product type. Approve or reject it
// as a whole; there is no reordering: the order comes from the ratings.
import { useState } from 'react';
import { call } from './useComparisons.js';
import { putLiveTime } from './status.js';
import { usePutLiveState } from './usePutLive.js';
import { ratedFor, MIN_USE_PICKS } from '../../lib/bestUse';
import { FIT_LABELS, MIN_PICK_FIT } from '../../lib/useFitSchema';
import { getAllVerdicts } from '../../lib/verdicts';
import mapping from '../../data/finder.json';
import styles from '../Admin.module.css';

const day = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '');

export default function BestUsesTab({ rankings }) {
  const { items, error, refresh } = rankings;
  const [open, setOpen] = useState(null);
  const { isWaiting, refresh: refreshWaiting } = usePutLiveState();
  const refreshAll = () => Promise.all([refresh(), refreshWaiting()]);
  const pending = (items || []).filter((d) => d.status === 'pending');
  const live = (items || []).filter((d) => d.status === 'approved');

  if (open) {
    const draft = (items || []).find((d) => d.id === open);
    if (draft) return <RankingDraft draft={draft} onBack={() => setOpen(null)} onChanged={refreshAll} />;
  }

  const row = (d, meta) => (
    <li key={d.id}>
      <span>
        <strong>{d.useFit.type}: {Object.keys(d.useFit.verdicts).length} products × {Object.keys(d.useFit.uses).length} uses</strong>
        <span className={styles.meta}>{meta}</span>
      </span>
      <button type="button" className={styles.secondary} onClick={() => setOpen(d.id)}>Open</button>
    </li>
  );

  return (
    <>
      <p className={styles.hint}>How well each product we&apos;ve reviewed fits each use, rated by AI from the research in its verdict. It sets the order of the &ldquo;Best … for …&rdquo; rankings and the product finder. Approve or reject each one as a whole.</p>
      {error && <p className={styles.error}>{error}</p>}
      {items && !pending.length && <p className={styles.empty}>No rankings waiting. New ones appear here after <code>npm run best-uses -- --all</code>.</p>}
      <ul className={styles.rows}>
        {pending.map((d) => row(d, `${day(d.createdAt)} · cost $${d.cost?.totalUsd?.toFixed(2) ?? '-'}${d.issues?.length ? ` · ${d.issues.length} to fix` : ''}`))}
      </ul>
      {live.length > 0 && (
        <>
          <h2 className={styles.panelTitle} style={{ marginTop: 24 }}>Published</h2>
          <ul className={styles.rows}>
            {live.map((d) => row(d, isWaiting('usefit', d.useFit.type) ? `Approved ${day(d.approvedAt)}, goes live at the next update` : `Published ${day(d.approvedAt)}`))}
          </ul>
        </>
      )}
    </>
  );
}

function RankingDraft({ draft, onBack, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [reason, setReason] = useState('');
  const f = draft.useFit;
  const uses = mapping[f.type]?.uses || [];
  const ownPages = mapping[f.type]?.usePages === true;
  const verdicts = getAllVerdicts();
  const blocked = draft.issues?.length > 0;

  const act = async (action) => {
    setBusy(true);
    setMessage(null);
    try {
      await call('/api/admin/best-uses', { method: 'POST', body: JSON.stringify({ id: draft.id, action, reason }) });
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
      <button type="button" className={styles.back} onClick={onBack}>← All rankings</button>
      <h2 className={styles.panelTitle}>{f.type}: how well each product fits each use</h2>
      <p className={styles.hint}>Rated 1 to 5 by AI from the research in each verdict, written {day(draft.createdAt)} for ${draft.cost?.totalUsd?.toFixed(2) ?? '-'}. Picks are the products rated {MIN_PICK_FIT} or more, ranked by rating, then overall score. {ownPages ? <>A use gets its own page once it has {MIN_USE_PICKS} picks.</> : <>A use is shown as a section on <code>/best/{f.type}</code> once it has {MIN_USE_PICKS} picks; this product type has no separate use pages.</>}</p>
      {blocked && (
        <div className={styles.panel}>
          <h2 className={styles.panelTitle}>Can&apos;t publish this one yet</h2>
          <ul className={styles.blockers}>{draft.issues.map((i) => <li key={i}>{i}</li>)}</ul>
          <p className={styles.hint}>Reject it and run <code>npm run best-uses -- {f.type}</code> again to get a fresh one.</p>
        </div>
      )}
      {draft.status === 'pending' && (
        <div className={styles.actionBar} style={{ position: 'static', margin: '0 0 16px' }}>
          <button type="button" className={styles.primary} disabled={busy || blocked} onClick={() => act('approve')}>{busy ? 'Saving…' : 'Approve this ranking'}</button>
          <span className={styles.spacer} />
          <span className={styles.rejectRow}>
            <input type="text" placeholder="Why reject? (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <button type="button" className={styles.quiet} disabled={busy} onClick={() => act('reject')}>Reject</button>
          </span>
        </div>
      )}
      {message && <p className={message.good ? styles.msgGood : styles.msgBad}>{message.text}</p>}
      {uses.map((u) => {
        const rated = ratedFor([f], verdicts, f.type, u.id);
        const picks = rated.filter((r) => r.fit >= MIN_PICK_FIT).length;
        return (
          <div key={u.id} className={styles.panel}>
            <h3 className={styles.panelTitle}>{u.label} <span className={styles.meta}>· {picks} {picks === 1 ? 'pick' : 'picks'}{picks < MIN_USE_PICKS ? '' : ownPages ? ', gets a page' : `, shown on /best/${f.type}`}</span></h3>
            <ol>
              {rated.map((r) => (
                <li key={r.slug} style={{ marginBottom: 10, opacity: r.fit >= MIN_PICK_FIT ? 1 : 0.65 }}>
                  <strong>{r.v.productName}</strong> · {FIT_LABELS[r.fit]} ({r.fit}/5) · overall {r.v.computed.score}
                  <ul>
                    {r.reasons.map((x) => <li key={x.text}>{x.text} <span className={styles.meta}>[{x.sources.join(', ')}]</span></li>)}
                    <li><em>Weak spot:</em> {r.weakSpot.text} <span className={styles.meta}>[{r.weakSpot.sources.join(', ')}]</span></li>
                  </ul>
                </li>
              ))}
            </ol>
          </div>
        );
      })}
    </>
  );
}
