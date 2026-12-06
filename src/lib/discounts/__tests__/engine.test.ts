import { describe, expect, it } from 'vitest';
import discountsFixture from '../__fixtures__/balance-discounts.json';
import itemsFixture from '../__fixtures__/balance-items.json';
import pricesFixture from '../__fixtures__/balance-prices.json';
import {
  buildDiscountMonitor,
  buildPriceLookup,
  buildRuleProductIndex,
  computeFinalPrice,
  expandRuleToProductUids,
  getBasePrice,
  getTbilisiClock,
  isExpiredButActive,
  listProducts,
  matchBuyer,
  resolveRuleStatus,
} from '../engine';
import {
  normalizeDiscountRules,
  normalizeItems,
  normalizePrices,
} from '../normalize';
import type { CustomerRef } from '../types';

const rules = normalizeDiscountRules(discountsFixture);
const items = normalizeItems(itemsFixture);
const prices = normalizePrices(pricesFixture);
const priceLookup = buildPriceLookup(prices);

describe('category expansion', () => {
  const index = buildRuleProductIndex(rules, items);

  it('008 → 107, 009 → 71, 007 → 13, 005 → 3; დელივერი uncovered', () => {
    expect(index.get('000000008')).toHaveLength(107);
    expect(index.get('000000009')).toHaveLength(71);
    expect(index.get('000000007')).toHaveLength(13);
    expect(index.get('000000005')).toHaveLength(3);
    expect(listProducts(items)).toHaveLength(108);

    const covered008 = new Set(
      (index.get('000000008') ?? []).map((u) => u.toLowerCase())
    );
    const delivery = listProducts(items).find((p) => p.name === 'დელივერი');
    expect(delivery).toBeTruthy();
    expect(covered008.has(delivery!.uid.toLowerCase())).toBe(false);
  });

  it('expandRuleToProductUids matches index', () => {
    const r008 = rules.find((r) => r.code === '000000008')!;
    expect(expandRuleToProductUids(r008, items)).toHaveLength(107);
  });
});

describe('rule status', () => {
  it('on 07.12.2026 all 5 are expired + expired_but_active', () => {
    const clock = getTbilisiClock('2026-12-07T12:00:00+04:00');
    for (const rule of rules) {
      expect(resolveRuleStatus(rule, clock)).toBe('expired');
      expect(isExpiredButActive(rule, clock)).toBe(true);
    }
  });

  it('?at=2026-11-17T10:00 (Tuesday) → 007 live; 008 live; 005 buyer_not_found', () => {
    const clock = getTbilisiClock('2026-11-17T10:00:00+04:00');
    expect(clock.weekDay).toBe(2);

    const r007 = rules.find((r) => r.code === '000000007')!;
    const r008 = rules.find((r) => r.code === '000000008')!;
    const r005 = rules.find((r) => r.code === '000000005')!;

    expect(resolveRuleStatus(r007, clock)).toBe('live');
    expect(resolveRuleStatus(r008, clock)).toBe('live');
    expect(
      resolveRuleStatus(r005, clock, 'not_found')
    ).toBe('buyer_not_found');
  });

  it('Monday during campaign → 007 off_schedule', () => {
    const clock = getTbilisiClock('2026-11-16T10:00:00+04:00');
    expect(clock.weekDay).toBe(1);
    const r007 = rules.find((r) => r.code === '000000007')!;
    expect(resolveRuleStatus(r007, clock)).toBe('off_schedule');
  });
});

describe('buyer matching', () => {
  it('007 matches customer; 005 not_found', () => {
    const customers = new Map<string, CustomerRef>([
      [
        '01001099356',
        {
          customerId: 'cust-007',
          name: 'ტესტ მომხმარებელი',
          personalId: '01001099356',
        },
      ],
    ]);
    const r007 = rules.find((r) => r.code === '000000007')!;
    const r005 = rules.find((r) => r.code === '000000005')!;
    const r008 = rules.find((r) => r.code === '000000008')!;

    expect(matchBuyer(r007, customers)).toMatchObject({
      status: 'matched',
      idLast4: '9356',
      name: 'ტესტ მომხმარებელი',
    });
    expect(matchBuyer(r005, customers)).toMatchObject({
      status: 'not_found',
      idLast4: '5530',
      customerId: null,
    });
    expect(matchBuyer(r008, customers).status).toBe('everyone');
  });
});

describe('price calculation', () => {
  const ethanol = listProducts(items).find(
    (p) => p.name === 'ეთანოლსეპტი 96% 200მლ'
  )!;
  const base = getBasePrice(ethanol.uid, priceLookup)!;
  const r008 = rules.find((r) => r.code === '000000008')!;

  it('base price is 7.125', () => {
    expect(base).toBe(7.125);
  });

  it('during campaign everyone pays 6.41 (−10%); today full 7.13 display', () => {
    const during = computeFinalPrice({
      itemUid: ethanol.uid,
      basePrice: base,
      rules: [r008],
      priceLookup,
      audience: 'everyone',
      stacking: 'best',
    });
    expect(during.finalPrice).toBe(6.41);
    expect(during.basePrice).toBe(7.13);

    const todayClock = getTbilisiClock('2026-12-07T12:00:00+04:00');
    expect(resolveRuleStatus(r008, todayClock)).toBe('expired');
    // monitor uses empty live rules → full price
    const today = computeFinalPrice({
      itemUid: ethanol.uid,
      basePrice: base,
      rules: [],
      priceLookup,
      audience: 'everyone',
    });
    expect(today.finalPrice).toBe(7.13);
  });
});

describe('buildDiscountMonitor', () => {
  it('summary matches fixture expectations on 2026-12-07', () => {
    const customers = new Map<string, CustomerRef>([
      [
        '01001099356',
        {
          customerId: 'cust-007',
          name: 'ტესტ',
          personalId: '01001099356',
        },
      ],
    ]);
    const monitor = buildDiscountMonitor({
      rules,
      items,
      prices,
      customersByPersonalId: customers,
      at: '2026-12-07T12:00:00+04:00',
      balanceSyncedAt: '2026-12-07T00:25:00+04:00',
    });

    expect(monitor.summary.rules).toBe(5);
    expect(monitor.summary.live).toBe(0);
    expect(monitor.summary.expiredButActive).toBe(5);
    expect(monitor.summary.products).toBe(108);
    expect(monitor.summary.covered).toBe(107);
    expect(monitor.summary.overlapping).toBeGreaterThan(0);
    expect(monitor.dataChecks.some((c) => c.code === 'expired_but_active')).toBe(
      true
    );
    expect(monitor.dataChecks.some((c) => c.code === 'buyer_not_found')).toBe(
      true
    );
    expect(
      monitor.dataChecks.some((c) => c.code === 'special_price_type_missing')
    ).toBe(true);

    // no full personal IDs in response
    const blob = JSON.stringify(monitor);
    expect(blob).not.toContain('01009015530');
    expect(blob).not.toContain('01001099356');
  });
});
