// /admin: the editor's review page. Nothing publishes without an approval here.
// Layout: tabs (Ready for you / Live / Stopped / Research queue) with cards;
// a card opens the draft page, which leads with a "before you publish"
// checklist and one obvious action. Technical details sit under "Details".
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import styles from './Admin.module.css';
import { BUCKETS, basisLine, bucketOf, checklistFor, photoFor, statusBadge, stoppedReason, withExpertScore } from './admin/status.js';
import { editableItems } from '../lib/fixes.js';

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status, data });
  return data;
}

const money = (n) => (typeof n === 'number' ? `$${n.toFixed(2)}` : '-');
const day = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
const labelTone = (label) => ({ Buy: styles.buy, Consider: styles.consider, Skip: styles.skip }[label] || '');

function SignIn({ onSignedIn }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api('/api/admin/session', { method: 'POST', body: JSON.stringify({ password }) });
      onSignedIn();
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <form className={styles.signIn} onSubmit={submit}>
      <p className={styles.brandMark}>Buying Verdict</p>
      <h1>Editor sign-in</h1>
      <label htmlFor="pw">Password</label>
      <input id="pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <button type="submit" className={styles.primary}>Sign in</button>
      {error && <p className={styles.error}>{error}</p>}
    </form>
  );
}

function ScorePill({ score, label }) {
  if (score == null) return null;
  return <span className={`${styles.scorePill} ${labelTone(label)}`}><strong>{score}</strong> {label}</span>;
}

function Badge({ draft }) {
  const b = statusBadge(draft);
  return <span className={`${styles.badge} ${styles[`badge_${b.tone}`]}`}>{b.text}</span>;
}

function Photo({ src, alt = '' }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} /> : <span>No photo yet</span>;
}

function DraftCard({ d, onOpen }) {
  const photo = photoFor(d);
  return (
    <button type="button" className={styles.card} onClick={() => onOpen(d.id)}>
      <div className={styles.cardPhoto}><Photo src={photo} /></div>
      <div className={styles.cardBody}>
        <Badge draft={d} />
        <h3>{d.productName}</h3>
        <ScorePill score={d.gate?.score} label={d.gate?.label} />
        <p className={styles.basis}>{basisLine(d.gate)}</p>
        {d.ratingChecks?.length > 0 && (
          <p className={styles.cardCheck}>
            Check {d.ratingChecks.length === 1 ? '1 rating' : `${d.ratingChecks.length} ratings`}: {d.ratingChecks.map((r) => `${r.outlet} ${r.short}`).join(', ')}
          </p>
        )}
        <p className={styles.meta}>{d.status === 'approved' ? `Published ${day(d.approvedAt)}` : `Made ${day(d.createdAt)}`} · cost {money(d.costUsd)}</p>
      </div>
    </button>
  );
}

// ---------- Draft page ----------

// "The review shows a different score": fix that one expert score without
// the JSON editor. The text and gate are checked again on save.
function ChangeScore({ item, onSave, label = 'The review shows a different score' }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(String(item.rating.value));
  const [scale, setScale] = useState(String(item.rating.scale));
  if (!open) return <button type="button" className={styles.linkButton} onClick={() => setOpen(true)}>{label}</button>;
  const save = async (e) => {
    e.preventDefault();
    if (await onSave(Number(value), Number(scale))) setOpen(false);
  };
  return (
    <form className={styles.changeScore} onSubmit={save}>
      <span>{item.outlet} gives it</span>
      <input type="number" step="0.1" min="0" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Score" required />
      <span>out of</span>
      <input type="number" step="1" min="1" value={scale} onChange={(e) => setScale(e.target.value)} aria-label="Out of" required />
      <button type="submit" className={styles.secondary}>Save score</button>
      <button type="button" className={styles.quiet} onClick={() => setOpen(false)}>Cancel</button>
    </form>
  );
}

const sourceName = (s) => `${s.outlet} (${s.type === 'expert' ? 'review' : s.type === 'spec' ? 'specs' : 'owners'}, ${s.id})`;

// One sentence (or spec row) and the sources behind it, as a small form.
function EditForm({ editable, sources, name, onSave, onCancel }) {
  const [text, setText] = useState(editable.text || '');
  const [picked, setPicked] = useState(editable.sources || []);
  const isSpec = editable.kind === 'spec';
  const toggle = (id) => setPicked((p) => (isSpec ? [id] : p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const save = (e) => {
    e.preventDefault();
    onSave({ text, sources: picked });
  };
  return (
    <form className={styles.editItem} onSubmit={save}>
      {editable.now && <p className={styles.where}><strong>Now:</strong> {editable.now}</p>}
      <label>
        <span>{isSpec ? `Spec: ${editable.label}` : editable.label || 'Text'}</span>
        {isSpec
          ? <input value={text} onChange={(e) => setText(e.target.value)} required />
          : <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} required />}
      </label>
      <fieldset>
        <legend>{isSpec ? 'Source' : 'Sources that support it'}</legend>
        {sources.filter((s) => !isSpec || s.type !== 'owner').map((s) => (
          <label key={s.id} className={styles.sourcePick}>
            <input type={isSpec ? 'radio' : 'checkbox'} name={name} checked={picked.includes(s.id)} onChange={() => toggle(s.id)} />
            {sourceName(s)}
          </label>
        ))}
      </fieldset>
      <div className={styles.editButtons}>
        <button type="submit" className={styles.secondary}>Save</button>
        <button type="button" className={styles.quiet} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

// Every sentence and spec row of the page, each with its own Edit button.
function EditAnyPart({ verdict, onSave }) {
  const [open, setOpen] = useState(null);
  const byId = Object.fromEntries(verdict.sources.map((s) => [s.id, s]));
  const items = editableItems(verdict);
  return (
    <details className={styles.details}>
      <summary>Change any sentence or spec</summary>
      <p className={styles.hint}>Click Edit next to any line to change its wording or its sources. Everything is checked again when you save.</p>
      {[...new Set(items.map((i) => i.section))].map((section) => (
        <div key={section}>
          <h4>{section}</h4>
          <ul className={styles.editList}>
            {items.filter((i) => i.section === section).map((i) => (
              <li key={i.path}>
                {open === i.path ? (
                  <EditForm editable={i} sources={verdict.sources} name={`edit-${i.path}`} onSave={async (change) => { if (await onSave(i.path, change)) setOpen(null); }} onCancel={() => setOpen(null)} />
                ) : (
                  <>
                    <span>{i.kind === 'spec' ? <><strong>{i.label}:</strong> {i.text}</> : <>{i.label && <strong>{i.label}. </strong>}{i.text}</>} <span className={styles.where}>({i.sources.map((id) => byId[id]?.outlet || id).join(', ')})</span></span>
                    <button type="button" className={styles.linkButton} onClick={() => setOpen(i.path)}>Edit</button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </details>
  );
}

// Fixing a fact-check item without the JSON editor: apply the suggested fix
// (shown as before → after), or edit just that sentence and its sources.
function FixItem({ item, sources, onFix, onMerge }) {
  const [editing, setEditing] = useState(false);
  const byId = Object.fromEntries(sources.map((s) => [s.id, s]));
  const names = (ids) => ids.map((id) => (byId[id] ? sourceName(byId[id]) : id)).join(', ');
  const isSpec = item.editable?.kind === 'spec';
  return (
    <div className={styles.fixBox}>
      {item.merge && (
        <div className={styles.suggestion}>
          <strong>Suggested fix</strong>
          {item.merge.map((d) => (
            <p key={d.from}>{d.outlet} is listed twice, as a review ({d.to}) and as specs ({d.from}), but it is the same page. Point everything at the review:
              <span className={styles.beforeAfter}><del>{sourceName(byId[d.from] || { outlet: d.outlet, type: 'spec', id: d.from })}</del> → <ins>{sourceName(byId[d.to] || { outlet: d.outlet, type: 'expert', id: d.to })}</ins></span>
            </p>
          ))}
          <button type="button" className={styles.secondary} onClick={onMerge}>Apply suggested fix</button>
        </div>
      )}
      {item.fix && (
        <div className={styles.suggestion}>
          <strong>Suggested fix</strong>
          <p className={styles.beforeAfter}><del>{item.fix.before}</del></p>
          <p className={styles.beforeAfter}><ins>{item.fix.after}</ins> <span className={styles.where}>Sources: {names(item.fix.sources)}</span></p>
          <button type="button" className={styles.secondary} onClick={() => onFix({ suggested: true })}>Apply suggested fix</button>
        </div>
      )}
      {item.editable && !editing && <button type="button" className={styles.linkButton} onClick={() => setEditing(true)}>Edit {isSpec ? 'this spec' : 'this sentence'} yourself</button>}
      {item.editable && editing && <EditForm editable={item.editStart || item.editable} sources={sources} name={`fix-${item.index}`} onSave={async (change) => { if (await onFix(change)) setEditing(false); }} onCancel={() => setEditing(false)} />}
    </div>
  );
}

// "Can't check this score": for a paywalled review, or one that prints no
// score. The review stays listed, but its score isn't shown or counted.
const READINGS = [
  ['highly_recommends', 'Highly recommends'], ['recommends', 'Recommends'], ['recommends_with_reservations', 'Recommends with reservations'],
  ['mixed', 'Mixed'], ['does_not_recommend', 'Does not recommend'],
];

function CantCheck({ item, onDrop, label = 'I can’t check this score' }) {
  const [asking, setAsking] = useState(false);
  const [reading, setReading] = useState('recommends');
  if (!asking) return <button type="button" className={styles.linkButton} onClick={() => setAsking(true)}>{label}</button>;
  const run = async (recommendation) => { if (await onDrop(recommendation)) setAsking(false); };
  return (
    <div className={styles.cantCheck}>
      <p>If the review has no overall score you can see (members-only, or only scores for separate features), use its wording instead. It counts as an estimated score:</p>
      <div className={styles.inline}>
        <select value={reading} onChange={(e) => setReading(e.target.value)} aria-label={`How ${item.outlet}’s review sounds`}>
          {READINGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button type="button" className={styles.secondary} onClick={() => run(reading)}>Use the review’s wording</button>
      </div>
      <p>If it isn’t a real review of this product (a deals post, a roundup), don’t use its score at all. It stays in the source list but doesn’t count. Fewer than 3 scored reviews left means the draft can’t be published.</p>
      <div className={styles.inline}>
        <button type="button" className={styles.secondary} onClick={() => run(null)}>Don’t use this score</button>
        <button type="button" className={styles.quiet} onClick={() => setAsking(false)}>Cancel</button>
      </div>
    </div>
  );
}

const STANCE = { supports: 'Supports it', contradicts: 'Contradicts it', silent: 'Doesn’t say' };

// What each cited source actually says on the point, from the fact-check.
function Evidence({ items }) {
  return (
    <ul className={styles.evidence}>
      {items.map((e, n) => (
        <li key={`${e.source}-${n}`}>
          <span className={`${styles.stance} ${styles[`stance_${e.stance}`] || ''}`}>{STANCE[e.stance] || e.stance}</span>
          {e.url ? <a href={e.url} target="_blank" rel="noopener noreferrer">{e.outlet}</a> : <strong>{e.outlet}</strong>}
          {': '}{e.says}
          {e.quote && <> <q>{e.quote}</q> ({e.outlet})</>}
        </li>
      ))}
    </ul>
  );
}

function Recommendation({ item }) {
  if (item.score || !item.recommend) return null;
  const text = item.recommend === 'apply'
    ? 'Recommended: apply the suggested fix below.'
    : item.recommend === 'tick'
      ? 'Recommended: the sources support this. Tick it if the wording reads right to you.'
      : item.secondCheck
        ? `Check the review first. A second check wasn’t sure about the suggested fix: ${item.secondCheck}`
        : 'Check the review: open the source above, then edit the sentence yourself, or tick it if it’s right.';
  return <p className={styles.recommend}>{text}</p>;
}

function AutoFixed({ items }) {
  if (!items.length) return null;
  return (
    <details className={styles.fyi}>
      <summary>{items.length} {items.length === 1 ? 'sentence was' : 'sentences were'} fixed automatically (a second check agreed; nothing to tick)</summary>
      <ul className={styles.autoList}>
        {items.map((i, n) => (
          <li key={n}>
            {i.section && <span className={styles.sectionTag}>{i.section}</span>}
            <p className={styles.beforeAfter}><del>{i.before}</del></p>
            <p className={styles.beforeAfter}><ins>{i.after}</ins></p>
            <p className={styles.where}>Why: {i.text} Second check: {i.why} Sources: {i.sourceNames.join(', ')}.</p>
          </li>
        ))}
      </ul>
    </details>
  );
}

function Checklist({ items, ticks, setTick, onChangeScore, onDropScore, onFix, onMerge, sources }) {
  const blockers = items.filter((i) => i.kind === 'blocker');
  const musts = items.filter((i) => i.kind === 'must');
  const fyis = items.filter((i) => i.kind === 'fyi');
  const autos = items.filter((i) => i.kind === 'auto');
  if (!blockers.length && !musts.length && !fyis.length) {
    return <div className={`${styles.panel} ${styles.allClear}`}><strong>Nothing to check.</strong> The fact-check found no problems{autos.length ? ' left' : ''}.<AutoFixed items={autos} /></div>;
  }
  return (
    <div className={styles.panel}>
      <h2 className={styles.panelTitle}>Before you publish</h2>
      {blockers.length > 0 && (
        <ul className={styles.blockers}>
          {blockers.map((i, n) => <li key={n}>{i.text}</li>)}
        </ul>
      )}
      {musts.length > 0 && (
        <ul className={styles.musts}>
          {musts.map((i, n) => (
            // Keyed by the check item itself: after a fix the list shifts, and
            // an index key let one item's edit form keep another item's text.
            <li key={`${i.index ?? n}-${i.where || i.outlet || ''}`}>
              <label>
                <input type="checkbox" checked={Boolean(ticks[n])} onChange={(e) => setTick(n, e.target.checked)} />
                {i.rating && (
                  <span className={styles.ratingBox} aria-label={`Rating to check: ${i.rating.text}`}>
                    <small>Rating to check</small>
                    <strong>{i.rating.short}</strong>
                  </span>
                )}
                <span>
                  {i.section && <span className={styles.sectionTag}>{i.section}{i.editable?.label ? ` · ${i.editable.label}` : ''}</span>}
                  {i.editable && <span className={styles.nowText}>{i.editable.text}</span>}
                  {i.editable ? <><strong>Why it was flagged: </strong>{i.text}</> : i.text}
                  {i.link && <> <a href={i.link} target="_blank" rel="noopener noreferrer">Open the review</a></>}
                  {i.where && !i.section && <span className={styles.where}> ({i.where})</span>}
                  <em> Tick when you’ve checked it{i.rating ? ' and it matches.' : '.'}</em>
                </span>
              </label>
              {i.evidence?.length > 0 && <Evidence items={i.evidence} />}
              <Recommendation item={i} />
              {i.rating && onChangeScore && <ChangeScore item={i} onSave={(value, scale) => { setTick(n, false); return onChangeScore(i, value, scale); }} />}
              {i.score && onDropScore && <CantCheck item={i} onDrop={(r) => { setTick(n, false); return onDropScore(i, r); }} />}
              {!i.score && onFix && (i.editable || i.merge) && <FixItem item={i} sources={sources} onFix={(change) => onFix(i, change)} onMerge={onMerge} />}
            </li>
          ))}
        </ul>
      )}
      {fyis.length > 0 && (
        <details className={styles.fyi}>
          <summary>{fyis.length} {fyis.length === 1 ? 'note' : 'notes'} worth a look (not blocking)</summary>
          <ul>{fyis.map((i, n) => <li key={n}>{i.text}{i.where && <span className={styles.where}> ({i.where})</span>}</li>)}</ul>
        </details>
      )}
      <AutoFixed items={autos} />
    </div>
  );
}

function Claims({ title, items }) {
  if (!items?.length) return null;
  return (
    <>
      <h4>{title}</h4>
      <ul>{items.map((c, i) => <li key={i}>{c.text}</li>)}</ul>
    </>
  );
}

const CHECK_TEXT = { verified: 'Matches the review page', corrected: 'Corrected from the review page', unverified: 'Not confirmed: check it' };

function ExpertScores({ sources = [], checks = [], onChangeScore, onDropScore }) {
  const experts = sources.filter((s) => s.type === 'expert');
  if (!experts.length) return null;
  const checkFor = (url) => checks.find((c) => c.url === url);
  return (
    <section className={styles.section}>
      <h2>Expert scores</h2>
      <p className={styles.hint}>Half of the score comes from these. “Estimated” means the outlet printed no score, so it was read from the review’s wording.</p>
      <table className={styles.scores}>
        <thead><tr><th>Outlet</th><th>Score</th><th>Where it came from</th><th>Check</th>{onChangeScore && <th>Change</th>}</tr></thead>
        <tbody>
          {experts.map((s) => {
            const c = checkFor(s.url);
            return (
              <tr key={s.id} className={c?.status === 'unverified' ? styles.rowAlert : undefined}>
                <td><a href={s.url} target="_blank" rel="noopener noreferrer">{s.outlet}</a></td>
                <td>{s.score ? `${s.score.value}/${s.score.scale}` : '—'}</td>
                <td>{s.score?.basis === 'published' ? 'Printed by the outlet' : 'Estimated'}</td>
                <td>{c ? CHECK_TEXT[c.status] : '—'}</td>
                {onChangeScore && (
                  <td className={styles.scoreActions}>
                    {s.score && <ChangeScore item={{ outlet: s.outlet, rating: { value: s.score.value, scale: s.score.scale } }} label="Change" onSave={(value, scale) => onChangeScore({ outlet: s.outlet, link: s.url }, value, scale)} />}
                    {s.score && <CantCheck item={{ outlet: s.outlet }} label="Don’t use" onDrop={(r) => onDropScore({ outlet: s.outlet, link: s.url }, r)} />}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function DraftPage({ id, onBack, onChanged, onOpen }) {
  const [draft, setDraft] = useState(null);
  const [json, setJson] = useState('');
  const [message, setMessage] = useState(null);
  const [ticks, setTicks] = useState({});
  const [useImage, setUseImage] = useState(true);
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoPage, setPhotoPage] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const d = await api(`/api/admin/drafts?id=${encodeURIComponent(id)}`);
    setDraft(d);
    setJson(JSON.stringify(d.verdict, null, 2));
  }, [id]);

  useEffect(() => {
    load().catch((err) => setMessage({ tone: 'bad', text: err.message }));
  }, [load]);

  const act = async (body, done) => {
    setBusy(true);
    setMessage(null);
    try {
      const d = await api('/api/admin/drafts', { method: 'POST', body: JSON.stringify({ id, ...body }) });
      setDraft(d);
      setJson(JSON.stringify(d.verdict, null, 2));
      setMessage({ tone: 'good', text: done });
      setTicks({});
      onChanged();
      return true;
    } catch (err) {
      setMessage({ tone: 'bad', text: err.message });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const checklist = useMemo(() => (draft ? checklistFor(draft) : []), [draft]);
  if (!draft) return <p className={styles.hint}>{message?.text || 'Loading...'}</p>;

  const v = draft.verdict;
  const pending = draft.status === 'pending';
  const musts = checklist.filter((i) => i.kind === 'must');
  const blockers = checklist.filter((i) => i.kind === 'blocker');
  const allTicked = musts.every((_, n) => ticks[n]);
  const canApprove = pending && !blockers.length && allTicked && !busy;
  const photo = photoFor({ ...draft, hasImageCandidate: Boolean(draft.imageCandidate), image: v.image });

  const saveEdits = () => {
    let verdict;
    try {
      verdict = JSON.parse(json);
    } catch {
      setMessage({ tone: 'bad', text: 'The text has a formatting (JSON) mistake, so it wasn’t saved.' });
      return;
    }
    act({ action: 'edit', verdict }, 'Changes saved and checked again.');
  };

  const changeScore = (item, value, scale) => {
    if (!(value >= 0 && scale > 0 && value <= scale)) {
      setMessage({ tone: 'bad', text: 'The score must be between 0 and the number it is out of.' });
      return Promise.resolve(false);
    }
    const verdict = withExpertScore(v, { url: item.link, outlet: item.outlet }, value, scale);
    return act({ action: 'edit', verdict }, `${item.outlet}’s score is now ${value}/${scale}. Tick it once it matches the review.`);
  };

  const editAnyItem = (path, change) => act({ action: 'editItem', path, ...change }, 'Saved and checked again.');
  const editLivePage = async () => {
    setBusy(true);
    try {
      const d = await api('/api/admin/drafts', { method: 'POST', body: JSON.stringify({ id, action: 'editLive' }) });
      onChanged();
      onOpen(d.id);
    } catch (err) {
      setMessage({ tone: 'bad', text: err.message });
    } finally {
      setBusy(false);
    }
  };
  const fixItem = (item, change) => act({ action: 'fixItem', index: item.index, ...change }, change.suggested ? 'Suggested fix applied and checked again.' : 'Your fix is saved and checked again.');
  const mergeSources = () => act({ action: 'mergeSources' }, 'Fixed: the duplicate source now points at the review.');
  const recheck = () => act({ action: 'recheck' }, 'Re-check asked for. Your Mac runs it at its next run (or run “npm run recheck” now). This page updates then.');
  const dropScore = (item, recommendation = null) => act({ action: 'dropScore', url: item.link, outlet: item.outlet, recommendation }, recommendation
    ? `${item.outlet} now counts by its wording. The score and checks below are updated.`
    : `${item.outlet}’s score is no longer shown or counted. The score and checks below are updated.`);

  const addPhoto = (e) => {
    e.preventDefault();
    act({ action: 'photo', imageUrl: photoUrl, pageUrl: photoPage }, 'Photo added. Check it below.').then((ok) => {
      if (!ok) return;
      setPhotoUrl('');
      setPhotoPage('');
      setUseImage(true);
    });
  };

  return (
    <article className={styles.draft}>
      <button type="button" className={styles.back} onClick={onBack}>← All drafts</button>

      <header className={styles.hero}>
        <div className={styles.heroPhoto}><Photo src={photo} alt={`Photo of ${v.productName}`} /></div>
        <div>
          <Badge draft={{ ...draft, factCheckErrors: musts.length }} />
          <h1>{v.productName}</h1>
          {v.headline && <p className={styles.headline}>{v.headline}</p>}
          <ScorePill score={draft.gate?.score} label={draft.gate?.label} />
          <p className={styles.basis}>{basisLine(draft.gate)}</p>
          {draft.status === 'approved' && (
            <p className={styles.liveActions}>
              <a href={`/reviews/${v.slug}`} target="_blank" rel="noopener noreferrer">See it on the site →</a>
              <button type="button" className={styles.secondary} disabled={busy} onClick={editLivePage}>Edit the live page</button>
            </p>
          )}
          {draft.editOf && pending && <p className={styles.hint}>This is a copy of the live page. Change what you need below, then Approve to update the live page. Reject to drop the changes.</p>}
        </div>
      </header>

      {message && <p className={message.tone === 'good' ? styles.msgGood : styles.msgBad}>{message.text}</p>}

      {pending && (
        <p className={styles.recheckBar}>
          {draft.recheckRequestedAt
            ? <>Re-check asked for {new Date(draft.recheckRequestedAt).toLocaleString()}. It runs on your Mac at the next run, or with “npm run recheck”.</>
            : <>
              <button type="button" className={styles.secondary} disabled={busy} onClick={recheck}>Re-check this draft</button>
              {' '}Runs the fact-check again with the newest checks: fixes wording automatically and explains each item. About $0.15–0.25.
              {draft.recheckedAt && <> Last re-checked {new Date(draft.recheckedAt).toLocaleDateString()}{draft.recheckCostUsd != null ? ` ($${draft.recheckCostUsd.toFixed(2)})` : ''}.</>}
            </>}
        </p>
      )}

      {pending && <Checklist items={checklist} ticks={ticks} setTick={(n, on) => setTicks((t) => ({ ...t, [n]: on }))} onChangeScore={changeScore} onDropScore={dropScore} onFix={fixItem} onMerge={mergeSources} sources={v.sources} />}

      {pending && (
        <div className={styles.actionBar}>
          <button type="button" className={styles.primary} disabled={!canApprove}
            onClick={() => act({ action: 'approve', confirmFactCheck: musts.length > 0 && allTicked, useImage: Boolean(draft.imageCandidate) && useImage }, 'Published. The site updates in about 1–2 minutes.')}>
            Approve &amp; publish
          </button>
          {!canApprove && !busy && <span className={styles.hint}>{blockers.length ? 'This draft can’t be published yet (see above).' : 'Tick each item above first.'}</span>}
          <span className={styles.spacer} />
          {rejecting ? (
            <span className={styles.rejectRow}>
              <input type="text" placeholder="Why? (optional)" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason for rejecting" />
              <button type="button" className={styles.danger} disabled={busy} onClick={() => act({ action: 'reject', reason }, 'Rejected. It won’t be published.')}>Reject draft</button>
              <button type="button" className={styles.quiet} onClick={() => setRejecting(false)}>Cancel</button>
            </span>
          ) : (
            <button type="button" className={styles.quiet} onClick={() => setRejecting(true)}>Reject…</button>
          )}
        </div>
      )}

      <section className={styles.section}>
        <h2>What visitors will read</h2>
        <div className={styles.preview}>
          <p className={styles.lead}>{v.verdict.summary}</p>
          <div className={styles.twoCol}>
            <div><Claims title="Best for" items={v.verdict.bestFor} /></div>
            <div><Claims title="Skip if" items={v.verdict.skipIf} /></div>
          </div>
          <h4>What experts say</h4>
          <p>{v.experts.summary}</p>
          <h4>What owners say</h4>
          <p>{v.owners.summary}</p>
          <div className={styles.twoCol}>
            <div><Claims title="Owners like" items={v.owners.praises} /></div>
            <div><Claims title="Owners complain about" items={v.owners.complaints} /></div>
          </div>
          <Claims title="Problems over time" items={v.owners.problemsOverTime} />
        </div>
      </section>

      {pending && <EditAnyPart verdict={v} onSave={editAnyItem} />}

      <ExpertScores sources={v.sources} checks={draft.scoreChecks} onChangeScore={pending ? changeScore : null} onDropScore={pending ? dropScore : null} />

      <section className={styles.section}>
        <h2>Photo</h2>
        {draft.imageCandidate ? (
          <div className={styles.photoRow}>
            <img className={styles.photo} src={photo} alt={`Suggested photo of ${v.productName}`} />
            <div>
              <p>{draft.imageCandidate.addedBy === 'editor' ? 'The photo you added.' : 'Found on the maker’s website.'} {draft.imageCandidate.width && `${draft.imageCandidate.width}×${draft.imageCandidate.height} px.`}</p>
              <p className={styles.hint}>Check it shows this exact product. Credit: “{draft.imageCandidate.credit}”.</p>
              {pending && (
                <label className={styles.inlineCheck}>
                  <input type="checkbox" checked={useImage} onChange={(e) => setUseImage(e.target.checked)} /> Use this photo
                </label>
              )}
            </div>
          </div>
        ) : (
          <p className={styles.hint}>{draft.hasLocalImage || draft.status === 'approved' ? 'This product already has a photo on the site, and it will be kept.' : 'No photo yet.'}</p>
        )}
        {pending && (
          <form className={styles.photoForm} onSubmit={addPhoto}>
            <label htmlFor="photo-url">{draft.imageCandidate || draft.hasLocalImage ? 'Use a different photo' : 'Add a photo'}: paste the image link from the maker’s site (JPEG, PNG or WebP, at least 800px)</label>
            <div className={styles.inline}>
              <input id="photo-url" type="url" placeholder="https://www.brand.com/…/product.jpg" value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} required />
              <button type="submit" className={styles.secondary} disabled={busy}>Add photo</button>
            </div>
            <input type="url" placeholder="Page it’s on (optional)" value={photoPage} onChange={(e) => setPhotoPage(e.target.value)} aria-label="Page the photo is on" />
          </form>
        )}
      </section>

      <details className={styles.details}>
        <summary>Details (cost, sources, edit the text)</summary>
        <dl className={styles.facts}>
          <dt>Cost to make</dt><dd>{money(draft.cost?.totalUsd)}</dd>
          <dt>Made</dt><dd>{new Date(draft.createdAt).toLocaleString()}</dd>
          <dt>Draft ID</dt><dd><code>{draft.id}</code></dd>
          <dt>AI models</dt><dd>{draft.model}</dd>
        </dl>
        {draft.notes?.length > 0 && <><h4>Notes from the run</h4><ul>{draft.notes.map((n) => <li key={n}>{n}</li>)}</ul></>}
        <h4>Sources</h4>
        <ol className={styles.sources}>
          {v.sources.map((s) => (
            <li key={s.id}>{s.outlet}: <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></li>
          ))}
        </ol>
        <h4>Cost by step</h4>
        <table className={styles.table}>
          <thead><tr><th>Step</th><th>Model</th><th>Cost</th></tr></thead>
          <tbody>{(draft.cost?.entries || []).map((e, i) => <tr key={i}><td>{e.step}</td><td>{e.model}</td><td>{money(e.usd)}</td></tr>)}</tbody>
        </table>
        {pending && (
          <>
            <h4>Edit the text</h4>
            <p className={styles.hint}>For small wording fixes. Everything is checked again when you save.</p>
            <textarea className={styles.editor} value={json} onChange={(e) => setJson(e.target.value)} spellCheck={false} aria-label="Verdict text (JSON)" />
            <button type="button" className={styles.secondary} onClick={saveEdits} disabled={busy}>Save changes</button>
          </>
        )}
      </details>
    </article>
  );
}

// ---------- Research queue and stopped runs ----------

function useQueue() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      setItems((await api('/api/admin/queue')).queue);
    } catch (err) {
      setError(err.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  return { items, error, setError, load };
}

function QueueTab({ queue }) {
  const { items, error, setError, load } = queue;
  const [name, setName] = useState('');
  const [asin, setAsin] = useState('');
  const add = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api('/api/admin/queue', { method: 'POST', body: JSON.stringify({ name, asin }) });
      setName('');
      setAsin('');
      load();
    } catch (err) {
      setError(err.message);
    }
  };
  const remove = async (id) => {
    await api(`/api/admin/queue?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch((err) => setError(err.message));
    load();
  };
  const waiting = (items || []).filter((q) => q.status === 'queued' || q.status === 'running');
  return (
    <div className={styles.narrow}>
      <div className={styles.panel}>
        <h2 className={styles.panelTitle}>Add a product to research</h2>
        <p className={styles.hint}>Your Mac researches the next products on its schedule (Mondays and Thursdays) and each one becomes a draft here. About $1 per product.</p>
        <form onSubmit={add} className={styles.queueForm}>
          <input type="text" placeholder="Product name, e.g. Sony WH-1000XM5" value={name} onChange={(e) => setName(e.target.value)} aria-label="Product name" required />
          <input type="text" placeholder="Amazon code (ASIN), e.g. B09XS7JWHH" value={asin} onChange={(e) => setAsin(e.target.value)} aria-label="Amazon ASIN" required />
          <button type="submit" className={styles.primary}>Add</button>
        </form>
        <p className={styles.hint}>The ASIN is the 10 characters after /dp/ in the Amazon link.</p>
        {error && <p className={styles.error}>{error}</p>}
      </div>
      <h2 className={styles.listTitle}>Waiting ({waiting.length})</h2>
      {items && !waiting.length && <p className={styles.hint}>Nothing waiting.</p>}
      <ul className={styles.rows}>
        {waiting.map((q) => (
          <li key={q.id}>
            <span><strong>{q.name}</strong> <span className={styles.meta}>{q.status === 'running' ? 'researching now…' : 'waiting'}</span></span>
            {q.status === 'queued' && <button type="button" className={styles.quiet} onClick={() => remove(q.id)}>Remove</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function StoppedTab({ queue }) {
  const { items, error, setError, load } = queue;
  const stopped = (items || []).filter((q) => q.status === 'failed').reverse();
  const retry = async (q) => {
    setError('');
    try {
      await api(`/api/admin/queue?id=${encodeURIComponent(q.id)}`, { method: 'DELETE' });
      await api('/api/admin/queue', { method: 'POST', body: JSON.stringify({ name: q.name, asin: q.asin, ...(q.slug ? { slug: q.slug } : {}) }) });
      load();
    } catch (err) {
      setError(err.message);
    }
  };
  const clear = async (id) => {
    await api(`/api/admin/queue?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch((err) => setError(err.message));
    load();
  };
  return (
    <div className={styles.narrow}>
      <p className={styles.hint}>These products were researched but didn’t have enough reviews for a fair verdict, so the run stopped before the expensive writing steps. Nothing was published.</p>
      {error && <p className={styles.error}>{error}</p>}
      {items && !stopped.length && <p className={styles.hint}>Nothing stopped.</p>}
      <ul className={styles.rows}>
        {stopped.map((q) => (
          <li key={q.id}>
            <span>
              <strong>{q.name}</strong>
              <span className={styles.reason}>{stoppedReason(q.error)}</span>
              <span className={styles.meta}>{day(q.finishedAt)}{q.costUsd ? ` · cost ${money(q.costUsd)}` : ''}</span>
            </span>
            <span className={styles.rowActions}>
              <button type="button" className={styles.secondary} onClick={() => retry(q)}>Try again</button>
              <button type="button" className={styles.quiet} onClick={() => clear(q.id)}>Dismiss</button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- Page ----------

function Admin() {
  const [signedIn, setSignedIn] = useState(null);
  const [list, setList] = useState(null);
  const [tab, setTab] = useState('review');
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');
  const queue = useQueue();

  const refresh = useCallback(async () => {
    try {
      setList(await api('/api/admin/drafts'));
    } catch (err) {
      if (err.status === 401) setSignedIn(false);
      else setError(err.message);
    }
  }, []);

  useEffect(() => {
    api('/api/admin/session').then((d) => setSignedIn(d.signedIn)).catch(() => setSignedIn(false));
  }, []);

  useEffect(() => {
    if (signedIn) refresh();
  }, [signedIn, refresh]);

  const signOut = async () => {
    await api('/api/admin/session', { method: 'DELETE' }).catch(() => {});
    setSignedIn(false);
    setList(null);
    setSelected(null);
  };

  const drafts = list?.drafts || [];
  const counts = {
    review: drafts.filter((d) => bucketOf(d) === 'review').length,
    live: drafts.filter((d) => bucketOf(d) === 'live').length,
    stopped: (queue.items || []).filter((q) => q.status === 'failed').length,
    queue: (queue.items || []).filter((q) => q.status === 'queued' || q.status === 'running').length,
  };
  const shown = drafts.filter((d) => bucketOf(d) === tab);

  return (
    <main className={styles.page}>
      <Helmet>
        <title>Editor | Buying Verdict</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      {signedIn === null && <p className={styles.hint}>Loading...</p>}
      {signedIn === false && <SignIn onSignedIn={() => setSignedIn(true)} />}
      {signedIn && (
        <>
          <header className={styles.topBar}>
            <div>
              <p className={styles.brandMark}>Buying Verdict</p>
              <h1 className={styles.title}>Editor</h1>
            </div>
            <button type="button" className={styles.quiet} onClick={signOut}>Sign out</button>
          </header>
          {error && <p className={styles.error}>{error}</p>}

          {selected ? (
            <DraftPage key={selected} id={selected} onBack={() => setSelected(null)} onChanged={refresh} onOpen={setSelected} />
          ) : (
            <>
              <nav className={styles.tabs} aria-label="Sections">
                {BUCKETS.map((b) => (
                  <button key={b.key} type="button" className={tab === b.key ? styles.tabOn : styles.tab} onClick={() => setTab(b.key)} aria-current={tab === b.key ? 'page' : undefined}>
                    {b.label} <span className={styles.count}>{counts[b.key]}</span>
                  </button>
                ))}
              </nav>

              {(tab === 'review' || tab === 'live') && (
                <>
                  {tab === 'review' && <p className={styles.hint}>Drafts waiting for your decision. Open one to check it and publish.</p>}
                  {list && !shown.length && <p className={styles.empty}>{tab === 'review' ? 'Nothing waiting for you. New drafts appear here after a research run.' : 'Nothing published from here yet.'}</p>}
                  <div className={styles.grid}>{shown.map((d) => <DraftCard key={d.id} d={d} onOpen={setSelected} />)}</div>
                  {tab === 'live' && list?.linkReport && (
                    <p className={styles.hint}>
                      Link check ({day(list.linkReport.checkedAt)}): {list.linkReport.linksChecked} source links, {list.linkReport.broken.length ? `${list.linkReport.broken.length} broken` : 'none broken'}.
                    </p>
                  )}
                </>
              )}
              {tab === 'stopped' && <StoppedTab queue={queue} />}
              {tab === 'queue' && <QueueTab queue={queue} />}
            </>
          )}
        </>
      )}
    </main>
  );
}

export default Admin;
