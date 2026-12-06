import {
  CURRENCY_ID_MAP,
  DISCOUNT_CONDITION_MAP,
  DISCOUNT_TYPE_MAP,
  GEORGIAN_WEEKDAY_TO_ISO,
} from './constants';
import type {
  DiscountConditionKind,
  DiscountType,
  NormalizedItem,
  NormalizedPrice,
  NormalizedRule,
  NormalizedScheduleRow,
} from './types';

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

export function getStr(
  row: Record<string, unknown>,
  ...keys: string[]
): string {
  for (const k of keys) {
    const v = row[k];
    if (v === null || v === undefined || v === '') continue;
    return String(v).trim();
  }
  return '';
}

/** "True"/"true"/"1" → true; ცარიელი → false */
export function normalizeBoolTrueFalse(raw: unknown): boolean {
  const s = String(raw ?? '')
    .trim()
    .toLowerCase();
  return s === 'true' || s === '1';
}

/** "Yes"/"No" → boolean; უცნობი → null */
export function normalizeYesNo(raw: unknown): boolean | null {
  const s = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (!s) return null;
  if (s === 'yes' || s === 'true' || s === '1') return true;
  if (s === 'no' || s === 'false' || s === '0') return false;
  return null;
}

/** "30.11.2026" → "2026-11-30"; malformed → null */
export function normalizeBalanceDate(raw: unknown): string | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * "1 000" / "1\u00a0000" / "7,125" → number.
 * ცარიელი → null; არავალიდური → null.
 */
export function normalizeAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const s = String(raw)
    .replace(/[\s\u00a0\u202f]/g, '')
    .replace(',', '.')
    .trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** ფასი — რიცხვი; ჩვენება 2 ათწილადზე ცალკე (roundForDisplay) */
export function normalizePrice(raw: unknown): number | null {
  return normalizeAmount(raw);
}

export function roundForDisplay(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** half-up 0.01 GEL */
export function roundMoneyHalfUp(n: number): number {
  return Math.round(n * 100 + Number.EPSILON) / 100;
}

/**
 * "000:00:01" → "00:00:01" — საათის ზედმეტი წამყვანი ნულები იშლება,
 * შემდეგ 2 ციფრამდე ივსება.
 */
export function normalizePeriodTime(raw: unknown): string | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const m = /^(\d{1,}):(\d{1,2}):(\d{1,2})$/.exec(s);
  if (!m) return null;
  let hour = m[1].replace(/^0+(?=\d)/, '');
  if (hour === '') hour = '0';
  const h = Number(hour);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  if (
    !Number.isFinite(h) ||
    h > 23 ||
    !Number.isFinite(min) ||
    min > 59 ||
    !Number.isFinite(sec) ||
    sec > 59
  ) {
    return null;
  }
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function normalizeWeekDay(raw: unknown): number | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  if (GEORGIAN_WEEKDAY_TO_ISO[s] != null) return GEORGIAN_WEEKDAY_TO_ISO[s];
  const n = Number(s);
  if (Number.isInteger(n) && n >= 1 && n <= 7) return n;
  return null;
}

export function normalizeDiscountType(
  raw: unknown
): DiscountType | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  return DISCOUNT_TYPE_MAP[s] ?? null;
}

export function normalizeDiscountCondition(
  raw: unknown
): DiscountConditionKind | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  return DISCOUNT_CONDITION_MAP[s] ?? null;
}

export function normalizeCurrency(
  raw: unknown
): { id: string | null; code: string | null } {
  const s = String(raw ?? '').trim();
  if (!s) return { id: null, code: null };
  if (/^[A-Za-z]{3}$/.test(s)) return { id: null, code: s.toUpperCase() };
  const mapped = CURRENCY_ID_MAP[s.toLowerCase()] ?? CURRENCY_ID_MAP[s];
  return { id: s, code: mapped ?? null };
}

/**
 * Comments → პირადი ნომერი.
 * ცარიელი → everyone; ზუსტად 11 ციფრი → personal_id; სხვა → invalid.
 */
export function normalizeBuyerComments(raw: unknown): {
  raw: string;
  personalId: string | null;
  parse: 'empty' | 'personal_id' | 'invalid';
} {
  const rawStr = String(raw ?? '').trim();
  if (!rawStr) {
    return { raw: '', personalId: null, parse: 'empty' };
  }
  const digits = rawStr.replace(/\D/g, '');
  if (digits.length === 11 && /^\d{11}$/.test(digits)) {
    return { raw: rawStr, personalId: digits, parse: 'personal_id' };
  }
  return { raw: rawStr, personalId: null, parse: 'invalid' };
}

export function normalizeScheduleRow(
  row: Record<string, unknown>
): NormalizedScheduleRow {
  const weekDayRaw = getStr(row, 'WeekDay', 'weekDay');
  const weekDay = normalizeWeekDay(weekDayRaw);
  const startPeriod = normalizePeriodTime(
    row.StartPeriod ?? row.startPeriod
  );
  const endPeriod = normalizePeriodTime(row.EndPeriod ?? row.endPeriod);
  const isChosen = normalizeYesNo(row.IsChosen ?? row.isChosen) === true;
  const invalid =
    (weekDayRaw !== '' && weekDay === null) ||
    ((row.StartPeriod != null || row.startPeriod != null) &&
      startPeriod === null) ||
    ((row.EndPeriod != null || row.endPeriod != null) && endPeriod === null);
  return {
    isChosen,
    weekDay,
    weekDayRaw,
    startPeriod,
    endPeriod,
    invalid: invalid || undefined,
  };
}

export function normalizeDiscountRule(
  row: Record<string, unknown>
): NormalizedRule {
  const invalidReasons: string[] = [];
  const code = getStr(row, 'Code', 'code', 'uid', 'UID') || 'unknown';
  const name = getStr(row, 'Name', 'name', 'Description', 'Presentation');
  const isActive = normalizeBoolTrueFalse(row.IsActive ?? row.isActive);
  const startRaw = getStr(row, 'StartDate', 'startDate');
  const endRaw = getStr(row, 'EndDate', 'endDate');
  const startDate = startRaw ? normalizeBalanceDate(startRaw) : null;
  const endDate = endRaw ? normalizeBalanceDate(endRaw) : null;
  if (startRaw && !startDate) invalidReasons.push('invalid_start_date');
  if (endRaw && !endDate) invalidReasons.push('invalid_end_date');

  const typeRaw = getStr(row, 'DiscountType', 'discountType');
  const type = normalizeDiscountType(typeRaw);
  if (typeRaw && !type) invalidReasons.push('unknown_discount_type');

  const percentage = normalizeAmount(row.Percentage ?? row.percentage);
  const pointsValue = normalizeAmount(row.PointsValue ?? row.pointsValue);
  const amount = normalizeAmount(row.Amount ?? row.amount);

  const conditionRaw = getStr(row, 'DiscountCondition', 'discountCondition');
  const condition = normalizeDiscountCondition(conditionRaw);
  if (conditionRaw && !condition) {
    invalidReasons.push('unknown_discount_condition');
  }

  const currencyRaw = getStr(row, 'Currency', 'currency');
  const currencyNorm = normalizeCurrency(currencyRaw);

  const specialPrice =
    getStr(row, 'SpecialPrice', 'specialPrice') || null;
  const loyaltyCardType =
    getStr(row, 'LoyaltyCardType', 'loyaltyCardType') || null;
  const pointsAccrualMethod =
    getStr(row, 'PointsAccrualMethod', 'pointsAccrualMethod') || null;
  const roundUp = normalizeYesNo(row.RoundUp ?? row.roundUp);

  const buyer = normalizeBuyerComments(row.Comments ?? row.comments);
  if (buyer.parse === 'invalid') invalidReasons.push('invalid_buyer_comments');

  const itemsRaw = row.Items ?? row.items;
  const items: NormalizedRule['items'] = [];
  if (Array.isArray(itemsRaw)) {
    for (const el of itemsRaw) {
      const rec = asRecord(el);
      if (!rec) continue;
      const itemUid = getStr(rec, 'Item', 'item');
      if (itemUid) items.push({ itemUid });
    }
  }

  const scheduleRaw = row.Schedule ?? row.schedule;
  const schedule: NormalizedScheduleRow[] = [];
  if (Array.isArray(scheduleRaw)) {
    for (const el of scheduleRaw) {
      const rec = asRecord(el);
      if (!rec) continue;
      const s = normalizeScheduleRow(rec);
      if (s.invalid) invalidReasons.push('invalid_schedule_row');
      schedule.push(s);
    }
  }

  return {
    code,
    name,
    isActive,
    startDate,
    endDate,
    type,
    typeRaw,
    percentage,
    pointsValue,
    amount,
    currency: currencyNorm.code ?? (currencyRaw || null),
    condition,
    conditionRaw,
    specialPrice,
    loyaltyCardType,
    pointsAccrualMethod,
    roundUp,
    commentsRaw: buyer.raw,
    buyerPersonalId: buyer.personalId,
    buyerParse: buyer.parse,
    items,
    schedule,
    invalidReasons: [...new Set(invalidReasons)],
  };
}

export function normalizeItemRow(
  row: Record<string, unknown>
): NormalizedItem | null {
  const uid = getStr(row, 'uid', 'UID', 'Uuid', 'UUID', 'Id');
  if (!uid) return null;
  return {
    uid,
    name: getStr(row, 'Name', 'name', 'FullName') || uid,
    group: getStr(row, 'Group', 'group', 'GroupRef') || '',
    isGroup: normalizeBoolTrueFalse(row.IsGroup ?? row.isGroup),
    isDeleted: normalizeBoolTrueFalse(row.IsDeleted ?? row.isDeleted),
  };
}

export function normalizePriceRow(
  row: Record<string, unknown>
): NormalizedPrice | null {
  const itemUid = getStr(row, 'Item', 'item', 'uid');
  if (!itemUid) return null;
  const price = normalizePrice(row.Price ?? row.price);
  if (price === null) return null;
  const priceType = getStr(row, 'PriceType', 'priceType');
  const currencyRaw = getStr(row, 'Currency', 'currency');
  const currency = normalizeCurrency(currencyRaw);
  return {
    priceType,
    itemUid,
    currencyId: currency.id ?? currencyRaw,
    currencyCode: currency.code,
    price,
  };
}

/** Balance discounts პასუხი → ნორმალიზებული წესები */
export function normalizeDiscountRules(data: unknown): NormalizedRule[] {
  const rows = extractRows(data);
  return rows.map(normalizeDiscountRule);
}

export function normalizeItems(data: unknown): NormalizedItem[] {
  const rows = extractRows(data);
  const out: NormalizedItem[] = [];
  for (const row of rows) {
    const item = normalizeItemRow(row);
    if (item) out.push(item);
  }
  return out;
}

export function normalizePrices(data: unknown): NormalizedPrice[] {
  const rows = extractRows(data);
  const out: NormalizedPrice[] = [];
  for (const row of rows) {
    const price = normalizePriceRow(row);
    if (price) out.push(price);
  }
  return out;
}

/** Items / Source / value / root array */
export function extractRows(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return data as Record<string, unknown>[];
  const o = asRecord(data);
  if (!o) return [];
  // { ok, data } wrapper from our API
  if ('data' in o && o.data !== undefined) {
    const nested = extractRows(o.data);
    if (nested.length) return nested;
  }
  for (const k of [
    'Items',
    'Source',
    'value',
    'Value',
    'Rows',
    'rows',
    'Records',
    'records',
  ] as const) {
    const v = o[k];
    if (Array.isArray(v)) return v as Record<string, unknown>[];
  }
  return [];
}
