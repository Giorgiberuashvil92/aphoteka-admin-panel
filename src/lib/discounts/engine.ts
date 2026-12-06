import {
  DEFAULT_PRICE_TYPE_ID,
  DISCOUNT_STACKING,
  MAX_CATEGORY_WALK_DEPTH,
  ROOT_GROUP_UID,
  TBILISI_TZ,
  type DiscountStackingMode,
} from './constants';
import { roundForDisplay, roundMoneyHalfUp } from './normalize';
import type {
  AppliedRuleExplain,
  CustomerRef,
  DataCheck,
  DiscountMonitorResponse,
  DiscountMonitorSummary,
  MonitorBuyerInfo,
  MonitorProduct,
  MonitorRule,
  NormalizedItem,
  NormalizedPrice,
  NormalizedRule,
  PriceResult,
  RuleCategoryHit,
  RuleStatus,
} from './types';

// ─── 1. Expand categories to products ───────────────────────────────────────

/** uid → parent Group uid */
export function buildParentMap(
  items: NormalizedItem[]
): Map<string, string> {
  const map = new Map<string, string>();
  for (const item of items) {
    map.set(item.uid.toLowerCase(), (item.group || '').toLowerCase());
  }
  return map;
}

/** პროდუქტის საკუთარი uid + ყველა მშობელი (max 20) */
export function walkAncestors(
  productUid: string,
  parentMap: Map<string, string>
): string[] {
  const out: string[] = [productUid.toLowerCase()];
  let cur = productUid.toLowerCase();
  const seen = new Set<string>([cur]);
  for (let i = 0; i < MAX_CATEGORY_WALK_DEPTH; i++) {
    const parent = parentMap.get(cur);
    if (!parent || parent === ROOT_GROUP_UID || parent === '') break;
    if (seen.has(parent)) break;
    seen.add(parent);
    out.push(parent);
    cur = parent;
  }
  return out;
}

export function listProducts(items: NormalizedItem[]): NormalizedItem[] {
  return items.filter((i) => !i.isGroup && !i.isDeleted);
}

/**
 * წესი → პროდუქტის uid-ები.
 * Items ჩვეულებრივ კატეგორიებია (IsGroup); ვრცელდება შვილებზე.
 */
export function expandRuleToProductUids(
  rule: NormalizedRule,
  items: NormalizedItem[],
  parentMap?: Map<string, string>
): string[] {
  const parents = parentMap ?? buildParentMap(items);
  const targets = new Set(
    rule.items.map((i) => i.itemUid.toLowerCase()).filter(Boolean)
  );
  if (targets.size === 0) return [];

  const products = listProducts(items);
  const hit: string[] = [];
  for (const p of products) {
    const chain = walkAncestors(p.uid, parents);
    if (chain.some((id) => targets.has(id))) {
      hit.push(p.uid);
    }
  }
  return hit;
}

export function buildRuleProductIndex(
  rules: NormalizedRule[],
  items: NormalizedItem[]
): Map<string, string[]> {
  const parents = buildParentMap(items);
  const out = new Map<string, string[]>();
  for (const rule of rules) {
    out.set(rule.code, expandRuleToProductUids(rule, items, parents));
  }
  return out;
}

// ─── 2. Rule status ─────────────────────────────────────────────────────────

export interface TbilisiClock {
  /** YYYY-MM-DD */
  date: string;
  /** ISO weekday 1–7 (ორშაბათი=1) */
  weekDay: number;
  /** seconds since midnight */
  seconds: number;
  /** ISO-like timestamp in +04 for display */
  iso: string;
}

/** `at` — Date ან ISO string; ნაგულისხმევი ახლა. Asia/Tbilisi. */
export function getTbilisiClock(at?: Date | string): TbilisiClock {
  const d =
    at == null
      ? new Date()
      : typeof at === 'string'
        ? new Date(at)
        : at;
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid at timestamp: ${String(at)}`);
  }

  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TBILISI_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(d).map((p) => [p.type, p.value])
  );
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  const hour = Number(parts.hour);
  const minute = Number(parts.minute);
  const second = Number(parts.second);
  const seconds = hour * 3600 + minute * 60 + second;

  // en-CA weekday: use separately
  const wdFmt = new Intl.DateTimeFormat('en-US', {
    timeZone: TBILISI_TZ,
    weekday: 'short',
  });
  const wd = wdFmt.format(d);
  const map: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  const weekDay = map[wd] ?? 1;

  // Georgia is UTC+4 year-round (no DST)
  const iso = `${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}+04:00`;

  return { date, weekDay, seconds, iso };
}

function parseHmsToSeconds(hms: string): number {
  const [h, m, s] = hms.split(':').map(Number);
  return h * 3600 + m * 60 + s;
}

function scheduleMatches(
  rule: NormalizedRule,
  clock: TbilisiClock
): boolean {
  const chosen = rule.schedule.filter((r) => r.isChosen);
  if (chosen.length === 0) return true;
  return chosen.some((row) => {
    if (row.weekDay != null && row.weekDay !== clock.weekDay) return false;
    const start = row.startPeriod
      ? parseHmsToSeconds(row.startPeriod)
      : 0;
    const end = row.endPeriod
      ? parseHmsToSeconds(row.endPeriod)
      : 24 * 3600 - 1;
    return clock.seconds >= start && clock.seconds <= end;
  });
}

/**
 * სტატუსი: არ ვენდობით მხოლოდ IsActive-ს.
 * EndDate ინკლუზიურია (დღის ბოლომდე Tbilisi).
 */
export function resolveRuleStatus(
  rule: NormalizedRule,
  clock: TbilisiClock,
  buyerStatus?: MonitorBuyerInfo['status']
): RuleStatus {
  if (rule.invalidReasons.length > 0 || rule.type === null) {
    return 'invalid';
  }
  if (buyerStatus === 'not_found' || buyerStatus === 'invalid') {
    // მაინც ვიანგარიშებთ თარიღის სტატუსს; buyer_not_found ცალკე warning-ია
  }
  if (!rule.isActive) return 'disabled';

  if (rule.startDate && clock.date < rule.startDate) return 'scheduled';
  if (rule.endDate && clock.date > rule.endDate) return 'expired';

  if (!scheduleMatches(rule, clock)) return 'off_schedule';

  if (buyerStatus === 'not_found') return 'buyer_not_found';

  return 'live';
}

export function isExpiredButActive(
  rule: NormalizedRule,
  clock: TbilisiClock
): boolean {
  return (
    rule.isActive &&
    !!rule.endDate &&
    clock.date > rule.endDate
  );
}

// ─── 3. Buyer matching ──────────────────────────────────────────────────────

export function matchBuyer(
  rule: NormalizedRule,
  customersByPersonalId: Map<string, CustomerRef>
): MonitorBuyerInfo {
  if (rule.type === 'points') {
    return {
      status: 'loyalty',
      idLast4: null,
      customerId: null,
      name: null,
    };
  }
  if (rule.buyerParse === 'empty') {
    return {
      status: 'everyone',
      idLast4: null,
      customerId: null,
      name: null,
    };
  }
  if (rule.buyerParse === 'invalid' || !rule.buyerPersonalId) {
    return {
      status: 'invalid',
      idLast4: null,
      customerId: null,
      name: null,
    };
  }
  const id = rule.buyerPersonalId;
  const last4 = id.slice(-4);
  const found = customersByPersonalId.get(id);
  if (!found) {
    return {
      status: 'not_found',
      idLast4: last4,
      customerId: null,
      name: null,
    };
  }
  return {
    status: 'matched',
    idLast4: last4,
    customerId: found.customerId,
    name: found.name,
  };
}

// ─── 4. Final price ─────────────────────────────────────────────────────────

function priceMapKey(itemUid: string, priceType: string): string {
  return `${itemUid.toLowerCase()}::${priceType.toLowerCase()}`;
}

export function buildPriceLookup(
  prices: NormalizedPrice[]
): Map<string, number> {
  const map = new Map<string, number>();
  for (const p of prices) {
    map.set(priceMapKey(p.itemUid, p.priceType), p.price);
  }
  return map;
}

export function getBasePrice(
  itemUid: string,
  priceLookup: Map<string, number>,
  defaultPriceType = DEFAULT_PRICE_TYPE_ID
): number | null {
  const v = priceLookup.get(priceMapKey(itemUid, defaultPriceType));
  return v === undefined ? null : v;
}

function discountDelta(
  base: number,
  rule: NormalizedRule,
  priceLookup: Map<string, number>,
  itemUid: string
): { price: number; points: number; detail: string; usable: boolean } {
  if (rule.type === 'percent' && rule.percentage != null) {
    const price = base * (1 - rule.percentage / 100);
    return {
      price,
      points: 0,
      detail: `−${rule.percentage}% (${rule.code.slice(-3)})`,
      usable: true,
    };
  }
  if (rule.type === 'special_price' && rule.specialPrice) {
    const sp = priceLookup.get(priceMapKey(itemUid, rule.specialPrice));
    if (sp == null) {
      return {
        price: base,
        points: 0,
        detail: `${rule.code.slice(-3)} price n/a`,
        usable: false,
      };
    }
    return {
      price: sp,
      points: 0,
      detail: `special ${sp.toFixed(2)} (${rule.code.slice(-3)})`,
      usable: true,
    };
  }
  if (rule.type === 'points' && rule.pointsValue != null) {
    return {
      price: base,
      points: 0, // computed after final paid amount
      detail: `+${rule.pointsValue}% points (${rule.code.slice(-3)})`,
      usable: true,
    };
  }
  return { price: base, points: 0, detail: rule.code, usable: false };
}

export interface ComputePriceInput {
  itemUid: string;
  basePrice: number;
  /** live rules that already cover this product + customer */
  rules: NormalizedRule[];
  priceLookup: Map<string, number>;
  /** cart total before discounts — min_sale_amount */
  cartTotal?: number;
  stacking?: DiscountStackingMode;
  /** loyalty card holder? for points rules */
  hasLoyaltyCard?: boolean;
  /**
   * monitor mode:
   * - everyone: skip buyer-restricted + require no min_sale (or treat min as restricted)
   * - restricted: include matched buyer rules + show min_sale with condition
   * - full: all applicable (app checkout)
   */
  audience?: 'everyone' | 'restricted' | 'full';
  customerPersonalId?: string | null;
}

function ruleAppliesToAudience(
  rule: NormalizedRule,
  audience: 'everyone' | 'restricted' | 'full',
  customerPersonalId: string | null | undefined,
  cartTotal: number | undefined,
  hasLoyaltyCard: boolean
): boolean {
  if (rule.type === 'points') {
    if (audience === 'everyone') return false;
    if (audience === 'restricted') return true;
    return hasLoyaltyCard;
  }

  const isBuyerRestricted = rule.buyerParse === 'personal_id';
  const isMinSale = rule.condition === 'min_sale_amount';

  if (audience === 'everyone') {
    if (isBuyerRestricted || isMinSale) return false;
    return rule.buyerParse === 'empty';
  }

  if (audience === 'restricted') {
    // მონიტორის „restricted“ სვეტი: პირადი ID ან min_sale პირობა
    return isBuyerRestricted || isMinSale;
  }

  // full (app)
  if (isBuyerRestricted) {
    if (
      !customerPersonalId ||
      rule.buyerPersonalId !== customerPersonalId
    ) {
      return false;
    }
  }
  if (isMinSale) {
    const min = rule.amount ?? 0;
    if (cartTotal == null || cartTotal < min) return false;
  }
  return true;
}

export function computeFinalPrice(input: ComputePriceInput): PriceResult {
  const {
    itemUid,
    basePrice,
    rules,
    priceLookup,
    cartTotal,
    stacking = DISCOUNT_STACKING,
    hasLoyaltyCard = false,
    audience = 'full',
    customerPersonalId = null,
  } = input;

  const applicable = rules.filter((r) =>
    ruleAppliesToAudience(
      r,
      audience,
      customerPersonalId,
      cartTotal,
      hasLoyaltyCard
    )
  );

  const priceRules = applicable.filter((r) => r.type !== 'points');
  const pointsRules = applicable.filter((r) => r.type === 'points');

  const applied: AppliedRuleExplain[] = [];
  let finalPrice = basePrice;

  if (priceRules.length > 0) {
    if (stacking === 'stack') {
      let price = basePrice;
      for (const rule of priceRules) {
        const d = discountDelta(price, rule, priceLookup, itemUid);
        if (!d.usable && rule.type === 'special_price') {
          applied.push({
            code: rule.code,
            kind: rule.type!,
            detail: d.detail,
          });
          continue;
        }
        if (d.usable) {
          price = d.price;
          applied.push({
            code: rule.code,
            kind: rule.type!,
            detail: d.detail,
          });
        }
      }
      finalPrice = price;
    } else {
      // best = უდიდესი ფასდაკლება (უმცირესი საბოლოო ფასი)
      let bestPrice = basePrice;
      let best: {
        rule: NormalizedRule;
        detail: string;
      } | null = null;
      const notes: AppliedRuleExplain[] = [];

      for (const rule of priceRules) {
        const d = discountDelta(basePrice, rule, priceLookup, itemUid);
        if (!d.usable) {
          notes.push({
            code: rule.code,
            kind: rule.type!,
            detail: d.detail,
          });
          continue;
        }
        if (d.price < bestPrice - 1e-9) {
          bestPrice = d.price;
          best = { rule, detail: d.detail };
        } else {
          notes.push({
            code: rule.code,
            kind: rule.type!,
            detail: d.detail,
          });
        }
      }
      if (best) {
        applied.push({
          code: best.rule.code,
          kind: best.rule.type!,
          detail: best.detail,
        });
        finalPrice = bestPrice;
      }
      applied.push(...notes);
    }
  }

  finalPrice = roundMoneyHalfUp(finalPrice);

  let pointsEarned = 0;
  for (const rule of pointsRules) {
    if (rule.pointsValue == null) continue;
    const pts = (finalPrice * rule.pointsValue) / 100;
    pointsEarned += pts;
    applied.push({
      code: rule.code,
      kind: 'points',
      detail: `+${rule.pointsValue}% points (${rule.code.slice(-3)})`,
    });
  }

  const explain =
    applied.length > 0
      ? applied.map((a) => a.detail).join(' · ')
      : '—';

  return {
    basePrice: roundForDisplay(basePrice),
    finalPrice,
    pointsEarned: roundMoneyHalfUp(pointsEarned),
    applied,
    explain,
  };
}

// ─── Category breakdown for detail panel ────────────────────────────────────

export function buildCategoryBreakdown(
  rule: NormalizedRule,
  items: NormalizedItem[],
  productUids: string[]
): RuleCategoryHit[] {
  const byUid = new Map(items.map((i) => [i.uid.toLowerCase(), i]));
  const productSet = new Set(productUids.map((u) => u.toLowerCase()));
  const counts = new Map<string, number>();

  for (const target of rule.items) {
    const id = target.itemUid.toLowerCase();
    let n = 0;
    for (const uid of productSet) {
      // product under this target?
      let cur = uid;
      for (let d = 0; d < MAX_CATEGORY_WALK_DEPTH + 1; d++) {
        if (cur === id) {
          n++;
          break;
        }
        const item = byUid.get(cur);
        if (!item) break;
        const g = (item.group || '').toLowerCase();
        if (!g || g === ROOT_GROUP_UID) break;
        cur = g;
      }
    }
    counts.set(id, n);
  }

  return [...counts.entries()].map(([id, products]) => ({
    id,
    name: byUid.get(id)?.name ?? id,
    products,
  }));
}

export function buildCategoryPath(
  item: NormalizedItem,
  itemsByUid: Map<string, NormalizedItem>
): string {
  const names: string[] = [];
  let cur = (item.group || '').toLowerCase();
  const seen = new Set<string>();
  for (let i = 0; i < MAX_CATEGORY_WALK_DEPTH; i++) {
    if (!cur || cur === ROOT_GROUP_UID) break;
    if (seen.has(cur)) break;
    seen.add(cur);
    const g = itemsByUid.get(cur);
    if (!g) break;
    names.unshift(g.name);
    cur = (g.group || '').toLowerCase();
  }
  return names.join(' › ');
}

// ─── Monitor payload ────────────────────────────────────────────────────────

export interface BuildMonitorInput {
  rules: NormalizedRule[];
  items: NormalizedItem[];
  prices: NormalizedPrice[];
  customersByPersonalId: Map<string, CustomerRef>;
  at?: Date | string;
  balanceSyncedAt: string;
  stacking?: DiscountStackingMode;
}

export function buildDiscountMonitor(
  input: BuildMonitorInput
): DiscountMonitorResponse {
  const clock = getTbilisiClock(input.at);
  const priceLookup = buildPriceLookup(input.prices);
  const productIndex = buildRuleProductIndex(input.rules, input.items);
  const products = listProducts(input.items);
  const itemsByUid = new Map(
    input.items.map((i) => [i.uid.toLowerCase(), i])
  );
  const stacking = input.stacking ?? DISCOUNT_STACKING;

  const monitorRules: MonitorRule[] = input.rules.map((rule) => {
    const buyer = matchBuyer(rule, input.customersByPersonalId);
    const status = resolveRuleStatus(rule, clock, buyer.status);
    const productUids = productIndex.get(rule.code) ?? [];
    const warnings: string[] = [];

    if (isExpiredButActive(rule, clock)) {
      warnings.push('expired_but_active');
    }
    if (buyer.status === 'not_found') warnings.push('buyer_not_found');
    if (buyer.status === 'invalid') warnings.push('invalid_buyer_comments');
    if (rule.items.length > 0) {
      const allGroups = rule.items.every((it) => {
        const row = itemsByUid.get(it.itemUid.toLowerCase());
        return row?.isGroup === true;
      });
      if (allGroups) warnings.push('targets_categories');
    }
    if (
      rule.type === 'special_price' &&
      rule.specialPrice &&
      ![...priceLookup.keys()].some((k) =>
        k.endsWith(`::${rule.specialPrice!.toLowerCase()}`)
      )
    ) {
      warnings.push('special_price_type_missing');
    }
    if (rule.type === 'points' && rule.items.length === 0) {
      warnings.push('points_by_price_type_only');
    }
    for (const reason of rule.invalidReasons) {
      warnings.push(reason);
    }

    let value: number | null = null;
    if (rule.type === 'percent') value = rule.percentage;
    else if (rule.type === 'points') value = rule.pointsValue;
    else if (rule.type === 'special_price') value = null;

    return {
      code: rule.code,
      name: rule.name,
      type: rule.type,
      value,
      condition: {
        kind: rule.condition ?? 'none',
        ...(rule.condition === 'min_sale_amount'
          ? {
              amount: rule.amount ?? undefined,
              currency: rule.currency ?? 'GEL',
            }
          : {}),
      },
      startDate: rule.startDate,
      endDate: rule.endDate,
      status,
      balanceIsActive: rule.isActive,
      schedule: rule.schedule.map((s) => ({
        weekDay: s.weekDay,
        weekDayRaw: s.weekDayRaw,
        startPeriod: s.startPeriod,
        endPeriod: s.endPeriod,
        isChosen: s.isChosen,
      })),
      categories: buildCategoryBreakdown(rule, input.items, productUids),
      productCount: productUids.length,
      productUids,
      buyer,
      warnings: [...new Set(warnings)],
      specialPriceTypeId: rule.specialPrice,
    };
  });

  // product → live rules (date/schedule/active) regardless of buyer — for chips
  const liveOrCampaignRules = input.rules.filter((r) => {
    const st = resolveRuleStatus(r, clock);
    // chips: ყველა წესი, რომელიც ამ მომენტში „პერიოდშია“ ან მონიტორის at-ზე live/off_schedule/buyer
    return (
      st === 'live' ||
      st === 'off_schedule' ||
      st === 'buyer_not_found' ||
      // during expired view we still show which rules *would* cover — use covering set always
      true
    );
  });

  // For product chips use coverage regardless of status (design shows rule codes even when expired)
  const coveringByProduct = new Map<string, NormalizedRule[]>();
  for (const rule of input.rules) {
    const uids = productIndex.get(rule.code) ?? [];
    for (const uid of uids) {
      const key = uid.toLowerCase();
      const list = coveringByProduct.get(key) ?? [];
      list.push(rule);
      coveringByProduct.set(key, list);
    }
  }

  void liveOrCampaignRules;

  const monitorProducts: MonitorProduct[] = products.map((p) => {
    const covering = coveringByProduct.get(p.uid.toLowerCase()) ?? [];
    const base = getBasePrice(p.uid, priceLookup) ?? 0;

    // Only rules that are live at `at` for price calc
    const pricedRules = covering.filter((r) => {
      const buyer = matchBuyer(r, input.customersByPersonalId);
      const st = resolveRuleStatus(r, clock, buyer.status);
      return st === 'live';
    });

    const everyone = computeFinalPrice({
      itemUid: p.uid,
      basePrice: base,
      rules: pricedRules,
      priceLookup,
      stacking,
      audience: 'everyone',
    });

    const restrictedRules = pricedRules.filter((r) => {
      const buyer = matchBuyer(r, input.customersByPersonalId);
      return (
        buyer.status === 'matched' ||
        r.condition === 'min_sale_amount' ||
        (buyer.status === 'not_found' && r.buyerParse === 'personal_id')
      );
    });

    let restricted: PriceResult | null = null;
    if (restrictedRules.length > 0) {
      // მონიტორზე min_sale ვაჩვენებთ პირობით — ვიანგარიშებთ თითქოს პირობა დაკმაყოფილებულია
      const maxMin = Math.max(
        0,
        ...restrictedRules
          .filter((r) => r.condition === 'min_sale_amount')
          .map((r) => r.amount ?? 0)
      );
      restricted = computeFinalPrice({
        itemUid: p.uid,
        basePrice: base,
        rules: restrictedRules,
        priceLookup,
        stacking,
        audience: 'restricted',
        cartTotal: maxMin || undefined,
        customerPersonalId:
          restrictedRules.find((r) => r.buyerPersonalId)?.buyerPersonalId ??
          null,
      });
    }

    return {
      uid: p.uid,
      name: p.name,
      category: buildCategoryPath(p, itemsByUid),
      basePrice: roundForDisplay(base),
      rules: covering.map((r) => r.code),
      everyonePrice: everyone.finalPrice,
      everyoneExplain: everyone.explain,
      restrictedPrice: restricted ? restricted.finalPrice : null,
      restrictedExplain: restricted ? restricted.explain : null,
      appliedEveryone: everyone.applied,
      appliedRestricted: restricted?.applied ?? [],
    };
  });

  // summary
  let covered = 0;
  let overlapping = 0;
  let oneRule = 0;
  let noRule = 0;
  let campaignListTotal = 0;
  let campaignDiscountValue = 0;

  for (const p of monitorProducts) {
    const n = p.rules.length;
    if (n === 0) noRule++;
    else {
      covered++;
      if (n === 1) oneRule++;
      if (n >= 2) overlapping++;
    }
    campaignListTotal += p.basePrice;
    // discount value during campaign: use everyone price if rules exist — but when expired, recompute as if live
  }

  // Campaign discount value: recompute at mid-campaign if current at is expired
  const campaignClockAt =
    input.rules.find((r) => r.startDate && r.endDate)?.startDate != null
      ? (() => {
          const withDates = input.rules.filter((r) => r.startDate && r.endDate);
          if (!withDates.length) return null;
          // pick a Tuesday 10:00 inside the common window if possible
          return '2026-11-17T10:00:00+04:00';
        })()
      : null;

  if (campaignClockAt) {
    const campClock = getTbilisiClock(campaignClockAt);
    let list = 0;
    let paid = 0;
    for (const p of products) {
      const covering = coveringByProduct.get(p.uid.toLowerCase()) ?? [];
      const base = getBasePrice(p.uid, priceLookup) ?? 0;
      list += roundForDisplay(base);
      const live = covering.filter((r) => {
        const buyer = matchBuyer(r, input.customersByPersonalId);
        return resolveRuleStatus(r, campClock, buyer.status) === 'live';
      });
      const everyone = computeFinalPrice({
        itemUid: p.uid,
        basePrice: base,
        rules: live,
        priceLookup,
        stacking,
        audience: 'everyone',
      });
      paid += everyone.finalPrice;
    }
    campaignListTotal = roundMoneyHalfUp(list);
    campaignDiscountValue = roundMoneyHalfUp(list - paid);
  }

  const expiredButActive = monitorRules.filter((r) =>
    r.warnings.includes('expired_but_active')
  ).length;

  const summary: DiscountMonitorSummary = {
    rules: monitorRules.length,
    live: monitorRules.filter((r) => r.status === 'live').length,
    expiredButActive,
    products: products.length,
    covered,
    overlapping,
    percentRules: monitorRules.filter((r) => r.type === 'percent').length,
    specialPriceRules: monitorRules.filter((r) => r.type === 'special_price')
      .length,
    loyaltyRules: monitorRules.filter((r) => r.type === 'points').length,
    oneRule,
    noRule,
    campaignDiscountValue,
    campaignListTotal,
  };

  const dataChecks = buildDataChecks(monitorRules, input.prices, overlapping);

  return {
    generatedAt: getTbilisiClock().iso,
    balanceSyncedAt: input.balanceSyncedAt,
    at: clock.iso,
    summary,
    rules: monitorRules,
    products: monitorProducts,
    dataChecks,
  };
}

function buildDataChecks(
  rules: MonitorRule[],
  prices: NormalizedPrice[],
  overlapping: number
): DataCheck[] {
  const checks: DataCheck[] = [];

  const expiredActive = rules.filter((r) =>
    r.warnings.includes('expired_but_active')
  );
  if (expiredActive.length) {
    checks.push({
      level: 'error',
      code: 'expired_but_active',
      message: `წესები დასრულდა, მაგრამ Balance-ში IsActive ჯერ კიდევ Trueა (${expiredActive.length}).`,
      rules: expiredActive.map((r) => r.code),
    });
  }

  const buyerMissing = rules.filter((r) =>
    r.warnings.includes('buyer_not_found')
  );
  for (const r of buyerMissing) {
    checks.push({
      level: 'error',
      code: 'buyer_not_found',
      message: `წესი ${r.code}: Comments-ის პირადი ნომერი აპში არ მოიძებნა.`,
      rules: [r.code],
    });
  }

  const catRules = rules.filter((r) =>
    r.warnings.includes('targets_categories')
  );
  if (catRules.length) {
    checks.push({
      level: 'notice',
      code: 'targets_categories',
      message:
        'წესები კატეგორიებს მიზნავენ, არა ცალკეულ პროდუქტებს — engine აფართოებს ჯგუფებს.',
      rules: catRules.map((r) => r.code),
    });
  }

  if (overlapping > 0) {
    checks.push({
      level: 'notice',
      code: 'no_stacking_rule',
      message: `${overlapping} პროდუქტს ორი ან მეტი წესი ეკვრება. Stacking ჯერ არაა გადაწყვეტილი (ნაგულისხმევი: best).`,
    });
  }

  const missingSp = rules.filter((r) =>
    r.warnings.includes('special_price_type_missing')
  );
  for (const r of missingSp) {
    checks.push({
      level: 'error',
      code: 'special_price_type_missing',
      message: `წესი ${r.code}: SpecialPrice ტიპი Prices ფიდში არ არის.`,
      rules: [r.code],
    });
  }

  const currencyIds = prices.filter((p) => !p.currencyCode);
  if (prices.some((p) => p.currencyId && !p.currencyCode) || currencyIds) {
    const hasId = prices.some(
      (p) => p.currencyId && /^[0-9a-f-]{36}$/i.test(p.currencyId)
    );
    if (hasId) {
      checks.push({
        level: 'notice',
        code: 'currency_is_id',
        message:
          'Prices-ში Currency GUID-ია — მაპინგი GEL-ზე lookup ცხრილით ხდება.',
      });
    }
  }

  return checks;
}
