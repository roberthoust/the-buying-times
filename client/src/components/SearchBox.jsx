import { useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { searchSite } from '../lib/siteSearch';
import { TYPE_LABEL } from '../lib/search';
import styles from './SearchBox.module.css';

// A search box with suggestions as you type. Up/Down pick a suggestion,
// Enter opens it (or the full results page), Escape closes the list. It is a
// plain GET form to /search, so Enter still lands on the results page if the
// page's JavaScript hasn't loaded yet.
export default function SearchBox({ initial = '', large = false, autoFocus = false, clearOnGo = false }) {
  const [q, setQ] = useState(initial);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const navigate = useNavigate();
  const listId = useId();
  const blurTimer = useRef(null);
  const results = q.trim() ? searchSite(q, 6) : [];
  const show = open && q.trim().length > 0;

  const go = (url) => {
    setOpen(false);
    setActive(-1);
    if (clearOnGo) setQ('');
    navigate(url);
  };
  const submit = (e) => {
    e.preventDefault();
    if (show && active >= 0 && results[active]) return go(results[active].url);
    if (q.trim()) go(`/search?q=${encodeURIComponent(q.trim())}`);
  };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, -1)); }
    else if (e.key === 'Escape') { setOpen(false); setActive(-1); }
  };

  return (
    <form role="search" action="/search" method="get" className={`${styles.form} ${large ? styles.large : ''}`} onSubmit={submit}>
      <label className="visually-hidden" htmlFor={`${listId}-input`}>Search verdicts, comparisons and guides</label>
      <input
        id={`${listId}-input`}
        name="q"
        type="search"
        className={styles.input}
        placeholder="Search products"
        autoComplete="off"
        autoFocus={autoFocus}
        value={q}
        role="combobox"
        aria-expanded={show && results.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={show && active >= 0 ? `${listId}-${active}` : undefined}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(-1); }}
        onFocus={() => setOpen(true)}
        onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 150); }}
        onKeyDown={onKeyDown}
      />
      <button type="submit" className={styles.button} aria-label="Search">
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m13 13 4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
      </button>
      {show && (
        <ul id={listId} role="listbox" className={styles.list} aria-label="Suggestions">
          {results.map((r, i) => (
            <li
              key={r.url}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? styles.activeOption : styles.option}
              onMouseDown={(e) => { e.preventDefault(); clearTimeout(blurTimer.current); go(r.url); }}
            >
              <span className={styles.title}>{r.title}</span>
              <span className={styles.meta}>{TYPE_LABEL[r.type]} · {r.meta}</span>
            </li>
          ))}
          {!results.length && <li className={styles.none} role="presentation">No matches. Press Enter to see all results.</li>}
        </ul>
      )}
    </form>
  );
}
