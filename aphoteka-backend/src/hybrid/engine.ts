import { BadRequestException } from '@nestjs/common';
import { discountedUnitPrice } from '../products/unit-price';
import type { Product } from '../products/schemas/product.schema';
import type { FilterField } from '../filter-fields/schemas/filter-field.schema';

// DO-01–10. Automatic keys never fall back to custom or manufacturer data.
export const native = [
  ['category', 'კატეგორია', 'multi'],
  ['brand', 'ბრენდი', 'multi'],
  ['manufacturerCountry', 'მწარმოებელი ქვეყანა', 'multi'],
  ['activeIngredient', 'მოქმედი ნივთიერება', 'multi'],
  ['strength', 'დოზირება', 'multi'],
  ['dosageForm', 'გამოშვების ფორმა', 'multi'],
  ['prescriptionRequired', 'რეცეპტის საჭიროება', 'boolean'],
  ['packageWeightKg', 'შეფუთვის წონა (კგ)', 'range'],
  ['price', 'ფასი', 'range'],
  ['availability', 'ხელმისაწვდომობა', 'boolean'],
  ['discount', 'ფასდაკლება (%)', 'range'],
] as const;
export const reserved = new Set<string>([
  ...native.map((a) => a[0]),
  'country',
  'prescription',
  'promotional',
  'manufacturer',
]);
export const validKey = (k: string) =>
  /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(k) && !(k in Object.prototype);
export type Group = { uid: string; parent?: string; name: string };
export type Rule = {
  uid: string;
  enabled: boolean;
  required: boolean;
  order: number;
  visible: boolean;
};
export type Field = Pick<
  FilterField,
  'key' | 'type' | 'label' | 'options' | 'sortOrder' | 'isActive'
> & {
  rules?: Rule[];
  automatic?: boolean;
  unit?: string;
  visible?: boolean;
  aliases?: Record<string, string>;
};
export type Row = Partial<Product> & {
  _id?: unknown;
  sku: string;
  price: number;
  name: string;
};
export type Query = {
  page?: number;
  limit?: number;
  categoryUids?: string[];
  filters?: Record<string, unknown>;
  search?: string;
  sort?: string;
  warehouse?: string;
};
const fail = (key: string): never => {
  throw new BadRequestException('Invalid filter: ' + key);
};
const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
const fold = (s: string) => clean(s).toLowerCase();
const norm = (v: unknown) => (typeof v === 'string' ? fold(v) : v);
const populated = (v: unknown) =>
  v != null &&
  (typeof v !== 'string' || !!v.trim()) &&
  (!Array.isArray(v) || v.length > 0);
export function definitions(fields: Field[]) {
  const result: Field[] = native.map(([key, label, type], sortOrder) => {
    const stored = fields.find((f) => f.key === key && f.automatic);
    return {
      ...stored,
      key,
      type,
      label: stored?.label || label,
      sortOrder: stored?.sortOrder ?? sortOrder,
      isActive: stored?.isActive ?? true,
      options: [],
      automatic: true,
    };
  });
  return [
    ...result,
    ...fields.filter(
      (f) => validKey(f.key) && !reserved.has(f.key) && !f.automatic,
    ),
  ];
}
// CAT-01–13. Names can contain slashes. Invalid paths stay unclassified.
export function hierarchy(groups: Group[]) {
  const nodes = new Map<string, Group>();
  const duplicate = new Set<string>();
  for (const g of groups) {
    if (nodes.has(g.uid)) duplicate.add(g.uid);
    nodes.set(g.uid, g);
  }
  for (const uid of duplicate) nodes.delete(uid);
  const paths = new Map<string, string[]>();
  for (const g of groups) {
    const seen = new Set<string>();
    let id: string | undefined = g.uid;
    while (id) {
      if (!nodes.has(id) || seen.has(id)) {
        seen.clear();
        break;
      }
      seen.add(id);
      id = nodes.get(id)?.parent;
    }
    if (seen.size) paths.set(g.uid, [...seen].reverse());
  }
  return { paths, nodes };
}
export function resolve(f: Field, path: string[]) {
  const rule = (f.rules || [])
    .filter((r) => r.uid === '*' || path.includes(r.uid))
    .sort((a, b) => path.indexOf(b.uid) - path.indexOf(a.uid))[0];
  return {
    enabled: f.isActive && (rule?.enabled ?? !f.rules?.length),
    required: rule?.required ?? false,
    order: rule?.order ?? f.sortOrder,
    visible: f.visible !== false && (rule?.visible ?? true),
    from: rule?.uid ?? '*',
  };
}
export function completion(
  fields: Field[],
  path: string[],
  values: Record<string, unknown>,
) {
  const applicable = fields.filter(
    (f) => !f.automatic && resolve(f, path).enabled,
  );
  const required = applicable.filter((f) => resolve(f, path).required);
  const missing = required
    .filter((f) => !populated(values[f.key]) || !validValue(f, values[f.key]))
    .map((f) => f.key);
  return {
    required: required.length,
    missing,
    completed: required.length - missing.length,
    applicable: applicable.map((f) => f.key),
  };
}
function validValue(f: Field, v: unknown) {
  const choice = (x: unknown) => typeof x === 'string' && f.options.includes(x);
  return f.type === 'range'
    ? Number.isFinite(v)
    : f.type === 'boolean'
      ? typeof v === 'boolean'
      : f.type === 'multi'
        ? Array.isArray(v) && v.every(choice) && new Set(v).size === v.length
        : choice(v);
}
// CF-04–14. Null is an explicit removal. A missing key is a no-op.
export function changes(
  fields: Field[],
  path: string[],
  input: Record<string, unknown>,
) {
  const set: Record<string, unknown> = {},
    unset: Record<string, 1> = {};
  for (const [k, v] of Object.entries(input)) {
    const f = fields.find((x) => x.key === k);
    if (
      !validKey(k) ||
      !f ||
      f.automatic ||
      reserved.has(k) ||
      !resolve(f, path).enabled
    )
      return fail(k);
    const key = 'filterValues.' + k;
    if (v === null || (f.type === 'multi' && Array.isArray(v) && !v.length)) {
      unset[key] = 1;
      continue;
    }
    if (!validValue(f, v)) fail(k);
    set[key] = v;
  }
  return {
    ...(Object.keys(set).length ? { $set: set } : {}),
    ...(Object.keys(unset).length ? { $unset: unset } : {}),
  };
}
export function automatic(p: Row, path: string[], warehouse?: string) {
  const stock = warehouse
    ? p.balanceStockBreakdown?.filter(
        (w) => w.balanceWarehouseUuid === warehouse,
      )
    : undefined;
  const qty = stock
    ? stock.reduce((s, w) => s + Math.max(0, w.quantity - w.reserve), 0)
    : p.quantity == null
      ? undefined
      : Math.max(0, p.quantity - (p.reservedQuantity || 0));
  const price = discountedUnitPrice(p, p.price);
  return {
    category: path,
    brand: p.productNameBrand,
    manufacturerCountry: p.countryOfOrigin,
    activeIngredient: p.activeIngredients,
    strength: p.strength,
    dosageForm: p.dosageForm,
    prescriptionRequired: p.balanceRx,
    packageWeightKg: p.packageWeightKg,
    price,
    availability: qty == null ? undefined : qty > 0,
    discount: p.price ? Math.round(10000 * (1 - price / p.price)) / 100 : 0,
  };
}
function values(f: Field, v: unknown) {
  const out = new Map<unknown, string | boolean | number>();
  for (const raw of Array.isArray(v) ? v : [v]) {
    if (!populated(raw)) continue;
    if (
      (f.type === 'boolean' && typeof raw !== 'boolean') ||
      (f.type === 'range' && typeof raw !== 'number') ||
      (['multi', 'select'].includes(f.type) && typeof raw !== 'string')
    )
      continue;
    if (typeof raw === 'string') {
      const s = clean(raw);
      if (!s || /^(?:-|n\/a|null|undefined)$/i.test(s)) continue;
      const value = f.aliases && Object.hasOwn(f.aliases, s) ? f.aliases[s] : s;
      if (f.automatic || f.options.includes(value)) out.set(norm(value), value);
    } else if (
      typeof raw === 'boolean' ||
      (typeof raw === 'number' && Number.isFinite(raw))
    )
      out.set(raw, raw);
  }
  return out;
}
export function search(
  products: Row[],
  groups: Group[],
  fields: Field[],
  q: Query,
) {
  const { paths, nodes } = hierarchy(groups);
  const active = fields.filter((f) => f.isActive && f.visible !== false);
  const selections = new Map<
    string,
    (v: ReturnType<typeof values>) => boolean
  >();
  const filters = { ...q.filters };
  if (q.categoryUids?.length) filters.category = q.categoryUids;
  for (const [k, v] of Object.entries(filters)) {
    const f = active.find((x) => x.key === k);
    if (!f) return fail(k);
    if (f.type === 'range') {
      if (
        !v ||
        typeof v !== 'object' ||
        Array.isArray(v) ||
        !Object.keys(v).length ||
        Object.keys(v).some(
          (key) => !['min', 'max'].includes(key) || !Number.isFinite(v[key]),
        )
      )
        fail(k);
      const { min = -Infinity, max = Infinity } = v as {
        min?: number;
        max?: number;
      };
      if (min > max) fail(k);
      selections.set(k, (vs) =>
        [...vs.keys()].some(
          (n) => typeof n === 'number' && n >= min && n <= max,
        ),
      );
    } else {
      const a = Array.isArray(v) ? v : [v];
      if (
        a.length > 200 ||
        a.some((x) =>
          f.type === 'boolean'
            ? typeof x !== 'boolean'
            : typeof x !== 'string' ||
              !x.trim() ||
              x.length > 255 ||
              (k === 'category'
                ? !paths.has(x)
                : !f.automatic && !f.options.includes(x)),
        )
      )
        fail(k);
      if (a.length) selections.set(k, (vs) => a.some((x) => vs.has(norm(x))));
    }
  }
  const counts = active.map(
    () => new Map<unknown, { value: unknown; count: number }>(),
  );
  const orders = active.map(() => Infinity);
  const result: Array<{
    id: string;
    sku: string;
    name: string;
    price: number;
    imageUrl?: string;
    productNameBrand?: string;
    quantity?: number;
    category?: string;
  }> = [];
  const ruleCache = new Map<string, ReturnType<typeof resolve>[]>();
  const text = fold(q.search || '');
  for (const p of products) {
    if (
      p.active === false ||
      p.sku === '000022' ||
      (text &&
        ![p.name, p.sku, p.barcode].some((v) => v && fold(v).includes(text)))
    )
      continue;
    const path = paths.get(p.balanceCategoryUid?.toLowerCase() || '') || [];
    const derived = automatic(p, path, q.warehouse);
    const uid = path.at(-1) || '';
    let rules = ruleCache.get(uid);
    if (!rules) {
      rules = active.map((f) => resolve(f, path));
      ruleCache.set(uid, rules);
    }
    const applicable = rules;
    const vs = active.map((f, i) => {
      const r = applicable[i];
      if (!r.enabled || !r.visible)
        return new Map<unknown, string | boolean | number>();
      orders[i] = Math.min(orders[i], r.order);
      return values(f, f.automatic ? derived[f.key] : p.filterValues?.[f.key]);
    });
    const failed = active.filter(
      (f, i) => selections.has(f.key) && !selections.get(f.key)!(vs[i]),
    );
    if (failed.length > 1) continue;
    if (!failed.length)
      result.push({
        id: String(p._id),
        sku: p.sku,
        name: p.name,
        price: derived.price,
        imageUrl: p.imageUrl,
        productNameBrand: p.productNameBrand,
        quantity: q.warehouse
          ? (p.balanceStockBreakdown
              ?.filter((w) => w.balanceWarehouseUuid === q.warehouse)
              .reduce((s, w) => s + Math.max(0, w.quantity - w.reserve), 0) ??
            0)
          : p.quantity == null
            ? undefined
            : Math.max(0, p.quantity - (p.reservedQuantity || 0)),
        category: path.map((uid) => nodes.get(uid)?.name).join(' › '),
      });
    active.forEach((f, i) => {
      if (failed.length && failed[0] !== f) return;
      for (const [k, value] of vs[i]) {
        const old = counts[i].get(k);
        if (old) old.count++;
        else counts[i].set(k, { value, count: 1 });
      }
    });
  }
  const facets = active
    .map((f, i) => {
      const selected = filters[f.key];
      const map = counts[i];
      if (f.type !== 'range' && selected !== undefined)
        for (const value of Array.isArray(selected) ? selected : [selected])
          if (!map.has(norm(value))) map.set(norm(value), { value, count: 0 });
      const common = {
        key: f.key,
        label: f.label,
        source: f.automatic ? 'balance' : 'custom',
        type: f.type,
        unit: f.unit,
        order: Number.isFinite(orders[i]) ? orders[i] : f.sortOrder,
      };
      if (f.type === 'range') {
        const nums = Array.from(map.keys(), Number).sort((a, b) => a - b);
        return { ...common, min: nums[0], max: nums.at(-1), options: [] };
      }
      const options = [...map.values()].map((o) => ({
        ...o,
        label:
          f.key === 'category'
            ? paths
                .get(String(o.value))
                ?.map((uid) => nodes.get(uid)?.name)
                .join(' › ')
            : undefined,
      }));
      options.sort(
        (a, b) =>
          f.options.indexOf(String(a.value)) -
            f.options.indexOf(String(b.value)) ||
          String(a.label ?? a.value).localeCompare(
            String(b.label ?? b.value),
            'ka',
          ),
      );
      return { ...common, options };
    })
    .filter(
      (f) =>
        f.options.length ||
        ('min' in f && f.min !== undefined) ||
        selections.has(f.key),
    )
    .sort((a, b) => a.order - b.order);
  result.sort(
    (a, b) =>
      (q.sort === 'price-asc'
        ? a.price - b.price
        : q.sort === 'price-desc'
          ? b.price - a.price
          : q.sort === 'name'
            ? a.name.localeCompare(b.name, 'ka')
            : 0) || a.sku.localeCompare(b.sku),
  );
  const { page = 1, limit = 24 } = q;
  return {
    products: result.slice((page - 1) * limit, page * limit),
    total: result.length,
    page,
    limit,
    facets,
  };
}
