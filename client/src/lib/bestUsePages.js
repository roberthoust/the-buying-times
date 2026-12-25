// The site's "Best X for a use" pages, built once from the published data.
import { getAllVerdicts } from './verdicts';
import { bestUsePages, groupByType, ranksForProduct } from './bestUse';
import { categoryOf, subcategoryName } from './site';
import { getUseFits } from './useFit';
import mapping from '../data/finder.json';

const pages = bestUsePages(mapping, getUseFits(), getAllVerdicts());

export const getBestUsePages = () => pages;
export const getBestUsePage = (slug) => pages.find((p) => p.slug === slug);
export const bestUsePagesFor = (type) => pages.filter((p) => p.type === type);
export const bestUsePagesByType = () => groupByType(pages);
export const productRanks = (slug) => ranksForProduct(pages, slug);
export const typeName = (type) => subcategoryName(categoryOf(type), type) || type;
export const bestUsePageFor = (type, useId) => pages.find((p) => p.type === type && p.useId === useId);
