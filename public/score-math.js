// The arithmetic of the score, shared by the audit (src/score.mjs) and the "try a fix" boxes in
// the browser, so the two can never disagree.

/** Percent left of a category after its findings' costs (each a share of 1). */
export const percentLeft = (costs) => Math.max(0, Math.round(100 * (1 - costs.reduce((a, c) => a + c, 0))));

/** The total out of 100, before rounding, over the categories that could be measured. */
export function exactTotal(categories) {
  const seen = categories.filter((c) => c.percent !== null);
  return (100 * seen.reduce((a, c) => a + (c.percent * c.weight) / 100, 0)) / seen.reduce((a, c) => a + c.weight, 0);
}

/**
 * The categories as they would be with some findings fixed. costs: { F1: 0.35 } for the findings
 * with a known cost. Only categories that have such a finding change.
 */
export const withFixes = (categories, costs, fixed) =>
  categories.map((c) => {
    const ids = c.findings.filter((id) => id in costs);
    return ids.some((id) => fixed.includes(id)) ? { ...c, percent: percentLeft(ids.filter((id) => !fixed.includes(id)).map((id) => costs[id])) } : c;
  });
