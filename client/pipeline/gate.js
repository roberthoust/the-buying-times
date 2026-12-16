// The publish gate. A draft can only be approved when this says ready.
import { MIN_EXPERTS, MIN_OWNER_OPINIONS, computeVerdict } from '../src/lib/score.js';

export function gateFor(verdict, { problems = [], factCheck = { issues: [] } } = {}) {
  const v = computeVerdict(verdict);
  const reasons = [];
  if (v.expertCount < MIN_EXPERTS) reasons.push(`Only ${v.expertCount} scored expert reviews (need ${MIN_EXPERTS}).`);
  if (v.ownerCount < MIN_OWNER_OPINIONS) reasons.push(`Only ${v.ownerCount} owner opinions (need ${MIN_OWNER_OPINIONS}).`);
  if (problems.length) reasons.push(`${problems.length} format problem(s) in the verdict file.`);
  const errors = (factCheck.issues || []).filter((i) => i.severity === 'error');
  if (errors.length) reasons.push(`${errors.length} fact-check error(s) to fix.`);
  if (!verdict.amazon?.asin && !verdict.amazon?.url) reasons.push('No Amazon ASIN, so there is no buy link.');
  return { ready: reasons.length === 0, reasons, score: v.score, label: v.label, expertCount: v.expertCount, ownerCount: v.ownerCount };
}
