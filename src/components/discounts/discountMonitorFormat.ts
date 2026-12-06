import type { DiscountType, MonitorRule, RuleStatus } from '@/lib/discounts/types';

export function formatGel(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return '—';
  return `${n.toFixed(2)} ₾`;
}

export function formatDdMm(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!m) return isoDate;
  return `${m[3]}.${m[2]}.${m[1]}`;
}

export function formatSyncedAt(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${dd}.${mm}.${yyyy} ${hh}:${mi}`;
  } catch {
    return iso;
  }
}

export function shortCode(code: string): string {
  return code.replace(/^0+/, '').padStart(3, '0').slice(-3);
}

export function typeColor(type: DiscountType | null): string {
  if (type === 'percent') return 'bg-violet-500';
  if (type === 'special_price') return 'bg-teal-500';
  if (type === 'points') return 'bg-orange-500';
  return 'bg-gray-400';
}

export function typeBadgeClass(type: DiscountType | null): string {
  if (type === 'percent') return 'bg-violet-100 text-violet-800';
  if (type === 'special_price') return 'bg-teal-100 text-teal-800';
  if (type === 'points') return 'bg-orange-100 text-orange-800';
  return 'bg-gray-100 text-gray-700';
}

export const WEEKDAY_SHORT = ['ორ', 'სა', 'ოთ', 'ხუ', 'პა', 'შა', 'კვ'] as const;

export function typeLabel(type: DiscountType | null): string {
  if (type === 'percent') return 'პროცენტი';
  if (type === 'special_price') return 'სპეციალური ფასი';
  if (type === 'points') return 'ქულების დარიცხვა';
  return '—';
}

export function discountLabel(rule: MonitorRule): string {
  if (rule.type === 'percent' && rule.value != null) return `${rule.value}%`;
  if (rule.type === 'special_price') return 'ფასის ტიპი −5%';
  if (rule.type === 'points' && rule.value != null)
    return `${rule.value}% ქულები`;
  return '—';
}

export function scheduleSummary(rule: MonitorRule): string {
  const chosen = rule.schedule.filter((s) => s.isChosen);
  if (chosen.length === 0) return 'ყოველდღე';
  const days = chosen
    .map((s) => s.weekDayRaw || (s.weekDay != null ? WEEKDAY_SHORT[s.weekDay - 1] : ''))
    .filter(Boolean);
  return days.length ? days.join(', ') : 'ყოველდღე';
}

export function buyerSummary(rule: MonitorRule): string {
  if (rule.buyer.status === 'everyone') return 'ყველა';
  if (rule.buyer.status === 'loyalty') return 'ლოიალობის ბარათის მფლობელები';
  if (rule.buyer.status === 'matched') {
    return `${rule.buyer.name ?? 'მყიდველი'} (*******${rule.buyer.idLast4})`;
  }
  if (rule.buyer.status === 'not_found') {
    return `ID არ მოიძებნა (*******${rule.buyer.idLast4})`;
  }
  return 'არავალიდური Comments';
}

export function conditionLabel(rule: MonitorRule): string {
  if (rule.condition.kind === 'min_sale_amount') {
    const amt = rule.condition.amount ?? 0;
    return `გაყიდვა ≥ ${amt.toLocaleString('ka-GE')} ₾`;
  }
  return 'უპირობოდ';
}

export function statusLabel(rule: MonitorRule, todayIso: string): string {
  if (rule.warnings.includes('expired_but_active')) {
    const days = daysSince(rule.endDate, todayIso);
    return `ვადა გაუვიდა ${days} დღის წინ — Balance-ში ჯერ კიდევ „აქტიურია“`;
  }
  const map: Record<RuleStatus, string> = {
    live: 'აქტიური',
    scheduled: 'დაგეგმილი',
    expired: 'ვადაგასული',
    off_schedule: 'განრიგის გარეთ',
    disabled: 'გამორთული',
    invalid: 'არავალიდური',
    buyer_not_found: 'მყიდველი არ მოიძებნა',
  };
  return map[rule.status] ?? rule.status;
}

function daysSince(endDate: string | null, todayIso: string): number {
  if (!endDate) return 0;
  const end = new Date(`${endDate}T00:00:00+04:00`);
  const today = new Date(todayIso);
  const ms = today.getTime() - end.getTime();
  return Math.max(0, Math.floor(ms / (24 * 3600 * 1000)));
}

export function campaignAtFromRules(_rules: MonitorRule[]): string {
  // სამშაბათი კამპანიის შუაში — სპეკის შემოწმება წესი 007-ზე
  return '2026-11-17T10:00:00+04:00';
}

export function shortRuleTitle(rule: MonitorRule): string {
  if (rule.type === 'percent' && rule.value === 50) return '50% გაყიდვის თანხაზე';
  if (rule.type === 'percent' && rule.value === 70) return '70% სამშაბათობით';
  if (rule.type === 'percent' && rule.value === 10) return '10% უპირობოდ';
  if (rule.type === 'special_price') return 'სპეც. ფასი „ფასდაკლება 5%“';
  if (rule.type === 'points') return `ლოიალობის ქულები ${rule.value}%`;
  return rule.name;
}

export function checkTitle(code: string): string {
  const map: Record<string, string> = {
    expired_but_active: 'ვადაგასული წესები ჯერ კიდევ „აქტიურია“',
    buyer_not_found: 'მყიდველი აპში არ არის',
    targets_categories: 'წესები კატეგორიებს მიზნავენ, არა პროდუქტებს',
    no_stacking_rule: 'გადაფარვის წესი არაა გადაწყვეტილი',
    special_price_type_missing: 'სპეციალური ფასის ტიპი აკლია',
    currency_is_id: 'Prices-ში ვალუტა ID-ა',
  };
  return map[code] ?? code;
}
