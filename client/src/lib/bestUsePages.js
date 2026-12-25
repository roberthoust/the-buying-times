// The site's "Best X for a use" pages, built once from the published data.
import { getAllVerdicts } from './verdicts';
import { bestUsePages } from './bestUse';
import { getUseFits } from './useFit';
import mapping from '../data/finder.json';

const pages = bestUsePages(mapping, getUseFits(), getAllVerdicts());

export const getBestUsePages = () => pages;
export const getBestUsePage = (slug) => pages.find((p) => p.slug === slug);
export const bestUsePagesFor = (type) => pages.filter((p) => p.type === type);
export const bestUsePageFor = (type, useId) => pages.find((p) => p.type === type && p.useId === useId);
