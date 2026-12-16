// Minimal robots.txt check. A source is dropped when the site's robots.txt
// disallows its path for Anthropic's crawlers or for all crawlers.
const AGENTS = ['claudebot', 'claude-user', 'anthropic-ai', '*'];

export function parseRobots(text) {
  const groups = [];
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key === 'user-agent') {
      if (!current || current.rules.length) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if ((key === 'disallow' || key === 'allow') && current) {
      current.rules.push({ allow: key === 'allow', path: value });
    }
  }
  return groups;
}

function matches(pattern, path) {
  if (!pattern) return false;
  const anchored = pattern.endsWith('$');
  const body = (anchored ? pattern.slice(0, -1) : pattern).split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp(`^${body}${anchored ? '$' : ''}`).test(path);
}

// True when the path may be read. Most specific (longest) matching rule wins.
export function isAllowed(groups, path) {
  for (const agent of AGENTS) {
    const group = groups.find((g) => g.agents.includes(agent));
    if (!group) continue;
    let best = null;
    for (const rule of group.rules) {
      if (matches(rule.path, path) && (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow))) {
        best = rule;
      }
    }
    if (best && !best.allow) return false;
  }
  return true;
}

const cache = new Map();
export async function robotsAllows(url, fetchImpl = fetch) {
  const u = new URL(url);
  if (!cache.has(u.origin)) {
    cache.set(u.origin, (async () => {
      try {
        const res = await fetchImpl(`${u.origin}/robots.txt`, { signal: AbortSignal.timeout(8000) });
        return res.ok ? parseRobots(await res.text()) : [];
      } catch {
        return [];
      }
    })());
  }
  return isAllowed(await cache.get(u.origin), u.pathname + u.search);
}
