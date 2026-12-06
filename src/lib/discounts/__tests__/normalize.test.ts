import { describe, expect, it } from 'vitest';
import discountsFixture from '../__fixtures__/balance-discounts.json';
import {
  normalizeAmount,
  normalizeBalanceDate,
  normalizeBoolTrueFalse,
  normalizeBuyerComments,
  normalizeDiscountRules,
  normalizeDiscountType,
  normalizePeriodTime,
  normalizeWeekDay,
  normalizeYesNo,
  roundForDisplay,
  roundMoneyHalfUp,
} from '../normalize';

describe('normalizeBoolTrueFalse', () => {
  it('parses True/true case-insensitively', () => {
    expect(normalizeBoolTrueFalse('True')).toBe(true);
    expect(normalizeBoolTrueFalse('true')).toBe(true);
    expect(normalizeBoolTrueFalse('FALSE')).toBe(false);
  });
});

describe('normalizeYesNo', () => {
  it('parses Yes/No', () => {
    expect(normalizeYesNo('Yes')).toBe(true);
    expect(normalizeYesNo('No')).toBe(false);
  });
});

describe('normalizeBalanceDate', () => {
  it('converts DD.MM.YYYY to ISO date', () => {
    expect(normalizeBalanceDate('30.11.2026')).toBe('2026-11-30');
    expect(normalizeBalanceDate('29.08.2026')).toBe('2026-08-29');
  });

  it('returns null for malformed dates', () => {
    expect(normalizeBalanceDate('2026-11-30')).toBeNull();
    expect(normalizeBalanceDate('99.99.2026')).toBeNull();
  });
});

describe('normalizeAmount', () => {
  it('strips spaces and NBSP — rule 007 "1 000" → 1000', () => {
    expect(normalizeAmount('1 000')).toBe(1000);
    expect(normalizeAmount('1\u00a0000')).toBe(1000);
    expect(normalizeAmount('100')).toBe(100);
    expect(normalizeAmount('7.125')).toBe(7.125);
  });
});

describe('normalizePeriodTime', () => {
  it('normalizes 000:00:01 → 00:00:01', () => {
    expect(normalizePeriodTime('000:00:01')).toBe('00:00:01');
    expect(normalizePeriodTime('23:59:59')).toBe('23:59:59');
  });
});

describe('normalizeWeekDay', () => {
  it('maps Georgian weekdays to ISO 1–7', () => {
    expect(normalizeWeekDay('ორშაბათი')).toBe(1);
    expect(normalizeWeekDay('სამშაბათი')).toBe(2);
    expect(normalizeWeekDay('კვირა')).toBe(7);
  });
});

describe('normalizeDiscountType', () => {
  it('maps Balance Georgian types', () => {
    expect(normalizeDiscountType('პროცენტი')).toBe('percent');
    expect(normalizeDiscountType('სპეციალური ფასი')).toBe('special_price');
    expect(normalizeDiscountType('ქულების დარიცხვა')).toBe('points');
    expect(normalizeDiscountType('ახალი ტიპი')).toBeNull();
  });
});

describe('normalizeBuyerComments', () => {
  it('keeps exactly 11 digits as personal ID', () => {
    expect(normalizeBuyerComments('01009015530')).toEqual({
      raw: '01009015530',
      personalId: '01009015530',
      parse: 'personal_id',
    });
    expect(normalizeBuyerComments('')).toEqual({
      raw: '',
      personalId: null,
      parse: 'empty',
    });
    expect(normalizeBuyerComments('abc')).toMatchObject({ parse: 'invalid' });
  });
});

describe('round helpers', () => {
  it('display-rounds 7.125 → 7.13; money half-up 6.4125 → 6.41', () => {
    expect(roundForDisplay(7.125)).toBe(7.13);
    expect(roundMoneyHalfUp(7.125 * 0.9)).toBe(6.41);
  });
});

describe('normalizeDiscountRules — real Balance fixture', () => {
  const rules = normalizeDiscountRules(discountsFixture);

  it('loads 5 rules', () => {
    expect(rules).toHaveLength(5);
  });

  it('rule 007 Amount 1\\u00a0000 → 1000; schedule 000:00:01 → 00:00:01', () => {
    const r007 = rules.find((r) => r.code === '000000007')!;
    expect(r007.amount).toBe(1000);
    expect(r007.percentage).toBe(70);
    expect(r007.schedule[0]?.startPeriod).toBe('00:00:01');
    expect(r007.schedule[0]?.isChosen).toBe(true);
    expect(r007.schedule[0]?.weekDay).toBe(2);
    expect(r007.buyerPersonalId).toBe('01001099356');
  });

  it('rule 008 is unconditional 10%', () => {
    const r = rules.find((x) => x.code === '000000008')!;
    expect(r.type).toBe('percent');
    expect(r.percentage).toBe(10);
    expect(r.condition).toBe('none');
    expect(r.buyerParse).toBe('empty');
    expect(r.items).toHaveLength(8);
  });

  it('rule 009 special_price; rule 010 points 11', () => {
    const r009 = rules.find((x) => x.code === '000000009')!;
    expect(r009.type).toBe('special_price');
    expect(r009.specialPrice).toBe('95d16de2-4016-11f1-b190-005056b136db');
    const r010 = rules.find((x) => x.code === '000000010')!;
    expect(r010.type).toBe('points');
    expect(r010.pointsValue).toBe(11);
    expect(r010.roundUp).toBe(false);
  });

  it('dates become ISO', () => {
    const r = rules.find((x) => x.code === '000000005')!;
    expect(r.startDate).toBe('2026-08-29');
    expect(r.endDate).toBe('2026-11-30');
    expect(r.isActive).toBe(true);
  });
});
