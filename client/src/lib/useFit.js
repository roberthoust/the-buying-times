// The approved AI rankings of how well each product fits each use
// (src/data/useFit/<type>.json, see useFitSchema.js).
const files = import.meta.glob('../data/useFit/*.json', { eager: true, import: 'default' });
const all = Object.values(files);

export const getUseFits = () => all;
export const getUseFit = (type) => all.find((f) => f.type === type) || null;
