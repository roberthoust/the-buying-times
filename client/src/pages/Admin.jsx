// /admin: the review page. Nothing publishes without an approval here.
// Layout: tabs (Ready for you / Live / Stopped / Research queue / Comparisons / Problem pages) with cards;
// a card opens the draft page, which leads with a "before you publish"
// checklist and one obvious action. Technical details sit under "Details".
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import styles from './Admin.module.css';
import { BUCKETS, basisLine, brokenPage, bucketOf, photoFor, putLiveTime, statusBadge, stoppedReason, tasksFor, withExpertScore } from './admin/status.js';
import { editableItems } from '../lib/fixes.js';
import { OnHold, PutOnHold } from './admin/HoldBox.jsx';
import ComparisonsTab from './admin/ComparisonsTab.jsx';
import { useComparisons } from './admin/useComparisons.js';
import ProblemsTab from './admin/ProblemsTab.jsx';
import { useProblems } from './admin/useProblems.js';
import { useBestUses } from './admin/useBestUses.js';
import BestUsesTab from './admin/BestUsesTab';
import { PutLiveContext, usePutLive, usePutLiveState } from './admin/usePutLive.js';
import PutLiveBar from './admin/PutLiveBar';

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
  const { isWaiting, isHeld } = usePutLiveState();
  const slug = draft.slug || draft.verdict?.slug;
  const b = statusBadge(draft, { waiting: isWaiting('verdict', slug), held: isHeld('verdict', slug) });
  return <span className={`${styles.badge} ${styles[`badge_${b.tone}`]}`}>{b.text}</span>;
}

function Photo({ src, alt = '' }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} /> : <span>No photo yet</span>;
}

// Opens the product on Amazon to confirm the ASIN is the right
// product. No affiliate tag: visits from /admin shouldn't count as clicks.
const VALID_ASIN = /^[A-Z0-9]{10}$/;
function AmazonCheck({ asin, children = 'Open on Amazon' }) {
  const code = (asin || '').trim().toUpperCase();
  if (!VALID_ASIN.test(code)) return null;
  return <a className={styles.amazonCheck} href={`https://www.amazon.com/dp/${code}`} target="_blank" rel="noopener noreferrer nofollow">{children} ↗</a>;
}

function DraftCard({ d, onOpen }) {
  const photo = photoFor(d);
  const { isWaiting } = usePutLiveState();
  const approved = isWaiting('verdict', d.slug) ? 'Approved' : 'Published';
  return (
    <button type="button" className={styles.card} onClick={() => onOpen(d.id)}>
      <div className={styles.cardPhoto}><Photo src={photo} /></div>
      <div className={styles.cardBody}>
        <Badge draft={d} />
        <h3>{d.productName}</h3>
        <ScorePill score={d.gate?.score} label={d.gate?.label} />
        <p className={styles.basis}>{basisLine(d.gate)}</p>
        {d.hold && <p className={styles.cardCheck}>{d.hold.reason}</p>}
        {d.ratingChecks?.length > 0 && !d.hold && (
          <p className={styles.cardCheck}>
            Check {d.ratingChecks.length === 1 ? '1 rating' : `${d.ratingChecks.length} ratings`}: {d.ratingChecks.map((r) => `${r.outlet} ${r.short}`).join(', ')}
          </p>
        )}
        <p className={styles.meta}>{d.status === 'approved' ? `${approved} ${day(d.approvedAt)}` : `Made ${day(d.createdAt)}`} · cost {money(d.costUsd)}</p>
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

// One decision on the draft page: a plain question, the recommended choice
// already picked with a one-line reason, and the evidence folded under "Why?".
function Task({ task, value, onChange }) {
  const name = `task-${task.key}`;
  return (
    <li className={styles.task}>
      <p className={styles.taskTitle}>{task.title}</p>
      {task.sentence && <p className={styles.nowText}>{task.sentence}</p>}
      <p className={styles.taskReason}>{task.reason}</p>
      <div className={styles.choices} role="radiogroup" aria-label={task.title}>
        {task.options.map((o) => (
          <label key={o.value} className={styles.choice}>
            <input type="radio" name={name} checked={value.choice === o.value} onChange={() => onChange({ ...value, choice: o.value })} />
            {' '}{o.label}
            {o.value === task.recommended && <span className={styles.recTag}>Recommended</span>}
            {o.detail && <span className={styles.choiceDetail}>{o.detail}</span>}
            {o.needsReading && value.choice === o.value && (
              <select value={value.recommendation} onChange={(e) => onChange({ ...value, recommendation: e.target.value })} aria-label="How the review sounds">
                {READINGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            )}
          </label>
        ))}
      </div>
      <p className={styles.recReason}>{task.recommendReason}</p>
      <details className={styles.why}>
        <summary>Why?</summary>
        <p>{task.why}</p>
        {task.link && <p><a href={task.link} target="_blank" rel="noopener noreferrer">Open the review</a></p>}
        {task.evidence?.length > 0 && <Evidence items={task.evidence} />}
      </details>
    </li>
  );
}

// Everything the checks already handled, in one folded line.
function Handled({ handled }) {
  if (!handled.count) return null;
  const parts = [
    handled.auto.length && `${handled.auto.length} fixed`,
    handled.removed.length && `${handled.removed.length} removed because no source confirms them`,
    handled.notes.length && `${handled.notes.length} ${handled.notes.length === 1 ? 'note' : 'notes'}`,
  ].filter(Boolean);
  return (
    <details className={styles.handled}>
      <summary>✓ {handled.count} {handled.count === 1 ? 'thing was' : 'things were'} checked and handled automatically ({parts.join(', ')}). Show</summary>
      {handled.auto.length > 0 && <h4>Fixed</h4>}
      <ul className={styles.autoList}>
        {handled.auto.map((i, n) => (
          <li key={`a${n}`}>
            {i.section && <span className={styles.sectionTag}>{i.section}</span>}
            {i.before === i.after
              ? <p>{i.after} <span className={styles.where}>(same wording; now credited to {i.sourceNames.join(', ')})</span></p>
              : <>
                <p className={styles.beforeAfter}><del>{i.before}</del></p>
                <p className={styles.beforeAfter}><ins>{i.after}</ins></p>
              </>}
            <p className={styles.where}>Why: {i.text} Second check: {i.why}</p>
          </li>
        ))}
      </ul>
      {handled.removed.length > 0 && <h4>Removed: couldn’t confirm</h4>}
      <ul className={styles.autoList}>
        {handled.removed.map((i, n) => (
          <li key={`r${n}`}>
            {i.section && <span className={styles.sectionTag}>{i.section}{i.label ? ` · ${i.label}` : ''}</span>}
            {i.before && <p className={styles.beforeAfter}><del>{i.before}</del></p>}
            <p className={styles.where}>Why: {i.why}</p>
          </li>
        ))}
      </ul>
      {handled.notes.length > 0 && <h4>Notes</h4>}
      <ul>{handled.notes.map((t, n) => <li key={`n${n}`}>{t}</li>)}</ul>
    </details>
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

// Shrinks the picked photo to at most 2000px and turns it into a JPEG
// on white, so it uploads quickly (the server checks it again).
async function fileToJpeg(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.9);
}

function DraftPage({ id, onBack, onChanged, onOpen }) {
  const [draft, setDraft] = useState(null);
  const [json, setJson] = useState('');
  const [message, setMessage] = useState(null);
  const [choices, setChoices] = useState({});
  const [useImage, setUseImage] = useState(true);
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoPage, setPhotoPage] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const waitingState = usePutLiveState();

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
      setChoices({});
      onChanged();
      return true;
    } catch (err) {
      setMessage({ tone: 'bad', text: err.message });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const todo = useMemo(() => (draft ? tasksFor(draft) : null), [draft]);
  if (!draft) return <p className={styles.hint}>{message?.text || 'Loading...'}</p>;

  const v = draft.verdict;
  const pending = draft.status === 'pending';
  // Each task starts on its recommended choice; only the ones that look wrong need changing.
  const choiceFor = (t) => choices[t.key] || { choice: t.recommended, recommendation: 'recommends' };
  const { isWaiting, refresh: refreshWaiting } = waitingState;
  const setHold = async (body, done) => { if (await act(body, done)) await refreshWaiting(); };
  const holdForm = <PutOnHold busy={busy} onHold={(why) => setHold({ action: 'hold', reason: why }, 'On hold. It won’t go live until you release it.')} />;
  const photoOk = todo.photo.kind === 'existing' || (todo.photo.kind === 'choose' && useImage);
  const canApprove = pending && !draft.hold && !todo.blockers.length && photoOk && !busy;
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
    return act({ action: 'edit', verdict }, `${item.outlet}’s score is now ${value}/${scale}.`);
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
  const recheck = () => act({ action: 'recheck' }, 'Re-check asked for. Your Mac runs it at its next run (or run “npm run recheck” now). This page updates then.');
  const dropScore = (item, recommendation = null) => act({ action: 'dropScore', url: item.link, outlet: item.outlet, recommendation }, recommendation
    ? `${item.outlet} now counts by its wording. The score and checks below are updated.`
    : `${item.outlet}’s score is no longer shown or counted. The score and checks below are updated.`);

  // One click: save the choices above, then publish.
  const decisions = () => todo.tasks.map((t) => ({ index: t.index, ...choiceFor(t) }));
  const publish = async () => {
    if (todo.tasks.length && !(await act({ action: 'decide', decisions: decisions() }, 'Your choices are saved.'))) return;
    await act({ action: 'approve', useImage: Boolean(draft.imageCandidate) && useImage }, draft.breaks?.length
      ? `Approved, and on hold until the pages that use it are rewritten. The list is at the top.`
      : `Approved. ${v.productName} goes live at the next update (daily around ${putLiveTime()}), or press “Put live now” at the top.`);
  };
  const saveChoices = () => act({ action: 'decide', decisions: decisions() }, 'Your choices are saved. Nothing is published yet.');

  const addPhoto = (e) => {
    e.preventDefault();
    act({ action: 'photo', imageUrl: photoUrl, pageUrl: photoPage }, 'Photo added. Check it below.').then((ok) => {
      if (!ok) return;
      setPhotoUrl('');
      setPhotoPage('');
      setUseImage(true);
    });
  };

  const uploadPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    let data;
    try {
      data = await fileToJpeg(file);
    } catch {
      setMessage({ tone: 'bad', text: 'That file could not be opened as a photo. Use a JPEG, PNG or WebP.' });
      return;
    }
    if (await act({ action: 'photoUpload', data, pageUrl: photoPage }, 'Photo added. Check it below.')) setUseImage(true);
  };

  // Add or replace the photo: upload a file, or paste the image link.
  const photoForm = (
    <div className={styles.photoForm}>
      <label className={styles.uploadButton}>
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} disabled={busy} />
        Upload a photo from your computer
      </label>
      <form onSubmit={addPhoto} className={styles.inline}>
        <input type="url" placeholder="…or paste the image link: https://www.brand.com/…/product.jpg" value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} required aria-label="Image link" />
        <button type="submit" className={styles.secondary} disabled={busy}>Add photo</button>
      </form>
      <p className={styles.hint}>JPEG, PNG or WebP, at least 800px wide. Use the maker’s own product photo.</p>
    </div>
  );

  const photoSection = (
    <section className={styles.section}>
      <h2>{draft.editOf ? 'Change the photo' : 'Photo'}</h2>
      {draft.imageCandidate ? (
        <div className={styles.photoRow}>
          <img className={styles.photo} src={photo} alt={`New photo of ${v.productName}`} />
          <div>
            <p>{draft.imageCandidate.addedBy === 'editor' ? 'The photo you added.' : 'Found on the maker’s website.'} {draft.imageCandidate.width && `${draft.imageCandidate.width}×${draft.imageCandidate.height} px.`}</p>
            <p className={styles.hint}>Check it shows this exact product. {draft.editOf ? 'Publish to put it on the live page.' : ''}</p>
          </div>
        </div>
      ) : (
        <p className={styles.hint}>{draft.hasLocalImage || draft.status === 'approved' ? 'The live page’s current photo is kept unless you add a new one here.' : 'No photo yet.'}</p>
      )}
      {pending && photoForm}
    </section>
  );

  return (
    <article className={styles.draft}>
      <button type="button" className={styles.back} onClick={onBack}>← All drafts</button>

      <header className={styles.hero}>
        <div className={styles.heroPhoto}><Photo src={photo} alt={`Photo of ${v.productName}`} /></div>
        <div>
          <Badge draft={{ ...draft, factCheckErrors: todo.tasks.length }} />
          <h1>{v.productName}</h1>
          {v.headline && <p className={styles.headline}>{v.headline}</p>}
          <ScorePill score={draft.gate?.score} label={draft.gate?.label} />
          <p className={styles.basis}>{basisLine(draft.gate)}</p>
          {(v.amazon?.asin || draft.product?.asin) && (
            <p className={styles.hint}>
              Amazon code {v.amazon?.asin || draft.product?.asin}: <AmazonCheck asin={v.amazon?.asin || draft.product?.asin} /> to make sure the buy button opens this product.
            </p>
          )}
          {draft.status === 'approved' && (
            <p className={styles.liveActions}>
              <a href={`/reviews/${v.slug}`} target="_blank" rel="noopener noreferrer">See it on the site →</a>
              <button type="button" className={styles.secondary} disabled={busy} onClick={editLivePage}>Edit the live page or change its photo</button>
            </p>
          )}
          {draft.editOf && pending && <p className={styles.hint}>This is a copy of the live page. Change the photo just below, or a sentence under More tools, then Publish to update the live page. Reject drops the changes.</p>}
        </div>
      </header>

      {message && <p className={message.tone === 'good' ? styles.msgGood : styles.msgBad}>{message.text}</p>}

      {draft.hold && <OnHold hold={draft.hold} busy={busy} onRelease={() => setHold({ action: 'release' }, pending ? 'Hold released. You can publish it now.' : 'Hold released. It goes live at the next update.')} />}
      {!draft.hold && draft.status === 'approved' && !draft.supersededBy && isWaiting('verdict', v.slug) && <p>{holdForm}</p>}

      {draft.status === 'stopped' && (
        <div className={`${styles.panel} ${styles.stoppedBox}`}>
          <strong>Stopped: this draft can’t be published as it is.</strong>
          <p>{draft.stoppedReason}</p>
          <p className={styles.hint}>Nothing was published. Rebuild it from the “Stopped” tab, or reject it.</p>
          <button type="button" className={styles.secondary} disabled={busy} onClick={() => act({ action: 'reject', reason: 'Stopped after checking' }, 'Rejected.')}>Reject</button>
        </div>
      )}

      {pending && (
        <section className={styles.todo} aria-labelledby="todo-title">
          <h2 id="todo-title">{todo.tasks.length || todo.photo.kind !== 'existing' ? 'What you need to do' : 'Nothing to decide'}</h2>
          {todo.blockers.map((b) => <p key={b} className={styles.blockerLine}>Can’t publish: {b}</p>)}
          {!todo.tasks.length && <p className={styles.hint}>{draft.editOf ? 'Nothing has changed yet. Your edits are checked when you save them.' : 'Every sentence was checked against its sources automatically.'}</p>}
          <ol className={styles.tasks}>
            {todo.tasks.map((t) => (
              <Task key={t.key} task={t} value={choiceFor(t)} onChange={(c) => setChoices((x) => ({ ...x, [t.key]: c }))} />
            ))}
            {todo.photo.kind !== 'existing' && (
              <li className={styles.task}>
                <p className={styles.taskTitle}>Product photo</p>
                {todo.photo.kind === 'choose' ? (
                  <div className={styles.photoRow}>
                    <img className={styles.photo} src={photo} alt={`Suggested photo of ${v.productName}`} />
                    <div>
                      <p className={styles.taskReason}>{todo.photo.fromEditor ? 'The photo you added.' : 'Found on the maker’s website.'} Credit: “{todo.photo.credit}”.</p>
                      <label className={styles.choice}><input type="radio" name="photo" checked={useImage} onChange={() => setUseImage(true)} /> Use this photo <span className={styles.recTag}>Recommended</span></label>
                      <label className={styles.choice}><input type="radio" name="photo" checked={!useImage} onChange={() => setUseImage(false)} /> Wrong product: I’ll add another</label>
                    </div>
                  </div>
                ) : <p className={styles.taskReason}>No photo yet. Upload one, or paste the image link from the maker’s website:</p>}
                {(todo.photo.kind === 'missing' || !useImage) && photoForm}
              </li>
            )}
          </ol>

          {draft.breaks?.length > 0 && (
            <div className={styles.heldNote} role="note">
              <strong>Publishing this waits for {draft.breaks.length === 1 ? 'one other page' : `${draft.breaks.length} other pages`}.</strong> They cite sources this version doesn’t have. Publish this first, then rewrite and approve them; everything goes live together, and the current page stays up until then.
              <ul>{draft.breaks.map((b) => <li key={`${b.kind}:${b.slug}`}>{brokenPage(b).label}: <code>{brokenPage(b).command}</code></li>)}</ul>
            </div>
          )}

          <div className={styles.publishBox}>
            <button type="button" className={styles.bigPrimary} disabled={!canApprove} onClick={publish}>
              Publish {v.productName}
            </button>
            <p className={styles.publishNote}>
              {todo.publish.recommend === 'publish'
                ? <>{todo.tasks.length ? `Saves your ${todo.tasks.length === 1 ? 'choice' : `${todo.tasks.length} choices`} above, then ${draft.editOf ? 'updates' : 'puts'}` : draft.editOf ? 'Updates' : 'Puts'} the page {draft.editOf ? '' : 'live '}at buyingverdict.com/reviews/{v.slug} at the next update (daily around {putLiveTime()}, or “Put live now” at the top). You can still change it later from the Live tab.</>
                : todo.publish.recommend === 'reject' ? <strong>Recommended: reject it. {todo.publish.reason}</strong> : todo.publish.reason}
            </p>
            <div className={styles.secondaryActions}>
              {todo.tasks.length > 0 && <button type="button" className={styles.quiet} disabled={busy} onClick={saveChoices}>Save choices without publishing</button>}
              {!draft.hold && holdForm}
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
          </div>

          <Handled handled={todo.handled} />
        </section>
      )}

      <details className={styles.fold}>
        <summary>See the page as visitors will</summary>
      <section className={styles.section}>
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

      </details>

      {draft.editOf && pending && photoSection}

      <details className={styles.fold}>
        <summary>More tools: change a sentence, expert scores, photo, re-check</summary>
        {pending && <EditAnyPart verdict={v} onSave={editAnyItem} />}
        <ExpertScores sources={v.sources} checks={draft.scoreChecks} onChangeScore={pending ? changeScore : null} onDropScore={pending ? dropScore : null} />
      {!draft.editOf && photoSection}

        {pending && (
          <section className={styles.section}>
            <h2>Re-check</h2>
            <p className={styles.recheckBar}>
              {draft.recheckRequestedAt
                ? <>Re-check asked for {new Date(draft.recheckRequestedAt).toLocaleString()}. It runs on your Mac at the next run, or with “npm run recheck”.</>
                : <>
                  <button type="button" className={styles.secondary} disabled={busy} onClick={recheck}>Re-check this draft</button>
                  {' '}Runs the fact-check again with the newest rules. About $0.15–0.25.
                  {draft.recheckedAt && <> Last re-checked {new Date(draft.recheckedAt).toLocaleDateString()}{draft.recheckCostUsd != null ? ` ($${draft.recheckCostUsd.toFixed(2)})` : ''}.</>}
                </>}
            </p>
          </section>
        )}
      </details>

      <details className={styles.details}>
        <summary>Details: cost, sources, edit the raw text</summary>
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
            <h4>Edit the raw text (advanced)</h4>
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

// What "Check reviews" found: the established outlets that reviewed this exact
// model. Fewer than 3 means the full run would most likely stop.
function ScoutResult({ result: r }) {
  return (
    <div className={r.ok ? styles.scoutOk : styles.scoutWarn} role="status">
      <p>
        <strong>{r.ok
          ? `Good to go: ${r.reviews.length} expert reviews${r.owners ? ` and ${r.owners.opinions} owner opinions` : ''} found.`
          : r.reviews.length < r.needed
            ? `Only ${r.reviews.length} expert review${r.reviews.length === 1 ? '' : 's'} found (needs ${r.needed}). The research would most likely stop.`
            : `Only ${r.owners.opinions} owner opinion${r.owners.opinions === 1 ? '' : 's'} found (needs ${r.ownersNeeded}). The research would most likely stop.`}</strong>
      </p>
      {r.reviews.length > 0 && (
        <p className={styles.meta}>
          {r.reviews.map((x, i) => <span key={x.url}>{i ? ', ' : ''}<a href={x.url} target="_blank" rel="noreferrer">{x.outlet}</a></span>)}
        </p>
      )}
      {!r.owners && <p className={styles.meta}>Owner opinions weren’t checked here. “npm run scout” on your computer checks both.</p>}
      {r.onePublisher && <p>Every review found is from one company ({r.onePublisher}). The research will look for another publisher.</p>}
      {r.newerModel && <p>Newer model: <strong>{r.newerModel}</strong>. Try checking that instead.</p>}
      {r.note && <p className={styles.meta}>{r.note}</p>}
      <p className={styles.meta}>Search results only, so it can miss a review or two. Still check the Amazon page shows a price.</p>
    </div>
  );
}

function QueueTab({ queue }) {
  const { items, error, setError, load } = queue;
  const [name, setName] = useState('');
  const [asin, setAsin] = useState('');
  const [check, setCheck] = useState(null); // { name, checking } or the scout result
  const runCheck = async () => {
    if (!name.trim()) return setError('Type a product name first.');
    setError('');
    setCheck({ name, checking: true });
    try {
      setCheck(await api('/api/admin/queue', { method: 'POST', body: JSON.stringify({ action: 'scout', name }) }));
    } catch (err) {
      setCheck(null);
      setError(err.message);
    }
  };
  const add = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api('/api/admin/queue', { method: 'POST', body: JSON.stringify({ name, asin }) });
      setName('');
      setAsin('');
      setCheck(null);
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
          <button type="button" className={styles.secondary} onClick={runCheck} disabled={check?.checking}>{check?.checking ? 'Checking…' : 'Check reviews'}</button>
          <button type="submit" className={styles.primary}>{check && !check.checking && !check.ok && check.name === name ? 'Add anyway' : 'Add'}</button>
        </form>
        {check && !check.checking && check.name === name && <ScoutResult result={check} />}
        <p className={styles.hint}>
          The ASIN is the 10 characters after /dp/ in the Amazon link.{' '}
          <AmazonCheck asin={asin}>Check this code on Amazon</AmazonCheck>
        </p>
        {error && <p className={styles.error}>{error}</p>}
      </div>
      <h2 className={styles.listTitle}>Waiting ({waiting.length})</h2>
      {items && !waiting.length && <p className={styles.hint}>Nothing waiting.</p>}
      <ul className={styles.rows}>
        {waiting.map((q) => (
          <li key={q.id}>
            <span><strong>{q.name}</strong> <span className={styles.meta}>{q.asin} · {q.status === 'running' ? 'researching now…' : 'waiting'}</span> <AmazonCheck asin={q.asin} /></span>
            {q.status === 'queued' && <button type="button" className={styles.quiet} onClick={() => remove(q.id)}>Remove</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function StoppedTab({ queue, drafts = [], onChanged }) {
  const { items, error, setError, load } = queue;
  const stopped = (items || []).filter((q) => q.status === 'failed').reverse();
  // One action at a time per row: its buttons are off until the save is done.
  const [busy, setBusy] = useState(() => new Set());
  const working = async (key, action) => {
    setError('');
    setBusy((b) => new Set(b).add(key));
    try {
      await action();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy((b) => { const n = new Set(b); n.delete(key); return n; });
      load();
    }
  };
  const removeIds = (ids) => api(`/api/admin/queue?id=${ids.map(encodeURIComponent).join(',')}`, { method: 'DELETE' });
  // Add the new attempt first, so a failed save never loses the product.
  const retry = (q) => working(q.id, async () => {
    await api('/api/admin/queue', { method: 'POST', body: JSON.stringify({ name: q.name, asin: q.asin, ...(q.slug ? { slug: q.slug } : {}) }) });
    await removeIds([q.id]);
  });
  const clear = (id) => working(id, () => removeIds([id]));
  const clearAll = () => working('all', () => removeIds(stopped.map((q) => q.id)));
  // Drafts a re-check stopped: too much couldn't be confirmed.
  const rejectDraftNow = (d, why) => api('/api/admin/drafts', { method: 'POST', body: JSON.stringify({ id: d.id, action: 'reject', reason: why }) });
  const rebuild = (d) => working(d.id, async () => {
    await api('/api/admin/queue', { method: 'POST', body: JSON.stringify({ name: d.product?.name || d.productName, asin: d.product?.asin, slug: d.slug }) });
    await rejectDraftNow(d, 'Rebuilt after it stopped');
    onChanged();
  });
  const dismiss = (d) => working(d.id, async () => {
    await rejectDraftNow(d, 'Stopped after checking');
    onChanged();
  });
  const off = (key) => busy.has(key) || busy.has('all');
  return (
    <div className={styles.narrow}>
      <p className={styles.hint}>These products were researched but didn’t have enough reviews (or enough that could be confirmed) for a fair verdict, so they stopped. Nothing was published.</p>
      {error && <p className={styles.error}>{error}</p>}
      {items && !stopped.length && !drafts.length && <p className={styles.hint}>Nothing stopped.</p>}
      {drafts.length > 0 && (
        <ul className={styles.rows}>
          {drafts.map((d) => (
            <li key={d.id}>
              <span>
                <strong>{d.productName}</strong>
                <span className={styles.reason}>{d.stoppedReason}</span>
                <span className={styles.meta}>{day(d.stoppedAt)}{d.costUsd ? ` · cost ${money(d.costUsd)}` : ''}</span>
              </span>
              <span className={styles.rowActions}>
                {d.product?.asin && <button type="button" className={styles.secondary} disabled={off(d.id)} onClick={() => rebuild(d)}>Rebuild</button>}
                <button type="button" className={styles.quiet} disabled={off(d.id)} onClick={() => dismiss(d)}>{busy.has(d.id) ? 'Saving…' : 'Dismiss'}</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {stopped.length > 1 && (
        <div className={styles.bulkBar}>
          <span>{stopped.length} products didn’t find enough reviews.</span>
          <button type="button" className={styles.secondary} disabled={busy.size > 0} onClick={clearAll}>{busy.has('all') ? 'Saving…' : `Dismiss all ${stopped.length}`}</button>
        </div>
      )}
      <ul className={styles.rows}>
        {stopped.map((q) => (
          <li key={q.id}>
            <span>
              <strong>{q.name}</strong>
              <span className={styles.reason}>{stoppedReason(q.error)}</span>
              <span className={styles.meta}>{day(q.finishedAt)}{q.costUsd ? ` · cost ${money(q.costUsd)}` : ''} · <AmazonCheck asin={q.asin} /></span>
            </span>
            <span className={styles.rowActions}>
              <button type="button" className={styles.secondary} disabled={off(q.id)} onClick={() => retry(q)}>Try again</button>
              <button type="button" className={styles.quiet} disabled={off(q.id)} onClick={() => clear(q.id)}>{busy.has(q.id) ? 'Saving…' : 'Dismiss'}</button>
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
  const comparisons = useComparisons(signedIn);
  const problemPages = useProblems(signedIn);
  const rankings = useBestUses(signedIn);
  const putLive = usePutLive(signedIn);
  const refreshWaiting = putLive.refresh;

  const refresh = useCallback(async () => {
    try {
      setList(await api('/api/admin/drafts'));
      refreshWaiting();
    } catch (err) {
      if (err.status === 401) setSignedIn(false);
      else setError(err.message);
    }
  }, [refreshWaiting]);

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
    review: drafts.filter((d) => bucketOf(d) === 'review' && !d.hold).length,
    live: drafts.filter((d) => bucketOf(d) === 'live').length,
    stopped: (queue.items || []).filter((q) => q.status === 'failed').length + drafts.filter((d) => bucketOf(d) === 'stopped').length,
    queue: (queue.items || []).filter((q) => q.status === 'queued' || q.status === 'running').length,
    comparisons: (comparisons.items || []).filter((d) => d.status === 'pending').length,
    problems: (problemPages.items || []).filter((d) => d.status === 'pending' && !d.hold).length,
    bestuses: (rankings.items || []).filter((d) => d.status === 'pending').length,
  };
  const shown = drafts.filter((d) => bucketOf(d) === tab).sort((a, b) => Boolean(a.hold) - Boolean(b.hold)); // held ones last

  return (
    // The site layout already provides <main>.
    <div className={styles.page}>
      <Helmet>
        <title>Editor | Buying Verdict</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      {signedIn === null && <p className={styles.hint}>Loading...</p>}
      {signedIn === false && <SignIn onSignedIn={() => setSignedIn(true)} />}
      {signedIn && (
        <PutLiveContext.Provider value={putLive}>
          <header className={styles.topBar}>
            <div>
              <p className={styles.brandMark}>Buying Verdict</p>
              <h1 className={styles.title}>Editor</h1>
            </div>
            <button type="button" className={styles.quiet} onClick={signOut}>Sign out</button>
          </header>
          {error && <p className={styles.error}>{error}</p>}
          <PutLiveBar state={putLive} onDone={() => Promise.all([refresh(), comparisons.refresh(), problemPages.refresh(), rankings.refresh()])} />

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
              {tab === 'stopped' && <StoppedTab queue={queue} drafts={drafts.filter((d) => bucketOf(d) === 'stopped')} onChanged={refresh} />}
              {tab === 'queue' && <QueueTab queue={queue} />}
              {tab === 'comparisons' && <ComparisonsTab comparisons={comparisons} />}
              {tab === 'problems' && <ProblemsTab problems={problemPages} />}
              {tab === 'bestuses' && <BestUsesTab rankings={rankings} />}
            </>
          )}
        </PutLiveContext.Provider>
      )}
    </div>
  );
}

export default Admin;
