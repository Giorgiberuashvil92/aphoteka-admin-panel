// SPEC-002 F10. Offline only. Takes a sanitized JSON export on stdin.
// The dry run never connects to MongoDB or Balance or alters the source.
const { readFileSync } = require('node:fs');
const { reserved, hierarchy } = require('../dist/hybrid/engine.js');
const { createHash } = require('node:crypto');
const digest = (x) =>
  createHash('sha256').update(JSON.stringify(x)).digest('hex');
function inventory(input) {
  const { products, fields, groups } = input;
  const { paths } = hierarchy(groups);
  const affected = products
    .map((p) => {
      const conflicts = Object.keys(p.filterValues || {}).filter((k) =>
        reserved.has(k),
      );
      const missingGroup = !paths.has(
        (p.balanceCategoryUid || '').toLowerCase(),
      );
      return { sku: p.sku, conflicts, missingGroup };
    })
    .filter((p) => p.conflicts.length || p.missingGroup);
  return {
    mode: 'dry-run',
    sourceHash: digest(input),
    productCount: products.length,
    affected,
    invalidGroups: groups.filter((g) => !paths.has(g.uid)).map((g) => g.uid),
    reviewDefinitions: fields
      .filter((f) => !f.automatic && reserved.has(f.key))
      .map((f) => f.key),
  };
}
// Only explicitly reviewed custom renames are supported. Never migrate native keys.
function plan(input, pairs) {
  const next = structuredClone(input);
  for (const [from, to] of Object.entries(pairs)) {
    if (
      !next.fields.some((f) => f.key === from && !f.automatic) ||
      reserved.has(from) ||
      reserved.has(to) ||
      !require('../dist/hybrid/engine.js').validKey(to) ||
      next.fields.some((f) => f.key === to)
    )
      throw Error('Unapproved key or collision');
    for (const p of next.products) {
      const v = p.filterValues || {};
      if (Object.hasOwn(v, to)) throw Error('Value collision');
      if (Object.hasOwn(v, from)) {
        v[to] = v[from];
        delete v[from];
      }
    }
    next.fields.find((f) => f.key === from).key = to;
  }
  return {
    next,
    before: structuredClone(input),
    afterHash: digest(next),
    beforeHash: digest(input),
  };
}
function rollback(current, change) {
  if (
    digest(current) !== change.afterHash ||
    digest(change.before) !== change.beforeHash
  )
    throw Error('Snapshot changed');
  return structuredClone(change.before);
}
module.exports = { inventory, plan, rollback };
if (require.main === module) {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  const mode = process.argv[2] || 'inventory';
  const result =
    mode === 'inventory'
      ? inventory(input)
      : mode === 'plan'
        ? plan(input.snapshot, input.renames)
        : mode === 'rollback'
          ? rollback(input.current, input.change)
          : null;
  if (!result) throw Error('Use inventory, plan or rollback');
  console.log(JSON.stringify(result, null, 2));
}
