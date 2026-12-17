// Published "common problems" articles (src/data/problems/<verdict-slug>.json).
// Only articles whose verdict is live are shown.
import { getVerdict } from './verdicts';

const files = import.meta.glob('../data/problems/*.json', { eager: true, import: 'default' });

const all = Object.values(files)
  .filter((p) => getVerdict(p.slug))
  .sort((x, y) => (y.published || '').localeCompare(x.published || ''));

export const getAllProblems = () => all;
export const getProblems = (slug) => all.find((p) => p.slug === slug);
