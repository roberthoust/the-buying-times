// Who owns each review site. Several sites can belong to one company, so three
// outlets are not always three independent opinions. A site that isn't listed
// counts as its own publisher. Sources (Dec 2026): the futureplc.com brand
// list, Wikipedia's Future plc page, and Adweek on Laptop Mag.
const PUBLISHERS = {
  'Future plc': ['techradar.com', 'tomsguide.com', 'tomshardware.com', 'whathifi.com', 't3.com', 'homesandgardens.com', 'idealhome.co.uk', 'gamesradar.com', 'pcgamer.com',
    'itpro.com', 'laptopmag.com', 'musicradar.com', 'digitalcameraworld.com', 'androidcentral.com', 'windowscentral.com', 'imore.com'],
};

const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const on = (host, site) => host === site || host.endsWith(`.${site}`);

export function publisherOf(url) {
  const host = hostOf(url);
  const owner = Object.entries(PUBLISHERS).find(([, sites]) => sites.some((s) => on(host, s)));
  return owner ? owner[0] : host;
}

// The one publisher behind every review, or null when there are several.
export function onlyPublisher(reviews) {
  const names = new Set(reviews.map((r) => publisherOf(r.url)));
  return names.size === 1 ? [...names][0] : null;
}

export const sitesOf = (publisher) => PUBLISHERS[publisher] || [publisher];
