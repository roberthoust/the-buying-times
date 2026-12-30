// US safety recalls, from the Consumer Product Safety Commission's public
// recall API (free, no key): https://www.cpsc.gov/Recalls/CPSC-Recalls-Application-Program-Interface-API-Information
import { modelTerms } from './videoModel.js';

const API = 'https://www.saferproducts.gov/RestWebServices/Recall';
const plain = (t) => ` ${String(t || '').toLowerCase().replace(/(\w)-(?=\w)/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim()} `;

// Words that only say what kind of product it is, trimmed from the end of a name.
const KIND = /^(wireless|wired|bluetooth|portable|cordless|corded|upright|stick|vacuum|cleaner|headphones?|earbuds?|speaker|monitor|laptop|gaming|mouse|air|fryer|espresso|machine|pressure|cooker|edition|with|and|for)$/;
// The same name followed by one of these is another model: "Vortex Plus" for the Vortex.
const VARIANT = '(?:ultra|pro|plus|max|mini|se|lite|deluxe|elite|air(?! fryers?)|studio|gen|\\d+(?:st|nd|rd|th)?)';

// "sure" when the recall names the brand and this full model name, with no
// variant word after it. "possible" when it only shares the words that name the
// model (a MacBook Pro recall, for a MacBook Air): a person checks those.
export function recallMatch(recall, { name, brand }) {
  const text = plain([recall.Title, recall.Description, ...(recall.Products || []).flatMap((p) => [p.Name, p.Model, p.Description])].join(' . '));
  const brandWords = plain(brand).trim();
  if (!brandWords || !text.includes(` ${brandWords} `)) return null;

  const { named, numbers } = modelTerms(name);
  const words = named.filter((w) => !` ${brandWords} `.includes(` ${w} `));
  if (!words.length && !numbers.length) return null;
  if (!words.every((w) => text.includes(` ${w} `)) || !numbers.every(({ word, number }) => text.includes(` ${word} ${number} `))) return null;

  const model = plain(String(name).replace(/\([^)]*\)/g, ' ')).trim().replace(new RegExp(`^${brandWords} `), '').split(' ');
  // "MacBook Air" keeps its "Air"; "Vortex Plus Air Fryer" loses "Air Fryer".
  while (model.length > 1 && KIND.test(model.at(-1)) && !(model.at(-1) === 'air' && !/ air fryer /.test(plain(name)))) model.pop();
  return new RegExp(` ${model.join(' ')}s? (?!${VARIANT} )`).test(text) ? 'sure' : 'possible';
}

export async function findRecalls({ name, brand }, { fetchImpl = fetch } = {}) {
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
