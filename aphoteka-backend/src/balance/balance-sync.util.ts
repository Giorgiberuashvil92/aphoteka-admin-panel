/** Balance ItemsSeries API row (admin `balanceSync.ts`-ის ანალოგი) */
export type BalanceItemsSeriesApiRow = {
  uid: string;
  Item: string;
  Name: string;
  ValidUntil: string;
  SeriesNumber: string;
  ExtCode: string;
  AdditionalRequisites1: string;
};

/** Balance → Mongo სინქის payload */
export type BalanceSyncProductPatch = Record<string, unknown>;

/** Balance პასუხიდან Items მასივის ამოღება (Items, value, Value, Source, data, Rows ან root მასივი) */
export function getBalanceItems(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return data as Record<string, unknown>[];
  if (data && typeof data === 'object') {
    const o = data as Record<string, unknown>;
    if (Array.isArray(o.Items)) return o.Items as Record<string, unknown>[];
    if (Array.isArray(o.value)) return o.value as Record<string, unknown>[];
    if (Array.isArray(o.Value)) return o.Value as Record<string, unknown>[];
    /** Exchange/Prices დოკუმენტაცია: პასუხი ხშირად `{ Source: [ { PriceType, Item, Currency, Price } ] }` */
    if (Array.isArray(o.Source)) return o.Source as Record<string, unknown>[];
    const flatArrayKeys = [
      'data',
      'Data',
      'result',
      'Result',
      'Rows',
      'rows',
      'Records',
      'records',
    ] as const;
    for (const k of flatArrayKeys) {
      const v = o[k];
      if (Array.isArray(v)) return v as Record<string, unknown>[];
    }
    for (const k of ['value', 'Value', 'data', 'Data'] as const) {
      const inner = o[k];
      if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
        const nested = getBalanceItems(inner);
        if (nested.length > 0) return nested;
      }
    }
    /** ერთი ItemsSeries ჩანაწერი ობიექტად (არა მასივი) */
    const u = getStr(o, 'uid', 'UID', 'UUID', 'Uuid');
    if (
      u &&
      (o.Item != null ||
        o.SeriesNumber != null ||
        o.ValidUntil != null ||
        (typeof o.Name === 'string' && o.Name.length > 0))
    ) {
      return [o];
    }
  }
  return [];
}

/** ItemsSeries `ValidUntil` — სტრინგი უცვლელად; `Date` → ლოკალური `YYYY-MM-DDTHH:mm:ss` (არა `toISOString()` UTC). */
function itemsSeriesValidUntilAsBalanceString(
  row: Record<string, unknown>,
): string {
  for (const k of [
    'ValidUntil',
    'ValidTo',
    'validUntil',
    'ShelfLifeEnd',
  ] as const) {
    const v = row[k];
    if (v === null || v === undefined || v === '') continue;
    if (typeof v === 'string') return v;
    if (v instanceof Date) {
      const d = v;
      const p = (n: number) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
    }
    return String(v);
  }
  return '';
}

/**
 * ItemsSeries ნელი პასუხი → ერთიანი მასივი იმავე ველებით, რაც Balance JSON-შია (ყველა string).
 * `ValidUntil` — იგივე ტექსტი რაც JSON-შია (მაგ. `2023-12-31T00:00:00`).
 */
export function normalizeBalanceItemsSeriesApiRows(
  data: unknown,
): BalanceItemsSeriesApiRow[] {
  const rows = getBalanceItems(data);
  return rows.map((row) => ({
    uid: getStr(row, 'uid', 'UID', 'UUID', 'Uuid'),
    Item: getStr(row, 'Item', 'item'),
    Name: getStr(row, 'Name', 'name', 'Presentation', 'Description'),
    ValidUntil: itemsSeriesValidUntilAsBalanceString(row),
    SeriesNumber: getStr(
      row,
      'SeriesNumber',
      'SerialNumber',
      'SerieNumber',
      'SeriesName',
      'Number',
    ),
    ExtCode: getStr(row, 'ExtCode', 'extCode'),
    AdditionalRequisites1: getStr(
      row,
      'AdditionalRequisites1',
      'additionalRequisites1',
      'AdditionalRequisite1',
    ),
  }));
}

export function getBalancePricesRows(data: unknown): Record<string, unknown>[] {
  return getBalanceItems(data);
}

export function getItemUuid(item: Record<string, unknown>): string | undefined {
  const v = getStr(
    item,
    'uid',
    'UID',
    'Ref',
    'UUID',
    'Id',
    'uuid',
    'ref',
    'ItemRef',
    'NomenclatureRef',
    'ProductRef',
    /** ფასის ჩანაწერში ნომენკლატურის ბმა */
    'Item',
  );
  return v || undefined;
}

/** Items ფიდიდან: ნომენკლატურის `uid` → სახელი (Exchange/Stocks `Item` ველთან) */
export function buildBalanceItemNameByUid(
  itemRows: Record<string, unknown>[],
): Map<string, string> {
  const m = new Map<string, string>();
  for (const row of itemRows) {
    const uid = getItemUuid(row);
    if (!uid) continue;
    const name = getStr(row, 'Name', 'FullName') || uid;
    m.set(uid, name);
  }
  return m;
}

export function buildPriceByUuid(
  pricesRows: Record<string, unknown>[],
): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of pricesRows) {
    const uuid = getItemUuid(row);
    if (!uuid) continue;
    const price = getNum(row, 'Price', 'price', 'Value', 'Cost', 'UnitPrice');
    map.set(uuid, price);
  }
  return map;
}

/** Exchange/Discounts — ერთი ნომენკლატურაზე (უკანასკნელი არაცარიელი ხაზი იგებს) */
export type BalanceDiscountForItem = {
  balanceDiscountUid?: string;
  balanceDiscountName?: string;
  balanceDiscountPercent?: number;
  balanceDiscountAmount?: number;
  balanceDiscountRulePercent?: number;
  balanceDiscountRuleAmount?: number;
  balanceDiscountCondition?: string;
  balanceDiscountStartDate?: string;
  balanceDiscountEndDate?: string;
  balanceDiscountSchedule?: string;
  balanceDiscountComments?: string;
  balanceDiscountMinOrderAmount?: number;
  balanceLoyaltyCardType?: string;
  balancePointsAccrualMethod?: string;
  balancePointsValue?: number;
};

/** Balance Discounts API — ხშირად მასივი წესებისა `Items: [{ Item: guid }]`, `Percentage`, `Code` */
export type BalanceDiscountMaps = {
  byItemUid: Map<string, BalanceDiscountForItem>;
  /** `Items: []` — „უპირობოდ"; სინქში ფოლბექი ნომენკლატურაზე სპეციფიკური წესის გარეშე */
  unconditional?: BalanceDiscountForItem;
};

function getOptionalNum(
  item: Record<string, unknown>,
  ...keys: string[]
): number | undefined {
  for (const k of keys) {
    const v = item[k];
    if (v === null || v === undefined || v === '') continue;
    const n = Number(String(v).replace(/\s|\u00a0/g, '').replace(',', '.'));
    if (!Number.isNaN(n)) return n;
  }
  return undefined;
}

/**
 * Discounts ხაზზე ნომენკლატურის GUID — არა ჩანაწერის `uid` (რომელიც ფასდაკლების id-იც შეიძლება იყოს).
 */
function nomenclatureUidFromDiscountRow(
  row: Record<string, unknown>,
): string | undefined {
  const flat = getStr(
    row,
    'Item',
    'item',
    'ItemRef',
    'NomenclatureRef',
    'ProductRef',
    'Nomenclature',
    'nomenclature',
    'Product',
    'product',
  );
  if (flat && /^[0-9a-f-]{36}$/i.test(flat)) return flat;
  for (const k of ['Item', 'Nomenclature', 'Product', 'item'] as const) {
    const nested = row[k];
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      const u = getStr(
        nested as Record<string, unknown>,
        'uid',
        'UID',
        'Ref',
        'UUID',
        'Uuid',
      );
      if (u && /^[0-9a-f-]{36}$/i.test(u)) return u;
    }
  }
  return undefined;
}

/** `DD.MM.YYYY` / ცარიელი — თუ პერიოდი მითითებულია და დღეს გარეთაა, წესი გამორთულად ჩაითვლება */
function balanceDiscountRuleActiveByPeriod(
  row: Record<string, unknown>,
): boolean {
  const start = getStr(row, 'StartDate', 'startDate');
  const end = getStr(row, 'EndDate', 'endDate');
  if (!start && !end) return true;
  const parseDdMmYyyy = (s: string): Date | undefined => {
    const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s.trim());
    if (!m) return undefined;
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    return Number.isNaN(d.getTime()) ? undefined : d;
  };
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  if (start) {
    const ds = parseDdMmYyyy(start);
    if (ds && now < ds) return false;
  }
  if (end) {
    const de = parseDdMmYyyy(end);
    if (de) {
      de.setHours(23, 59, 59, 999);
      if (now > de) return false;
    }
  }
  return true;
}

function balanceDiscountRuleIsActiveFlag(
  row: Record<string, unknown>,
): boolean {
  const v = String(row.IsActive ?? row.isActive ?? 'true')
    .trim()
    .toLowerCase();
  return v === 'true' || v === '1' || v === 'yes';
}

function balanceDiscountCondition(row: Record<string, unknown>): string {
  return getStr(row, 'DiscountCondition', 'discountCondition')
    .trim()
    .toLowerCase();
}

function balanceDiscountAppliesUnconditionally(
  row: Record<string, unknown>,
): boolean {
  const condition = balanceDiscountCondition(row);
  return !condition || condition === 'უპირობოდ';
}

function scheduleTextFromDiscountRow(row: Record<string, unknown>): string {
  const raw = row.Schedule ?? row.schedule ?? row.ScheduleDescription;
  const rows = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return rows
    .map((value) => {
      if (!value || typeof value !== 'object') return String(value);
      const rec = value as Record<string, unknown>;
      const weekDay = getStr(rec, 'WeekDay', 'weekDay');
      const start = getStr(rec, 'StartPeriod', 'startPeriod');
      const end = getStr(rec, 'EndPeriod', 'endPeriod');
      const chosen = getStr(rec, 'IsChosen', 'isChosen').toLowerCase();
      return [
        weekDay || 'დღე',
        start || end ? `${start || '00:00:00'}-${end || '23:59:59'}` : '',
        chosen === 'yes' || chosen === 'true' || chosen === '1'
          ? ''
          : 'არ არის არჩეული',
      ]
        .filter(Boolean)
        .join(' · ');
    })
    .join('; ');
}

function percentFromDiscountRuleRow(
  row: Record<string, unknown>,
): number | undefined {
  const pctRaw = getOptionalNum(
    row,
    'Percentage',
    'percentage',
    'DiscountPercent',
    'discountPercent',
    'PercentDiscount',
    'percentDiscount',
    'Percent',
    'percent',
  );
  if (pctRaw !== undefined && pctRaw > 0) {
    if (pctRaw > 0 && pctRaw <= 1) return Math.round(pctRaw * 100);
    if (pctRaw <= 100) return Math.round(pctRaw);
  }
  const discVal = getOptionalNum(row, 'Discount', 'discount');
  if (discVal !== undefined && discVal > 0 && discVal <= 100)
    return Math.round(discVal);
  return undefined;
}

function discountEntryFromRuleRow(
  row: Record<string, unknown>,
): BalanceDiscountForItem | undefined {
  const name = getStr(
    row,
    'Name',
    'name',
    'Description',
    'Presentation',
    'DiscountName',
    'discountName',
  );
  const code = getStr(row, 'Code', 'code', 'uid', 'UID');
  const rowUid = getStr(row, 'uid', 'UUID', 'Uuid');
  const idForUid = code || rowUid;

  const balanceDiscountPercent = percentFromDiscountRuleRow(row);
  let balanceDiscountAmount: number | undefined;
  if (balanceDiscountPercent === undefined) {
    balanceDiscountAmount = getOptionalNum(
      row,
      'DiscountAmount',
      'discountAmount',
      'FixedDiscount',
      'fixedDiscount',
      'Amount',
      'Sum',
    );
    if (balanceDiscountAmount !== undefined && balanceDiscountAmount <= 0) {
      balanceDiscountAmount = undefined;
    }
  }

  const entry: BalanceDiscountForItem = {};
  if (idForUid) entry.balanceDiscountUid = idForUid;
  if (name) entry.balanceDiscountName = name;
  if (balanceDiscountPercent !== undefined) {
    entry.balanceDiscountRulePercent = balanceDiscountPercent;
    entry.balanceDiscountPercent = balanceDiscountPercent;
  }
  if (balanceDiscountAmount !== undefined) {
    entry.balanceDiscountRuleAmount = balanceDiscountAmount;
    entry.balanceDiscountAmount = balanceDiscountAmount;
  }
  const condition = getStr(row, 'DiscountCondition', 'discountCondition');
  const startDate = getStr(row, 'StartDate', 'startDate');
  const endDate = getStr(row, 'EndDate', 'endDate');
  const schedule = scheduleTextFromDiscountRow(row);
  const comments = getStr(row, 'Comments', 'comments', 'Comment', 'comment');
  const minOrderAmount = getOptionalNum(
    row,
    'MinOrderAmount',
    'MinimumOrderAmount',
    'Amount',
    'OrderAmount',
    'OrderSum',
    'SumFrom',
    'MinAmount',
    'MinimumAmount',
    'Threshold',
    'OrderVolume',
    'OrderValue',
    'შეკვეთის მოცულობა',
    'შეკვეთის ჯამი',
  );
  const loyaltyCardType = getStr(row, 'LoyaltyCardType', 'loyaltyCardType');
  const pointsAccrualMethod = getStr(
    row,
    'PointsAccrualMethod',
    'pointsAccrualMethod',
  );
  const pointsValue = getOptionalNum(row, 'PointsValue', 'pointsValue');
  if (condition) entry.balanceDiscountCondition = condition;
  if (startDate) entry.balanceDiscountStartDate = startDate;
  if (endDate) entry.balanceDiscountEndDate = endDate;
  if (schedule) entry.balanceDiscountSchedule = schedule;
  if (comments) entry.balanceDiscountComments = comments;
  if (minOrderAmount !== undefined)
    entry.balanceDiscountMinOrderAmount = minOrderAmount;
  if (loyaltyCardType) entry.balanceLoyaltyCardType = loyaltyCardType;
  if (pointsAccrualMethod)
    entry.balancePointsAccrualMethod = pointsAccrualMethod;
  if (pointsValue !== undefined) entry.balancePointsValue = pointsValue;

  if (!balanceDiscountAppliesUnconditionally(row)) {
    delete entry.balanceDiscountPercent;
    delete entry.balanceDiscountAmount;
  }

  if (
    entry.balanceDiscountRulePercent === undefined &&
    entry.balanceDiscountRuleAmount === undefined &&
    !entry.balanceDiscountName &&
    !entry.balanceDiscountUid
  ) {
    return undefined;
  }
  return entry;
}

function mergeDiscountPreferHigherPercent(
  a: BalanceDiscountForItem,
  b: BalanceDiscountForItem,
): BalanceDiscountForItem {
  const pa = a.balanceDiscountRulePercent ?? a.balanceDiscountPercent ?? 0;
  const pb = b.balanceDiscountRulePercent ?? b.balanceDiscountPercent ?? 0;
  if (pb > pa) return b;
  if (pa > pb) return a;
  return b;
}

/**
 * Discounts სრული პასუხი (მასივი წესებისა `Items`, `Percentage`, …) → ნომენკლატურა + უპირობო.
 */
export function buildDiscountMapsFromBalanceApi(
  data: unknown,
  catalogRows?: Record<string, unknown>[],
): BalanceDiscountMaps {
  return buildDiscountMapsFromBalanceDiscountRows(
    getBalanceItems(data),
    catalogRows,
  );
}

export function buildDiscountMapsFromBalanceDiscountRows(
  discountRows: Record<string, unknown>[],
  catalogRows?: Record<string, unknown>[],
): BalanceDiscountMaps {
  const byItemUid = new Map<string, BalanceDiscountForItem>();
  let unconditional: BalanceDiscountForItem | undefined;
  const groupItemUids = catalogRows
    ? buildLeafItemUidsByGroupUid(catalogRows)
    : new Map<string, string[]>();

  const setItemDisc = (itemUid: string, entry: BalanceDiscountForItem) => {
    const key = itemUid.trim().toLowerCase();
    const prev = byItemUid.get(key);
    byItemUid.set(
      key,
      prev ? mergeDiscountPreferHigherPercent(prev, entry) : entry,
    );
  };

  for (const row of discountRows) {
    if (!balanceDiscountRuleIsActiveFlag(row)) continue;
    if (!balanceDiscountRuleActiveByPeriod(row)) continue;

    const entry = discountEntryFromRuleRow(row);
    const itemsRaw = row.Items ?? row.items;

    if (Array.isArray(itemsRaw) && itemsRaw.length > 0) {
      if (!entry) continue;
      for (const el of itemsRaw) {
        if (!el || typeof el !== 'object') continue;
        const rec = el as Record<string, unknown>;
        const itemUid = getStr(rec, 'Item', 'item');
        if (!itemUid || !/^[0-9a-f-]{36}$/i.test(itemUid)) continue;
        const leafUids = groupItemUids.get(itemUid.trim().toLowerCase());
        if (leafUids?.length) {
          for (const leafUid of leafUids) setItemDisc(leafUid, { ...entry });
        } else {
          setItemDisc(itemUid, { ...entry });
        }
      }
      continue;
    }

    if (
      Array.isArray(itemsRaw) &&
      itemsRaw.length === 0 &&
      balanceDiscountAppliesUnconditionally(row)
    ) {
      if (entry) {
        const pu = entry.balanceDiscountPercent ?? 0;
        const uu = unconditional?.balanceDiscountPercent ?? 0;
        if (!unconditional || pu > uu) {
          unconditional = { ...entry };
        }
      }
      continue;
    }

    const uuid = nomenclatureUidFromDiscountRow(row);
    if (uuid && entry) {
      setItemDisc(uuid, entry);
    }
  }

  return { byItemUid, unconditional };
}

function buildLeafItemUidsByGroupUid(
  rows: Record<string, unknown>[],
): Map<string, string[]> {
  const byUid = new Map<string, Record<string, unknown>>();
  const out = new Map<string, string[]>();
  for (const row of rows) {
    const uid = getItemUuid(row);
    if (uid) byUid.set(uid.toLowerCase(), row);
  }

  for (const row of rows) {
    if (isBalanceGroupRow(row)) continue;
    const leafUid = getItemUuid(row);
    if (!leafUid) continue;
    let groupUid = getStr(row, 'Group', 'group', 'GroupRef');
    const seen = new Set<string>();
    for (let depth = 0; depth < 50; depth++) {
      if (!groupUid || groupUid === NULL_GROUP_UID) break;
      const key = groupUid.toLowerCase();
      if (seen.has(key)) break;
      seen.add(key);
      const list = out.get(key) ?? [];
      list.push(leafUid);
      out.set(key, list);
      const groupRow = byUid.get(key);
      groupUid = groupRow ? getStr(groupRow, 'Group', 'group', 'GroupRef') : '';
    }
  }
  return out;
}

/**
 * Discounts JSON ხაზები → ნომენკლატურის Item `uid` → ფასდაკლება.
 * @deprecated სინქისთვის გამოიყენე `buildDiscountMapsFromBalanceApi` (უპირობო წესების ფოლბექით).
 */
export function buildDiscountByItemUid(
  discountRows: Record<string, unknown>[],
): Map<string, BalanceDiscountForItem> {
  return buildDiscountMapsFromBalanceDiscountRows(discountRows).byItemUid;
}

/**
 * ნომენკლატურის (Items) ხაზიდან `VATRate` — როგორც Balance აბრუნებს (არ ვაფორმატებთ % / ტექსტს).
 */
export function vatRateRawFromBalanceItemRow(
  row: Record<string, unknown>,
): string | undefined {
  for (const k of ['VATRate', 'vatRate', 'VatRate'] as const) {
    const v = row[k];
    if (v === null || v === undefined || v === '') continue;
    const s = String(v).trim();
    if (s) return s;
  }
  return undefined;
}

/**
 * Balance Prices / ItemPricing / Items ხაზიდან დაბეგვრის ტექსტი (`VATRate` და ტოლფასი ველები).
 */
export function taxationDisplayFromBalanceRow(
  row: Record<string, unknown>,
): string | undefined {
  const str = getStr(
    row,
    'VATRate',
    'vatRate',
    'VatRate',
    'TaxRate',
    'taxRate',
    'Taxation',
    'taxation',
    'VAT',
    'vat',
    'დაბეგვრა',
  );
  if (str) return str;
  for (const k of [
    'VATRate',
    'vatRate',
    'VatRate',
    'TaxRate',
    'Percent',
    'percent',
  ] as const) {
    const v = row[k];
    if (v === null || v === undefined || v === '') continue;
    const n = Number(v);
    if (Number.isNaN(n) || n === 0) continue;
    if (n > 0 && n <= 1) return `${Math.round(n * 100)}%`;
    return `${n}%`;
  }
  return undefined;
}

/** ნომენკლატურის `uid` → დაბეგვრა (უკანასკნელი არაცარიელი ხაზი იგებს, როგორც `buildPriceByUuid`) */
export function buildTaxationByUuid(
  rows: Record<string, unknown>[],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const row of rows) {
    const uuid = getItemUuid(row);
    if (!uuid) continue;
    const t = taxationDisplayFromBalanceRow(row);
    if (t) map.set(uuid, t);
  }
  return map;
}

function getStr(item: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    const v = item[k];
    if (v !== null && v !== undefined && v !== '') return String(v).trim();
  }
  return '';
}

function getNum(item: Record<string, unknown>, ...keys: string[]): number {
  for (const k of keys) {
    const v = item[k];
    if (v === null || v === undefined) continue;
    const n = Number(v);
    if (!Number.isNaN(n)) return n;
  }
  return 0;
}

function getDate(
  item: Record<string, unknown>,
  ...keys: string[]
): string | undefined {
  for (const k of keys) {
    const v = item[k];
    if (v === null || v === undefined) continue;
    if (typeof v === 'string') return v;
    if (v instanceof Date) return v.toISOString();
    return String(v);
  }
  return undefined;
}

const NULL_GROUP_UID = '00000000-0000-0000-0000-000000000000';

export function isBalanceGroupRow(row: Record<string, unknown>): boolean {
  return String(row.IsGroup ?? '').toLowerCase() === 'true';
}

/**
 * პროდუქტისთვის კატეგორია Balance-ის ხის მიხედვით:
 * `Group` → ჯგუფის `uid` (შეიძლება იყოს ცარიელი root `0000...`).
 * თუ ჯგუფები ჩანესტებულია, სახელები ` / `-ით იკრიბება (root → leaf).
 */
export function resolveBalanceCategoryForItem(
  item: Record<string, unknown>,
  allItems: Record<string, unknown>[],
): string | undefined {
  const explicit = getStr(item, 'Category', 'category');
  if (explicit) return explicit;

  const itemsByUid = new Map<string, Record<string, unknown>>();
  const groupNameByUid = new Map<string, string>();
  for (const row of allItems) {
    const uid = getItemUuid(row);
    if (!uid) continue;
    itemsByUid.set(uid, row);
    if (isBalanceGroupRow(row)) {
      const n = getStr(row, 'Name', 'FullName');
      if (n) groupNameByUid.set(uid, n);
    }
  }

  let gid = getStr(item, 'Group', 'group', 'GroupRef');
  if (!gid || gid === NULL_GROUP_UID) return undefined;

  const parts: string[] = [];
  const seen = new Set<string>();
  for (let depth = 0; depth < 20; depth++) {
    if (!gid || gid === NULL_GROUP_UID) break;
    if (seen.has(gid)) break;
    seen.add(gid);
    const name = groupNameByUid.get(gid);
    if (name) parts.unshift(name);
    const parentRow = itemsByUid.get(gid);
    gid = parentRow ? getStr(parentRow, 'Group', 'group', 'GroupRef') : '';
  }
  if (parts.length === 0) return undefined;
  return parts.join(' / ');
}

function splitBalanceCategoryPath(category?: string): {
  mainCategory?: string;
  subcategory?: string;
} {
  const parts = (category ?? '')
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return {};
  return {
    mainCategory: parts[0],
    subcategory: parts.length > 1 ? parts[parts.length - 1] : undefined,
  };
}

export function mapBalanceItemToProduct(
  item: Record<string, unknown>,
  index: number,
  allItems: Record<string, unknown>[],
  priceByUuid?: Map<string, number>,
  taxationByUuid?: Map<string, string>,
): BalanceSyncProductPatch {
  const sku =
    getStr(item, 'Code', 'SKU', 'ProductCode', 'sku', 'code', 'Article') ||
    `BAL-${index + 1}`;
  const name =
    getStr(item, 'Name', 'Description', 'ProductName', 'name', 'Title') || sku;
  const uuid = getItemUuid(item);
  const priceFromItem = getNum(item, 'Price', 'price', 'UnitPrice', 'Cost');
  const price =
    (priceByUuid && uuid ? priceByUuid.get(uuid) : undefined) ??
    (priceFromItem || 0);
  const quantity = getNum(item, 'Quantity', 'quantity', 'Qty', 'Amount');
  const totalPrice =
    getNum(item, 'TotalPrice', 'totalPrice', 'Sum') || price * (quantity || 0);
  const balanceCategoryUid = getStr(item, 'Group', 'group', 'GroupRef');
  const balanceCategory = resolveBalanceCategoryForItem(item, allItems);
  const { mainCategory, subcategory } =
    splitBalanceCategoryPath(balanceCategory);

  return {
    name,
    sku,
    price,
    active: true,
    quantity: quantity || undefined,
    totalPrice: totalPrice || undefined,
    unitOfMeasure:
      getStr(item, 'UnitOfMeasure', 'Unit', 'unitOfMeasure', 'UOM') ||
      undefined,
    productCode:
      getStr(item, 'Code', 'ProductCode', 'productCode') || undefined,
    barcode: getStr(item, 'Barcode', 'barcode', 'GTIN') || undefined,
    genericName: getStr(item, 'GenericName', 'genericName') || undefined,
    productNameBrand:
      getStr(item, 'ProductNameBrand', 'Brand', 'productNameBrand') ||
      undefined,
    strength: getStr(item, 'Strength', 'strength') || undefined,
    dosageForm: getStr(item, 'DosageForm', 'dosageForm') || undefined,
    // P09, P12, P16. Do not infer Rx or kilograms from unrelated fields.
    activeIngredients: getStr(item, 'ActiveIngredients') || undefined,
    balanceRx: typeof item.PrescriptionRequired==='boolean'?item.PrescriptionRequired:undefined,
    packageWeightKg: typeof item.PackageWeightKg==='number' && item.PackageWeightKg>=0 ? item.PackageWeightKg:undefined,
    packSize: getStr(item, 'PackSize', 'packSize') || undefined,
    manufacturer: getStr(item, 'Manufacturer', 'manufacturer') || undefined,
    countryOfOrigin:
      getStr(item, 'CountryOfOrigin', 'countryOfOrigin') || undefined,
    mainCategory,
    category: balanceCategory || undefined,
    subcategory,
    balanceCategoryUid:
      balanceCategoryUid && balanceCategoryUid !== NULL_GROUP_UID
        ? balanceCategoryUid
        : undefined,
    packagingType: getStr(item, 'PackagingType', 'packagingType') || undefined,
    taxation:
      vatRateRawFromBalanceItemRow(item) ??
      (taxationByUuid && uuid ? taxationByUuid.get(uuid) : undefined) ??
      taxationDisplayFromBalanceRow(item) ??
      (getStr(item, 'Taxation', 'taxation') || undefined),
    invoiceNumber: getStr(item, 'InvoiceNumber', 'invoiceNumber') || undefined,
    serialNumber: getStr(item, 'SerialNumber', 'serialNumber') || undefined,
    documentNumber:
      getStr(item, 'DocumentNumber', 'documentNumber') || undefined,
    certificateNumber:
      getStr(item, 'CertificateNumber', 'certificateNumber') || undefined,
    expiryDate:
      getDate(item, 'ExpiryDate', 'expiryDate', 'Expiry') || undefined,
    activationDate:
      getDate(item, 'ActivationDate', 'activationDate') || undefined,
    transportStartDate:
      getDate(item, 'TransportStartDate', 'transportStartDate') || undefined,
    buyer: getStr(item, 'Buyer', 'buyer') || undefined,
    seller: getStr(item, 'Seller', 'seller') || undefined,
    /**
     * Balance Items `uid` (GUID) — Exchange/Sale-ის `Item` ველი.
     * ასე Mongo-ში SKU-თან ერთად ინახება ნომენკლატურის GUID-იც და
     * მობილური GET /products პასუხში ავტომატურად ხვდება.
     */
    balanceNomenclatureItemUid: uuid || undefined,
    balanceInventoriesAccount:
      getStr(item, 'InventoriesAccount', 'inventoriesAccount') || undefined,
    balanceExpensesAccount:
      getStr(item, 'ExpensesAccount', 'expensesAccount') || undefined,
    balanceRevenuesAccount:
      getStr(item, 'RevenuesAccount', 'revenuesAccount') || undefined,
    balanceVatPayableAccount:
      getStr(
        item,
        'VATPayableAccount',
        'VatPayableAccount',
        'vatPayableAccount',
      ) || undefined,
  };
}

export type BalanceStockBreakdownLine = {
  balanceWarehouseUuid: string;
  balanceBranchUuid?: string;
  balanceWarehouseName?: string;
  quantity: number;
  reserve: number;
  seriesUuid?: string;
};

export function stockLinesHaveSeriesUuid(
  lines: BalanceStockBreakdownLine[],
): boolean {
  return lines.some((l) => l.seriesUuid && l.seriesUuid !== NULL_GROUP_UID);
}

export type AggregatedBalanceStockForItem = {
  totalQuantity: number;
  totalReserve: number;
  lines: BalanceStockBreakdownLine[];
};

/** Exchange/Warehouses → საწყობის UUID → სახელი */
export function buildBalanceWarehouseNameByUuid(
  warehousesData: unknown,
): Map<string, string> {
  const rows = getBalanceItems(warehousesData);
  const m = new Map<string, string>();
  for (const row of rows) {
    const uid = getItemUuid(row);
    if (!uid) continue;
    const name = getStr(row, 'Name', 'FullName', 'Description') || uid;
    m.set(uid, name);
  }
  return m;
}

/** Items leaf: Code (sku) → ნომენკლატურის uid (Exchange/Stocks `Item`) */
export function buildSkuToBalanceItemUid(
  leafItems: Record<string, unknown>[],
): Map<string, string> {
  const m = new Map<string, string>();
  for (const row of leafItems) {
    const sku = getStr(row, 'Code', 'code', 'SKU', 'sku');
    const uid = getItemUuid(row);
    if (sku && uid) m.set(sku, uid);
  }
  return m;
}

/** Exchange/Stocks ხაზების აგრეგაცია `Item` UUID-ით + საწყობის სახელი */
export function aggregateExchangeStocksByItemUid(
  stockRows: Record<string, unknown>[],
  warehouseNameByUuid: Map<string, string>,
): Map<string, AggregatedBalanceStockForItem> {
  const map = new Map<string, AggregatedBalanceStockForItem>();
  for (const row of stockRows) {
    const itemUid = String(row.Item ?? '').trim();
    if (!itemUid) continue;
    const w = String(row.Warehouse ?? '').trim();
    const b = String(row.Branch ?? '').trim();
    const qRaw = Number(row.Quantity ?? 0);
    const qty = Number.isFinite(qRaw) ? qRaw : 0;
    const rRaw = Number(row.Reserve ?? 0);
    const res = Number.isFinite(rRaw) ? rRaw : 0;
    const seriesRaw = String(row.Series ?? '').trim();
    const seriesUuid =
      seriesRaw && seriesRaw !== NULL_GROUP_UID ? seriesRaw : undefined;

    const cur = map.get(itemUid) ?? {
      totalQuantity: 0,
      totalReserve: 0,
      lines: [] as BalanceStockBreakdownLine[],
    };
    cur.totalQuantity += qty;
    cur.totalReserve += res;
    cur.lines.push({
      balanceWarehouseUuid: w,
      balanceBranchUuid: b && b !== NULL_GROUP_UID ? b : undefined,
      balanceWarehouseName: w ? warehouseNameByUuid.get(w) : undefined,
      quantity: qty,
      reserve: res,
      seriesUuid,
    });
    map.set(itemUid, cur);
  }
  return map;
}

const BALANCE_STOCK_SERIES_GUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Exchange/Stocks ხაზის სერიის ref (`Series` ველი) — ItemsSeries პასუხის ჩანაწერის `uid`-ს უნდა ემთხვეოდეს.
 * ItemsSeries GET query `Item` = ნომენკლატურის ref, არა Stocks `Series` UUID.
 */
export function exchangeStockRowSeriesUid(
  row: Record<string, unknown>,
): string | undefined {
  const raw = String(
    row.Series ?? row.series ?? row.SeriesUUID ?? row.SeriesRef ?? '',
  ).trim();
  if (!raw || raw === NULL_GROUP_UID) return undefined;
  if (!BALANCE_STOCK_SERIES_GUID_RE.test(raw)) return undefined;
  return raw;
}

/** Exchange/Stocks `Item` — ნომენკლატურა; ItemsSeries იძახება სწორედ ამით (`?Item=<Item_GUID>`) */
export function exchangeStockRowNomenclatureItemUid(
  row: Record<string, unknown>,
): string | undefined {
  const raw = String(row.Item ?? row.item ?? '').trim();
  if (!raw || raw === NULL_GROUP_UID) return undefined;
  if (!BALANCE_STOCK_SERIES_GUID_RE.test(raw)) return undefined;
  return raw;
}

/** უნიკალური სერიის uid-ები (პირველი გამოჩენის რეგისტრი) — max შეზღუდვა ოფციონალური */
export function uniqueExchangeStockSeriesUids(
  rows: Record<string, unknown>[],
  max?: number,
): string[] {
  const canon = new Map<string, string>();
  for (const row of rows) {
    const u = exchangeStockRowSeriesUid(row);
    if (!u) continue;
    const k = u.toLowerCase();
    if (!canon.has(k)) canon.set(k, u);
  }
  const all = [...canon.values()];
  if (max != null && max > 0 && all.length > max) return all.slice(0, max);
  return all;
}

/** უნიკალური ნომენკლატურის Item — ItemsSeries ჩატვირთვისთვის */
export function uniqueExchangeStockNomenclatureItemUids(
  rows: Record<string, unknown>[],
  max?: number,
): string[] {
  const canon = new Map<string, string>();
  for (const row of rows) {
    const u = exchangeStockRowNomenclatureItemUid(row);
    if (!u) continue;
    const k = u.toLowerCase();
    if (!canon.has(k)) canon.set(k, u);
  }
  const all = [...canon.values()];
  if (max != null && max > 0 && all.length > max) return all.slice(0, max);
  return all;
}

/**
 * Exchange/Stocks `Item` (ან სხვა იგივე ref) → Balance **Exchange/Items** ფიდის leaf ხაზის `uid`
 * (Balance-ის კატალოგიდან დაბრუნებული პროდუქტის UUID — ItemsSeries query `Item` სწორედ ეს უნდა იყოს).
 */
export function nomenclatureUidForItemsSeriesFromBalanceItems(
  exchangeOrRawItemUid: string,
  balanceItemsRows: Record<string, unknown>[],
): string {
  const raw = exchangeOrRawItemUid.trim();
  if (!raw) return raw;
  const t = raw.toLowerCase();
  for (const row of balanceItemsRows) {
    if (isBalanceGroupRow(row)) continue;
    const u = getItemUuid(row);
    if (u && u.toLowerCase() === t) return u.trim();
  }
  return raw;
}

/**
 * თითო ნომენკლატურის `Item` → პირველი არაცარიელი `Series` იმავე Exchange/Stocks ფიდიდან
 * (საჭიროებისამებრ `seriesUuid` მხოლოდ მაშინ, როცა `uid` არაა — პასუხის `balanceQueryUid` = ნომენკლატურის `uid`).
 */
export function mapFirstStockSeriesUidByNomenclatureItem(
  rows: Record<string, unknown>[],
): Map<string, string> {
  const m = new Map<string, string>();
  for (const row of rows) {
    const iu = exchangeStockRowNomenclatureItemUid(row);
    if (!iu) continue;
    const k = iu.toLowerCase();
    if (m.has(k)) continue;
    const s = exchangeStockRowSeriesUid(row);
    if (s) m.set(k, s);
  }
  return m;
}

export type BalanceItemSeriesLine = {
  seriesNumber?: string;
  /** დასაკავშირებლად Stocks `Series`-თან — ჩვეულებრივ ItemsSeries ჩანაწერის `uid` */
  seriesRowUid?: string;
  seriesUuid?: string;
  quantity?: number;
  expiryDate?: string;
  warehouseUuid?: string;
};

/** მაგ. Balance ItemsSeries `Name`: `123 - 31.12.2023` */
function tryParseItemsSeriesDisplayName(name: string): {
  seriesNumber?: string;
  expiryDate?: string;
} {
  const t = name.trim();
  if (!t) return {};
  const idx = t.lastIndexOf('-');
  if (idx <= 0 || idx >= t.length - 1) return {};
  const left = t.slice(0, idx).trim();
  const right = t.slice(idx + 1).trim();
  if (!left) return {};

  let expiryDate: string | undefined;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(right);
  if (iso) {
    expiryDate = `${iso[1]}-${iso[2]}-${iso[3]}`;
  } else {
    const dmy = /^(\d{1,2})[./](\d{1,2})[./](\d{2,4})$/.exec(right);
    if (dmy) {
      const dd = dmy[1].padStart(2, '0');
      const mm = dmy[2].padStart(2, '0');
      let yyyy = dmy[3];
      if (yyyy.length === 2) yyyy = `20${yyyy}`;
      expiryDate = `${yyyy}-${mm}-${dd}`;
    }
  }
  if (!expiryDate) return {};
  return { seriesNumber: left, expiryDate };
}

export function balanceSeriesUuidKey(
  u: string | undefined | null,
): string | undefined {
  if (!u || typeof u !== 'string') return undefined;
  const t = u.trim().toLowerCase();
  if (!t || t === NULL_GROUP_UID) return undefined;
  return t;
}

/**
 * ItemsSeries ჩანაწერი: `uid` — სერიის კატალოგის ref (ხშირად Exchange/Stocks `Series`-თან ერთი);
 * `Item` — ნომენკლატურა. GET ItemsSeries იძახება `Item`-ით.
 */
export function normalizeBalanceItemSeriesRows(
  data: unknown,
): BalanceItemSeriesLine[] {
  const rows = getBalanceItems(data);
  const out: BalanceItemSeriesLine[] = [];
  for (const row of rows) {
    let sn = getStr(
      row,
      'SeriesNumber',
      'SerialNumber',
      'SerieNumber',
      'SeriesName',
      'Number',
    );
    const nameField = getStr(row, 'Name', 'Presentation', 'Description');
    const fromName =
      nameField && nameField.includes('-')
        ? tryParseItemsSeriesDisplayName(nameField)
        : {};
    if (!sn && fromName.seriesNumber) sn = fromName.seriesNumber;
    const catalogSeriesUidRaw = getStr(row, 'uid', 'UID', 'UUID', 'Uuid');
    const seriesRowUid =
      catalogSeriesUidRaw && catalogSeriesUidRaw !== NULL_GROUP_UID
        ? catalogSeriesUidRaw
        : undefined;
    const suFallback = getStr(
      row,
      'SeriesRef',
      'SeriesUUID',
      'Series',
      'Ref',
      'UUID',
      'Item',
      'item',
    );
    const suClean =
      (seriesRowUid ||
        (suFallback && suFallback !== NULL_GROUP_UID
          ? suFallback
          : undefined)) ??
      undefined;
    const qRaw = Number(row.Quantity ?? row.Qty ?? row.Amount);
    const qty = Number.isFinite(qRaw) ? qRaw : undefined;
    const wh = getStr(row, 'Warehouse', 'warehouse');
    const expRaw = getDate(
      row,
      'ValidUntil',
      'ExpiryDate',
      'expiryDate',
      'ValidTo',
      'ShelfLifeEnd',
      'Date',
      'Expiry',
    );
    let expiryDate = expRaw
      ? (/^(\d{4}-\d{2}-\d{2})/.exec(expRaw.trim())?.[1] ?? expRaw)
      : undefined;
    if (!expiryDate && fromName.expiryDate) expiryDate = fromName.expiryDate;
    out.push({
      seriesNumber: sn || undefined,
      seriesUuid: suClean,
      seriesRowUid,
      quantity: qty,
      expiryDate,
      warehouseUuid: wh || undefined,
    });
  }
  return out;
}

/**
 * სრული ItemsSeries პასუხი (მასივი) → ნომენკლატურის `Item` GUID-ით დაჯგუფებული ხაზები.
 * Map key = `Item`.toLowerCase() — sync-ში lookup `itemUid.trim().toLowerCase()`-ით.
 */
export function groupItemsSeriesByNomenclatureItemUid(
  data: unknown,
): Map<string, BalanceItemSeriesLine[]> {
  const rows = getBalanceItems(data);
  const map = new Map<string, BalanceItemSeriesLine[]>();
  for (const row of rows) {
    const itemUid = getStr(row, 'Item', 'item').trim();
    if (!itemUid) continue;
    const lines = normalizeBalanceItemSeriesRows([row]);
    const line = lines[0];
    if (!line) continue;
    const k = itemUid.toLowerCase();
    const bucket = map.get(k) ?? [];
    bucket.push(line);
    map.set(k, bucket);
  }
  return map;
}

/** Stocks `Series` → ItemsSeries ხაზებიდან შესაბამისი (თუ ცარიელია stockSeries — ყველა ხაზი) */
export function pickItemsSeriesLinesForExchangeStockRow(
  allLines: BalanceItemSeriesLine[],
  stockSeriesUid: string | undefined,
): BalanceItemSeriesLine[] {
  if (!stockSeriesUid?.trim()) return allLines;
  const ks = balanceSeriesUuidKey(stockSeriesUid);
  if (!ks) return allLines;
  const matched = allLines.filter((l) => {
    return (
      balanceSeriesUuidKey(l.seriesRowUid) === ks ||
      balanceSeriesUuidKey(l.seriesUuid) === ks
    );
  });
  return matched.length > 0 ? matched : [];
}

/** ადმინის ცხრილის ერთი უჯრისთვის — № + ვადა */
export function summarizeItemsSeriesLinesForTable(
  lines: BalanceItemSeriesLine[],
): string {
  if (lines.length === 0) return '—';
  const parts = lines
    .map((l) => {
      const n = l.seriesNumber?.trim();
      const d = l.expiryDate?.trim();
      if (n && d) return `${n} · ${d}`;
      return n || d || '';
    })
    .filter(Boolean);
  return parts.length > 0 ? parts.join('; ') : '—';
}

/** ცალკე სვეტი: Balance ItemsSeries `SeriesNumber` */
export function itemsSeriesNumbersForTable(
  lines: BalanceItemSeriesLine[],
): string {
  if (lines.length === 0) return '—';
  const parts = [
    ...new Set(
      lines.map((l) => l.seriesNumber?.trim()).filter(Boolean) as string[],
    ),
  ];
  return parts.length > 0 ? parts.join('; ') : '—';
}

/** ცალკე სვეტი: Balance ItemsSeries `ValidUntil` → `expiryDate` */
export function itemsSeriesValidUntilForTable(
  lines: BalanceItemSeriesLine[],
): string {
  if (lines.length === 0) return '—';
  const parts = [
    ...new Set(
      lines.map((l) => l.expiryDate?.trim()).filter(Boolean) as string[],
    ),
  ];
  return parts.length > 0 ? parts.join('; ') : '—';
}

/** საჩვენებლად, როცა სერიული № არაა — Balance `Series` ref (ItemsSeries `uid`) */
function shortSeriesRefForDisplay(uuid: string): string {
  const t = uuid.trim();
  if (t.length <= 13) return t;
  return `${t.slice(0, 8)}…${t.slice(-4)}`;
}

/**
 * სერიის სვეტის ტექსტი: ჯერ `SeriesNumber`, თუ არა — მოკლე `Series` UUID (როცა ItemsSeries ცარიელია).
 */
export function formatSerialSummaryForBalanceSeries(
  lines: BalanceItemSeriesLine[],
): string | undefined {
  const labels = lines
    .map((l) => {
      const n = l.seriesNumber?.trim();
      if (n) return n;
      const u = l.seriesUuid?.trim();
      if (u && u !== NULL_GROUP_UID) return shortSeriesRefForDisplay(u);
      return '';
    })
    .filter(Boolean);
  const parts = [...new Set(labels)];
  if (parts.length === 0) return undefined;
  if (parts.length <= 3) return parts.join(', ');
  return `${parts.slice(0, 3).join(', ')} +${parts.length - 3}`;
}

/** სინქი/PATCH: უადრესი ვადა ISO-ით */
export function earliestExpiryIsoFromSeriesLines(
  lines: BalanceItemSeriesLine[],
): string | undefined {
  const dates = lines
    .map((l) => l.expiryDate?.trim())
    .filter(Boolean) as string[];
  if (dates.length === 0) return undefined;
  let best: string | undefined;
  let bestT = Infinity;
  for (const iso of dates) {
    const t = new Date(iso).getTime();
    if (!Number.isNaN(t) && t < bestT) {
      bestT = t;
      best = iso;
    }
  }
  return best ?? dates[0];
}

function syntheticSeriesLinesFromBreakdown(
  breakdown?: Array<{ seriesUuid?: string }>,
): BalanceItemSeriesLine[] {
  if (!breakdown?.length) return [];
  const uuids = [
    ...new Set(
      breakdown
        .map((l) => l.seriesUuid?.trim())
        .filter((u): u is string => Boolean(u && u !== NULL_GROUP_UID)),
    ),
  ];
  return uuids.map((seriesUuid) => ({ seriesUuid }));
}

/**
 * ცხრილი: სერიის ნომერი — DB `serialNumber` ან Balance `Series` ref (Stocks ხაზიდან / merge).
 */
export function productBalanceSerialDisplay(product: {
  serialNumber?: string | null;
  balanceItemSeries?: BalanceItemSeriesLine[];
  balanceStockBreakdown?: Array<{ seriesUuid?: string }>;
}): string {
  const direct = product.serialNumber?.trim();
  if (direct) return direct;
  const lines =
    product.balanceItemSeries && product.balanceItemSeries.length > 0
      ? product.balanceItemSeries
      : syntheticSeriesLinesFromBreakdown(product.balanceStockBreakdown);
  return formatSerialSummaryForBalanceSeries(lines)?.trim() ?? '';
}

/**
 * ცხრილი: ვადა — DB `expiryDate` ან ItemsSeries-იდან გაერთიანებული თარიღები.
 */
export function productBalanceExpiryDisplay(product: {
  expiryDate?: Date | string | null;
  balanceItemSeries?: BalanceItemSeriesLine[];
}): string {
  if (product.expiryDate != null && String(product.expiryDate).trim() !== '') {
    const d =
      product.expiryDate instanceof Date
        ? product.expiryDate
        : new Date(String(product.expiryDate));
    if (!Number.isNaN(d.getTime())) return d.toLocaleDateString('ka-GE');
  }
  const lines = product.balanceItemSeries ?? [];
  const dates = [
    ...new Set(
      lines.map((l) => l.expiryDate?.trim()).filter(Boolean) as string[],
    ),
  ];
  if (dates.length === 0) return '';
  const formatted = dates.map((iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('ka-GE');
  });
  if (formatted.length <= 2) return formatted.join('; ');
  return `${formatted.slice(0, 2).join('; ')} +${formatted.length - 2}`;
}

/**
 * ItemsSeries (სერიის №, ვადა) + Exchange/Stocks ხაზები.
 * `stockLines[].seriesUuid` = Stocks ხაზის `Series` (ემთხვევა ItemsSeries პასუხის ჩანაწერის `uid`-ს), არა ნომენკლატურის `Item`.
 * თუ API ცარიელია, მაინც ივსება საწყობის ხაზებიდან (მინიმუმ uuid + რაოდენობა + საწყობო).
 */
export function mergeBalanceItemSeriesFromStocks(
  itemsSeriesLines: BalanceItemSeriesLine[],
  stockLines: BalanceStockBreakdownLine[],
): BalanceItemSeriesLine[] {
  const withSeries = stockLines.filter(
    (l) => l.seriesUuid && l.seriesUuid !== NULL_GROUP_UID,
  );
  const metaBySeriesRef = new Map<string, BalanceItemSeriesLine>();
  for (const line of itemsSeriesLines) {
    const kRow = balanceSeriesUuidKey(line.seriesRowUid);
    const kSu = balanceSeriesUuidKey(line.seriesUuid);
    if (kRow) metaBySeriesRef.set(kRow, line);
    if (kSu && kSu !== kRow) metaBySeriesRef.set(kSu, line);
  }

  const distinctStockSeries = new Set(
    withSeries.map((s) => balanceSeriesUuidKey(s.seriesUuid)).filter(Boolean),
  );
  const singleCatalogRowApplies =
    itemsSeriesLines.length === 1 && distinctStockSeries.size === 1;
  const singleMeta = singleCatalogRowApplies ? itemsSeriesLines[0] : undefined;

  if (withSeries.length > 0) {
    return withSeries.map((sl) => {
      const su = sl.seriesUuid as string;
      const k = balanceSeriesUuidKey(su);
      const meta = singleMeta ?? (k ? metaBySeriesRef.get(k) : undefined);
      return {
        seriesNumber: meta?.seriesNumber,
        expiryDate: meta?.expiryDate,
        seriesUuid: su,
        quantity: sl.quantity,
        warehouseUuid: sl.balanceWarehouseUuid,
      };
    });
  }

  if (itemsSeriesLines.length > 0) return itemsSeriesLines;
  return [];
}
