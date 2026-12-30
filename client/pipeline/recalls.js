// US safety recalls, from the Consumer Product Safety Commission's public
// recall API (free, no key): https://www.cpsc.gov/Recalls/CPSC-Recalls-Application-Program-Interface-API-Information

const API = 'https://www.saferproducts.gov/RestWebServices/Recall';
const plain = (t) => ` ${String(t || '').toLowerCase().replace(/(\w)-(?=\w)/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim()} `;

// Words that say what kind of product it is, not which one.
const KIND = new Set(('wireless wired bluetooth portable cordless corded upright stick vacuum cleaner headphone headphones earbud earbuds speaker monitor laptop '
  + 'gaming mouse fryer espresso machine pressure cooker edition glass studio rgb the and for in').split(' '));
// The same name followed by one of these is another model: "Vortex Plus" for the Vortex.
const VARIANT = new Set('ultra pro plus max mini se lite deluxe elite air gen generation'.split(' '));
const DETAIL = /^(\d+(?:st|nd|rd|th)|\d+(?:\.\d+)?(?:inch|in|qt|quart|quarts|l|oz)?|qt|quarts?|inch|m\d|\d+in\d+)$/; // size, chip, generation

// The words that name the model. Features ("with ClearCook and OdorErase") and
// anything in brackets are left out: a recall notice wouldn't repeat them.
export function modelWords({ name, brand }) {
  const own = plain(brand).trim();
  let text = plain(String(name).replace(/\([^)]*\)/g, ' ').replace(/,?\s+with\s.*$/i, '').replace(/\bair[ -]fryers?\b/gi, 'fryer')).trim();
  if (own && text.startsWith(`${own} `)) text = text.slice(own.length + 1);
  const words = text.split(' ').filter((w, i, all) => w && (!KIND.has(w) || /^\d{1,2}$/.test(all[i + 1] || '')));
  // "Charge 5" and "Pro 3": a lone number belongs to the word before it.
  const numbered = words.flatMap((w, i) => (i > 0 && /^\d{1,2}$/.test(w) && !/^(qt|quarts?|inch|in|l|oz)$/.test(words[i + 1] || '') ? [`${words[i - 1]} ${w}`] : []));
  const core = words.filter((w) => !VARIANT.has(w) && !DETAIL.test(w));
  // Model codes, also from the brackets: "AZ3002", "WF1000XM6".
  const codes = plain(name).trim().split(' ').filter((w) => w.length >= 5 && /^[a-z]+\d/.test(w) && !/^gen\d/.test(w));
  return { words, core, numbered, codes };
}

// "sure" when the recall names the brand and the whole model, with no other
// variant after it. "possible" when it shares only the main words, for example
// a MacBook Pro recall for a MacBook Air: a person checks those.
export function recallMatch(recall, { name, brand }) {
  const text = plain([recall.Title, recall.Description, ...(recall.Products || []).flatMap((p) => [p.Name, p.Model, p.Description])].join(' . ')).replace(/ air fryer(s?) /g, ' fryer$1 ');
  const own = plain(brand).trim();
  const { words, core, numbered, codes } = modelWords({ name, brand });
  const joined = text.replace(/ /g, '');
  const has = (w) => text.includes(` ${w} `) || text.includes(` ${w}s `) || (w.length > 5 && joined.includes(w));
  if (!own || !text.includes(` ${own} `)) return null;
  if (codes.some(has)) return 'sure';
  if (!core.length || !core.every(has) || !numbered.every(has)) return null;
  const phrase = new RegExp(` ${words.join(' ')}s? (?!(?:${[...VARIANT].join('|')}|\\d+(?:st|nd|rd|th)?) )`);
  return phrase.test(text) ? 'sure' : 'possible';
}

export async function findRecalls({ name, brand }, { fetchImpl = fetch } = {}) {
  // Nothing to look for is not the same as nothing found.
  if (!brand || !modelWords({ name, brand }).core.length) {
    return { searched: 0, matches: [], possible: [], error: 'the product name has no model name to look for' };
  }
  try {
    const found = new Map();
    for (const field of ['RecallTitle', 'ProductName']) {
      const res = await fetchImpl(`${API}?${new URLSearchParams({ format: 'json', [field]: brand })}`, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`the recall service answered ${res.status}`);
      const list = await res.json();
      if (!Array.isArray(list)) throw new Error('the recall service sent an unexpected answer');
      for (const r of list) found.set(r.RecallID, r);
    }
    const all = [...found.values()].map((r) => ({ match: recallMatch(r, { name, brand }), title: String(r.Title || '').trim().replace(/\.$/, ''), date: String(r.RecallDate || '').slice(0, 10), url: r.URL }))
      .filter((r) => r.match && /^https:\/\//.test(r.url || ''))
      .sort((a, b) => b.date.localeCompare(a.date));
    const pick = (kind) => all.filter((r) => r.match === kind).map(({ title, date, url }) => ({ title, date, url }));
    return { searched: found.size, matches: pick('sure'), possible: pick('possible') };
  } catch (err) {
    return { searched: 0, matches: [], possible: [], error: err.name === 'TimeoutError' ? 'the recall service did not answer' : err.message };
  }
}
