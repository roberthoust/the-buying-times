// The site's own search index, built once from the published data.
import { getAllVerdicts } from './verdicts';
import { getAllComparisons } from './comparisons';
import { getBestGuides } from './best';
import { getAllProblems } from './problems';
import { getShownUses } from './bestUsePages';
import { CATEGORIES, subcategoryName } from './site';
import { buildSearchIndex, searchIndex } from './search';

const index = buildSearchIndex({
  verdicts: getAllVerdicts(),
  comparisons: getAllComparisons(),
  guides: getBestGuides(),
  usePages: getShownUses(),
  problems: getAllProblems(),
  categoryName: (v) => CATEGORIES[v.category]?.name || '',
  subName: (v) => subcategoryName(v.category, v.subcategory) || '',
});

export const searchSite = (query, limit) => searchIndex(index, query, limit);
