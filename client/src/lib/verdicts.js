import { computeVerdict } from './score';

const files = import.meta.glob('../data/verdicts/*.json', { eager: true, import: 'default' });

const all = Object.values(files)
  .map((v) => ({ ...v, computed: computeVerdict(v) }))
  .sort((a, b) => (b.published || '').localeCompare(a.published || ''));

export const getAllVerdicts = () => all;
export const getVerdict = (slug) => all.find((v) => v.slug === slug);
export const getVerdictsIn = (category, subcategory) =>
  all.filter((v) => v.category === category && (!subcategory || v.subcategory === subcategory));

// Old review slugs that are hidden while they are rebuilt with sources.
const legacyFiles = import.meta.glob('../data/legacy/reviews/*.json', { eager: true, import: 'default' });
const legacyTitles = Object.fromEntries(
  Object.values(legacyFiles).map((r) => [r.slug ?? r.id, r.title])
);
export const getLegacyTitle = (slug) => legacyTitles[slug];

export function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const opts = { year: 'numeric', month: 'long', ...(d ? { day: 'numeric' } : {}) };
  if (!m) return String(y);
  return new Date(Date.UTC(y, m - 1, d || 1)).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });
}
