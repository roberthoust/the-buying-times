// The site's "Best X for a use" rankings, built once from the published data:
// some have their own page, the rest are sections of /best/<type> (bestUse.js).
import { getAllVerdicts } from './verdicts';
import { groupByType, ranksForProduct, shownUses } from './bestUse';
import { categoryOf, subcategoryName } from './site';
import { getUseFits } from './useFit';
import mapping from '../data/finder.json';

const uses = shownUses(mapping, getUseFits(), getAllVerdicts());

export const getShownUses = () => uses;
export const getBestUsePages = () => uses.filter((u) => u.live);
export const getBestUsePage = (slug) => uses.find((u) => u.live && u.slug === slug);
export const usesFor = (type) => uses.filter((u) => u.type === type);
export const sectionsFor = (type) => uses.filter((u) => !u.live && u.type === type);
export const getUseSection = (slug) => uses.find((u) => !u.live && u.slug === slug);
export const usesByType = () => groupByType(uses);
export const productRanks = (slug) => ranksForProduct(uses, slug);
export const typeName = (type) => subcategoryName(categoryOf(type), type) || type;
export const shownUseFor = (type, useId) => uses.find((u) => u.type === type && u.useId === useId);
