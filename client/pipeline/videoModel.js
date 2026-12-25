// Does a video show this exact model? Compares the product's name with the
// video's title and description, and its release date with the video's date.
// Each check returns a reason to leave the video out, or null. It works on
// text only, so a wrong model that nobody names (the same product without its
// window, say) still needs the block list in ownerVideoRules.js.

const plain = (text) => String(text || '').toLowerCase().replace(/(\w)-(?=\w)/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim();
const has = (text, words) => ` ${text} `.includes(` ${words} `);

// Words that say what kind of thing it is, not which model.
const GENERIC = new Set(['the', 'and', 'with', 'for', 'new', 'inch', 'in', 'laptop', 'wireless', 'wired', 'bluetooth', 'portable', 'edition', 'version', 'gen', 'generation', 'model',
  'black', 'white', 'silver', 'air', 'fryer', 'vacuum', 'cleaner', 'cordless', 'corded', 'upright', 'stick', 'headphones', 'headphone', 'earbuds', 'speaker', 'monitor', 'studio', 'gaming', 'mouse',
  'espresso', 'machine', 'glass', 'pressure', 'cooker', 'qt', 'quart', 'quarts', 'gb', 'tb', 'rgb']);
const SIZE_UNIT = /^(qt|quarts?|inch|in|gb|tb|mm|cm|l|liters?|litres?|oz|lbs?|w|v|pack)$/;
const TIME_UNIT = /^(days?|weeks?|months?|mo|years?|yrs?|hours?|minutes?|mins?)$/;

// The words, and "word + number" pairs such as "charge 5", that name the model.
export function modelTerms(productName) {
  const words = plain(String(productName).replace(/\([^)]*\)/g, ' ')).split(' ').filter(Boolean);
  const numbers = [];
  words.forEach((w, i) => {
    if (i > 0 && /^\d{1,2}$/.test(w) && !SIZE_UNIT.test(words[i + 1] || '') && !/^\d/.test(words[i - 1])) numbers.push({ word: words[i - 1], number: w });
  });
  const named = words.slice(1).filter((w) => w.length > 1 && !GENERIC.has(w) && !/^\d/.test(w));
  return { numbers, named };
}

const GEN = /\b(?:gen(?:eration)?\.?\s*(\d{1,2})|(\d{1,2})(?:st|nd|rd|th)[\s-]*gen(?:eration)?)\b/gi;
// "12th vs 11th vs 10th Gen" names all three.
const LISTED = /\b(\d{1,2})(?:st|nd|rd|th)\s*(?:,|vs\.?|and|&|or)(?=\s)/gi;
export function generationsIn(text) {
  const gens = [...String(text || '').matchAll(GEN)].map((m) => Number(m[1] || m[2]));
  return gens.length ? [...new Set([...gens, ...[...String(text).matchAll(LISTED)].map((m) => Number(m[1]))])] : [];
}

export function wrongModelReason(productName, { title = '', description = '' }) {
  const { numbers, named } = modelTerms(productName);
  const t = plain(title);
  const all = `${t} ${plain(description)}`;

  // Another number in the same line: "Charge 6" for the Charge 5.
  for (const { word, number } of numbers) {
    if (has(t, `${word} ${number}`)) continue;
    const other = t.match(new RegExp(`(?:^| )${word} (\\d{1,2})(?= |$)(?! (?:days?|weeks?|months?|years?))`));
    if (other) return `the title says “${word} ${other[1]}”, not “${word} ${number}”`;
    if (!has(all, `${word} ${number}`)) return `neither the title nor the description says “${word} ${number}”`;
  }

  // Another generation. Without one in the name, the product is taken to be the
  // first; a later one must be in the product name (or on the allow list).
  const ours = [...generationsIn(productName), ...[...String(productName).matchAll(/\bgen(\d{1,2})/gi)].map((m) => Number(m[1]))]; // also "Gen5detect"
  const inTitle = generationsIn(title);
  const theirs = inTitle.length ? inTitle : generationsIn(String(description).slice(0, 300));
  if (theirs.length && !theirs.some((g) => (ours.length ? ours.includes(g) : g === 1))) {
    return ours.length
      ? `it’s about generation ${theirs.join(', ')}, not ${ours.join(', ')}`
      : `it’s about generation ${theirs.join(', ')}, and the product name doesn’t say which generation this is`;
  }

  // A successor number straight after the model name: "QuietComfort Ultra 2".
  const last = named.at(-1);
  if (last && !numbers.length) {
    const next = t.match(new RegExp(`(?:^| )${last} ([2-9])(?= |$)(?: (\\w+))?`));
    if (next && !TIME_UNIT.test(next[2] || '') && !SIZE_UNIT.test(next[2] || '')) return `the title says “${last} ${next[1]}”`;
  }

  // A word of the model's name that the video never mentions: a "Shark
  // PowerDetect Upright" video for the Shark Stratos Upright.
  // Names are also matched when split up ("Gen 5 Detect" for Gen5detect).
  const parts = all.split(' ');
  const said = new Set(parts.flatMap((w, i) => [w, w + parts[i + 1], w + parts[i + 1] + parts[i + 2]]));
  const missing = named.filter((w) => !said.has(w));
  if (missing.length) return `neither the title nor the description mentions “${missing.join('”, “')}”`;
  return null;
}

const DAY = 864e5;
const PREVIEW_DAYS = 45; // reviewers often get a product some weeks early

// "2026", "2026-11" and "2026-11-05" all work; a partial date means its start.
export function releaseReason(released, published) {
  if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(released || '') || !published) return null;
  const start = Date.parse(released.length === 4 ? `${released}-01-01` : released.length === 7 ? `${released}-01` : released);
  if (Number.isNaN(start) || Date.parse(published) >= start - PREVIEW_DAYS * DAY) return null;
  return `it’s from ${published}, before this model came out (${released})`;
}
