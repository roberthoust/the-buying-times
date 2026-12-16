// /admin: the editor's review page. Nothing publishes without an approval here.
import { useCallback, useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import styles from './Admin.module.css';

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
const when = (iso) => (iso ? new Date(iso).toLocaleString() : '');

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
      <h1>Editor sign-in</h1>
      <label htmlFor="pw">Password</label>
      <input id="pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <button type="submit">Sign in</button>
      {error && <p className={styles.error}>{error}</p>}
    </form>
  );
}

// Every expert score with where it came from, so estimates stand out. The
// score check (Opus re-reading each review page) says whether it matched.
const CHECK_TEXT = { verified: 'matches the review page', corrected: 'corrected from the review page', unverified: 'NOT verified: check it' };

function ExpertScores({ sources = [], checks = [] }) {
  const experts = sources.filter((s) => s.type === 'expert');
  if (!experts.length) return null;
  const checkFor = (url) => checks.find((c) => c.url === url);
  return (
    <section>
      <h3>Expert scores</h3>
      <table className={styles.scores}>
        <thead><tr><th>Outlet</th><th>Score</th><th>From</th><th>Check</th></tr></thead>
        <tbody>
          {experts.map((s) => {
            const c = checkFor(s.url);
            return (
              <tr key={s.id} className={c?.status === 'unverified' ? styles.issueError : undefined}>
                <td><a href={s.url} target="_blank" rel="noopener noreferrer">{s.outlet}</a></td>
                <td>{s.score ? `${s.score.value}/${s.score.scale}` : '—'}</td>
                <td>{s.score?.basis === 'published' ? 'published by the outlet' : 'estimated from the review text'}</td>
                <td>{c ? CHECK_TEXT[c.status] : 'not checked (older draft)'}{c?.note ? ` (${c.note})` : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function Gate({ gate, status }) {
  if (status === 'approved') return <div className={styles.ready}><strong>Approved and published</strong></div>;
  if (status === 'rejected') return <div className={styles.notReady}><strong>Rejected</strong></div>;
  if (!gate) return null;
  return (
    <div className={gate.ready ? styles.ready : styles.notReady}>
      <strong>{gate.ready ? 'Meets the publish gate' : 'Not publishable yet'}</strong>
      <span>
        {gate.expertCount} expert reviews, {gate.ownerCount} owner opinions
        {gate.score != null && ` · score ${gate.score} ${gate.label}`}
      </span>
      {gate.reasons?.length > 0 && <ul>{gate.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
    </div>
  );
}

function Claims({ title, items }) {
  if (!items?.length) return null;
  return (
    <>
      <h4>{title}</h4>
      <ul>{items.map((c, i) => <li key={i}>{c.text} <span className={styles.refs}>[{c.sources.join(', ')}]</span></li>)}</ul>
    </>
  );
}

function DraftView({ id, onChanged }) {
  const [draft, setDraft] = useState(null);
  const [json, setJson] = useState('');
  const [message, setMessage] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [useImage, setUseImage] = useState(true);
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoPage, setPhotoPage] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const d = await api(`/api/admin/drafts?id=${encodeURIComponent(id)}`);
    setDraft(d);
    setJson(JSON.stringify(d.verdict, null, 2));
  }, [id]);

  useEffect(() => {
    load().catch((err) => setMessage(err.message));
  }, [load]);

  const act = async (body, done) => {
    setBusy(true);
    setMessage('');
    try {
      const d = await api('/api/admin/drafts', { method: 'POST', body: JSON.stringify({ id, ...body }) });
      setDraft(d);
      setJson(JSON.stringify(d.verdict, null, 2));
      setMessage(done);
      onChanged();
      return true;
    } catch (err) {
      setMessage(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveEdits = () => {
    let verdict;
    try {
      verdict = JSON.parse(json);
    } catch {
      setMessage('The verdict JSON has a syntax error.');
      return;
    }
    act({ action: 'edit', verdict }, 'Changes saved.');
  };

  const addPhoto = (e) => {
    e.preventDefault();
    act({ action: 'photo', imageUrl: photoUrl, pageUrl: photoPage }, 'Photo added. Check the preview, then tick "Use this photo".').then((ok) => {
      if (!ok) return;
      setPhotoUrl('');
      setPhotoPage('');
      setUseImage(true);
    });
  };

  if (!draft) return <p>{message || 'Loading draft...'}</p>;
  const v = draft.verdict;
  const errors = (draft.factCheck?.issues || []).filter((i) => i.severity === 'error');
  const warnings = (draft.factCheck?.issues || []).filter((i) => i.severity === 'warning');
  const pending = draft.status === 'pending';

  return (
    <article className={styles.draft}>
      <header>
        <p className={styles.kicker}>{draft.status} · made {when(draft.createdAt)} · {draft.model}</p>
        <h2>{v.productName}</h2>
        {v.headline && <p className={styles.headline}>{v.headline}</p>}
      </header>

      <Gate gate={draft.gate} status={draft.status} />
      {message && <p className={styles.message}>{message}</p>}

      {draft.problems?.length > 0 && (
        <section><h3>Format problems</h3><ul>{draft.problems.map((p) => <li key={p}>{p}</li>)}</ul></section>
      )}

      <section>
        <h3>Fact-check</h3>
        <p>{draft.factCheck?.overall}</p>
        {[...errors, ...warnings].length > 0 && (
          <ul className={styles.issues}>
            {[...errors, ...warnings].map((i, n) => (
              <li key={n} className={i.severity === 'error' ? styles.issueError : styles.issueWarning}>
                <strong>{i.severity}</strong> in {i.where}: "{i.claim}" — {i.problem}
              </li>
            ))}
          </ul>
        )}
      </section>

      <ExpertScores sources={v.sources} checks={draft.scoreChecks} />

      <section>
        <h3>Product photo</h3>
        {draft.imageCandidate ? (
          <>
            <img className={styles.photo} src={`/api/admin/drafts?id=${encodeURIComponent(draft.id)}&image=1&v=${encodeURIComponent(draft.photoSetAt || '')}`} alt={`Suggested photo of ${v.productName}`} />
            <p className={styles.hint}>
              {draft.imageCandidate.addedBy === 'editor' ? 'Photo you added' : "Official photo found on the manufacturer's site"}{draft.imageCandidate.pageUrl && <> (<a href={draft.imageCandidate.pageUrl} target="_blank" rel="noopener noreferrer">source page</a>)</>}.
              {draft.imageCandidate.width && <> {draft.imageCandidate.width}×{draft.imageCandidate.height} px.</>}
              Check that it shows this exact product. It will be credited as "{draft.imageCandidate.credit}".
            </p>
            {pending && (
              <label className={styles.check}>
                <input type="checkbox" checked={useImage} onChange={(e) => setUseImage(e.target.checked)} />
                Use this photo
              </label>
            )}
          </>
        ) : (
          <p className={styles.hint}>{draft.hasLocalImage ? 'This product already has a photo on the site.' : 'No official photo found. Paste the link of the manufacturer\'s official product image below.'}</p>
        )}
        {pending && (
          <form className={styles.photoForm} onSubmit={addPhoto}>
            <label htmlFor="photo-url">{draft.imageCandidate ? 'Use a different photo' : 'Photo link'}: the manufacturer's own image (.jpg or .png), not a store or review site</label>
            <input id="photo-url" type="url" placeholder="https://www.brand.com/.../product.jpg" value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} required />
            <input type="url" placeholder="Page it is on (optional, shown as the source)" value={photoPage} onChange={(e) => setPhotoPage(e.target.value)} aria-label="Page the photo is on" />
            <button type="submit" disabled={busy}>Add photo</button>
          </form>
        )}
      </section>

      {draft.notes?.length > 0 && (
        <section><h3>Pipeline notes</h3><ul>{draft.notes.map((n) => <li key={n}>{n}</li>)}</ul></section>
      )}

      <section>
        <h3>Preview</h3>
        <p><strong>Verdict:</strong> {v.verdict.summary}</p>
        <Claims title="Best for" items={v.verdict.bestFor} />
        <Claims title="Skip if" items={v.verdict.skipIf} />
        <p><strong>Experts:</strong> {v.experts.summary}</p>
        <p><strong>Owners:</strong> {v.owners.summary}</p>
        <Claims title="Owners praise" items={v.owners.praises} />
        <Claims title="Owners complain about" items={v.owners.complaints} />
        <Claims title="Problems over time" items={v.owners.problemsOverTime} />
        <h4>Sources</h4>
        <ol className={styles.sources}>
          {v.sources.map((s) => (
            <li key={s.id}>
              <code>{s.id}</code> {s.outlet}: <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a>
              {s.score && <span className={styles.refs}> · {s.score.label}</span>}
              {s.quote && <q>{s.quote}</q>}
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h3>Cost: {money(draft.cost?.totalUsd)}</h3>
        <table className={styles.table}>
          <thead><tr><th>Step</th><th>Model</th><th>Tokens in / out</th><th>Searches</th><th>Cost</th></tr></thead>
          <tbody>
            {(draft.cost?.entries || []).map((e, i) => (
              <tr key={i}><td>{e.step}</td><td>{e.model}</td><td>{e.inputTokens.toLocaleString()} / {e.outputTokens.toLocaleString()}</td><td>{e.webSearches}</td><td>{money(e.usd)}</td></tr>
            ))}
          </tbody>
        </table>
      </section>

      {pending && (
        <>
          <section>
            <h3>Edit the verdict</h3>
            <p className={styles.hint}>Fix wording or remove a claim here, then save. The format and gate are checked again on save.</p>
            <textarea className={styles.editor} value={json} onChange={(e) => setJson(e.target.value)} spellCheck={false} aria-label="Verdict JSON" />
            <button type="button" onClick={saveEdits} disabled={busy}>Save changes</button>
          </section>

          <section className={styles.actions}>
            <h3>Decision</h3>
            {errors.length > 0 && (
              <label className={styles.check}>
                <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
                I checked each fact-check error above against its source and fixed it.
              </label>
            )}
            <button type="button" className={styles.approve} disabled={busy || (errors.length > 0 && !confirm)}
              onClick={() => act({ action: 'approve', confirmFactCheck: confirm, useImage: Boolean(draft.imageCandidate) && useImage }, 'Approved. The site will redeploy in a minute or two.')}>
              Approve and publish
            </button>
            <div className={styles.reject}>
              <input type="text" placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reject reason" />
              <button type="button" disabled={busy} onClick={() => act({ action: 'reject', reason }, 'Rejected.')}>Reject</button>
            </div>
          </section>
        </>
      )}
    </article>
  );
}

function ResearchQueue() {
  const [items, setItems] = useState(null);
  const [name, setName] = useState('');
  const [asin, setAsin] = useState('');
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
    setError('');
    try {
      await api(`/api/admin/queue?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const waiting = (items || []).filter((q) => q.status === 'queued' || q.status === 'running');
  const recent = (items || []).filter((q) => q.status === 'done' || q.status === 'failed').slice(-5).reverse();

  return (
    <div className={styles.queue}>
      <h2>To research</h2>
      <p className={styles.hint}>Your Mac makes drafts for the next products on its schedule (Mondays and Thursdays).</p>
      <form onSubmit={add} className={styles.queueForm}>
        <input type="text" placeholder="Product name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Product name" required />
        <input type="text" placeholder="ASIN, e.g. B09GJVTRNZ" value={asin} onChange={(e) => setAsin(e.target.value)} aria-label="Amazon ASIN" required />
        <button type="submit">Add to queue</button>
      </form>
      {error && <p className={styles.error}>{error}</p>}
      {items && !waiting.length && <p className={styles.hint}>The queue is empty.</p>}
      <ul>
        {waiting.map((q) => (
          <li key={q.id} className={styles.queueItem}>
            <span><strong>{q.name}</strong> {q.asin}{q.status === 'running' ? ' · researching now' : ''}</span>
            {q.status === 'queued' && <button type="button" className={styles.linkButton} onClick={() => remove(q.id)}>Remove</button>}
          </li>
        ))}
      </ul>
      {recent.length > 0 && (
        <>
          <h3 className={styles.smallHead}>Recent runs</h3>
          <ul>
            {recent.map((q) => (
              <li key={q.id} className={styles.queueItem}>
                <span>{q.name}: {q.status === 'done' ? `draft made (${money(q.costUsd)})` : `failed: ${q.error}`}</span>
                <button type="button" className={styles.linkButton} onClick={() => remove(q.id)}>Clear</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Admin() {
  const [signedIn, setSignedIn] = useState(null);
  const [list, setList] = useState(null);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');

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

  return (
    <main className={styles.page}>
      <Helmet>
        <title>Editor | Buying Verdict</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      {signedIn === null && <p>Loading...</p>}
      {signedIn === false && <SignIn onSignedIn={() => setSignedIn(true)} />}
      {signedIn && (
        <div className={styles.layout}>
          <aside className={styles.list}>
            <div className={styles.listHead}>
              <h1>Drafts</h1>
              <button type="button" className={styles.linkButton} onClick={signOut}>Sign out</button>
            </div>
            {error && <p className={styles.error}>{error}</p>}
            {list?.store === 'local' && <p className={styles.hint}>Using local drafts (no GITHUB_TOKEN).</p>}
            {list && !list.drafts.length && <p className={styles.hint}>No drafts yet. Run <code>npm run verdict -- "Product name" --asin B0...</code> to make one.</p>}
            <ul>
              {list?.drafts.map((d) => (
                <li key={d.id}>
                  <button type="button" className={d.id === selected ? styles.active : ''} onClick={() => setSelected(d.id)}>
                    <strong>{d.productName}</strong>
                    <span>{d.status} · {d.gate?.ready ? 'gate met' : 'gate not met'} · {money(d.costUsd)}</span>
                    <span>{when(d.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <ResearchQueue />
            {list?.linkReport && (
              <div className={styles.report}>
                <h2>Link check</h2>
                <p>{when(list.linkReport.checkedAt)}: {list.linkReport.linksChecked} links, {list.linkReport.broken.length} broken.</p>
                <ul>{list.linkReport.broken.map((b) => <li key={b.slug + b.sourceId}>{b.slug} {b.sourceId} ({b.outlet}): {String(b.status)}</li>)}</ul>
              </div>
            )}
          </aside>
          <section className={styles.detail}>
            {selected ? <DraftView key={selected} id={selected} onChanged={refresh} /> : <p className={styles.hint}>Pick a draft to review it.</p>}
          </section>
        </div>
      )}
    </main>
  );
}

export default Admin;
