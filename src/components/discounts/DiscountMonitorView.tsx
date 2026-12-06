'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PageBreadCrumb from '@/components/common/PageBreadCrumb';
import { getAuthToken } from '@/lib/authToken';
import type {
  DiscountMonitorResponse,
  MonitorRule,
} from '@/lib/discounts/types';
import {
  WEEKDAY_SHORT,
  buyerSummary,
  campaignAtFromRules,
  checkTitle,
  conditionLabel,
  discountLabel,
  formatDdMm,
  formatGel,
  formatSyncedAt,
  scheduleSummary,
  shortCode,
  shortRuleTitle,
  statusLabel,
  typeBadgeClass,
  typeColor,
  typeLabel,
} from './discountMonitorFormat';

type ProductFilter = 'all' | 'overlap' | 'one' | 'none';
type TimeMode = 'today' | 'campaign';

export default function DiscountMonitorView() {
  const [data, setData] = useState<DiscountMonitorResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [timeMode, setTimeMode] = useState<TimeMode>('today');
  const [productFilter, setProductFilter] = useState<ProductFilter>('all');
  const [search, setSearch] = useState('');
  const detailRef = useRef<HTMLDivElement>(null);

  const selectRule = useCallback((code: string) => {
    setSelectedCode(code);
    // მობილურზე დეტალების პანელთან გადასვლა
    window.requestAnimationFrame(() => {
      detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }, []);

  const load = useCallback(
    async (opts?: { refresh?: boolean; mode?: TimeMode; rulesHint?: MonitorRule[] }) => {
      const mode = opts?.mode ?? timeMode;
      const refresh = opts?.refresh ?? false;
      if (refresh) setSyncing(true);
      else setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (refresh) params.set('refresh', '1');
        if (mode === 'campaign') {
          const at = campaignAtFromRules(opts?.rulesHint ?? data?.rules ?? []);
          params.set('at', at);
        }
        const qs = params.toString();
        const token = getAuthToken();
        const res = await fetch(
          `/api/balance/discount-monitor${qs ? `?${qs}` : ''}`,
          {
            cache: 'no-store',
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          }
        );
        const json = (await res.json()) as DiscountMonitorResponse & {
          ok?: boolean;
          error?: string;
        };
        if (!res.ok || json.ok === false) {
          throw new Error(json.error || `HTTP ${res.status}`);
        }
        setData(json);
        setSelectedCode((prev) => prev ?? json.rules[0]?.code ?? null);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [timeMode, data?.rules]
  );

  useEffect(() => {
    void load();
    // initial only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = useMemo(
    () => data?.rules.find((r) => r.code === selectedCode) ?? null,
    [data, selectedCode]
  );

  const filteredProducts = useMemo(() => {
    if (!data) return [];
    let list = data.products;
    if (productFilter === 'overlap') list = list.filter((p) => p.rules.length >= 2);
    if (productFilter === 'one') list = list.filter((p) => p.rules.length === 1);
    if (productFilter === 'none') list = list.filter((p) => p.rules.length === 0);
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.uid.toLowerCase().includes(q)
      );
    }
    return list;
  }, [data, productFilter, search]);

  const switchTime = async (mode: TimeMode) => {
    setTimeMode(mode);
    await load({ mode, rulesHint: data?.rules });
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <PageBreadCrumb pageTitle="ფასდაკლებების მონიტორი" />
        <p className="text-sm text-gray-500">იტვირთება Balance მონაცემები…</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="space-y-4">
        <PageBreadCrumb pageTitle="ფასდაკლებების მონიტორი" />
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
          <button
            type="button"
            className="ml-3 underline"
            onClick={() => void load({ refresh: true })}
          >
            ხელახლა
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { summary, rules, dataChecks } = data;
  const realTodayLabel = formatDdMm(
    new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tbilisi' })
  );
  const viewDateLabel = formatDdMm(data.at.slice(0, 10));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-gray-500">ადმინ პანელი › ფასდაკლებები</p>
          <h1 className="text-2xl font-semibold text-gray-900">
            ფასდაკლებების მონიტორი
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-gray-500">
            Balance-ის წესების მხოლოდ საკითხავი ხედი — იგივე engine, რაც მობილურ აპში.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-600">
            Balance მონაცემები · {formatSyncedAt(data.balanceSyncedAt)}
          </span>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void load({ refresh: true, mode: timeMode })}
            className="rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-60"
          >
            {syncing ? 'სინქი…' : 'ახლა სინქი'}
          </button>
        </div>
      </div>

      {summary.expiredButActive > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <strong className="font-semibold">
            ყველა {summary.expiredButActive} წესი დასრულდა{' '}
            {formatDdMm(rules[0]?.endDate)}-ზე, მაგრამ Balance მათ ჯერ კიდევ
            აქტიურად აჩვენებს.
          </strong>{' '}
          ყველა წესი აგზავნის IsActive: &quot;True&quot;. თუ აპი მხოლოდ IsActive-ს
          ამოწმებს, მომხმარებლები კვლავ იღებენ უკვე დასრულებულ ფასდაკლებებს.
          დღეს პროდუქტები სრული ფასით უნდა იყოს.
        </div>
      )}

      {/* Summary cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="წესები Balance-ში"
          value={`${summary.rules}`}
          sub={`${summary.live === 0 ? 'ყველა ვადაგასულია' : `${summary.live} აქტიური`} · ${summary.percentRules} პროცენტი, ${summary.specialPriceRules} სპეც. ფასი, ${summary.loyaltyRules} ლოიალობა`}
        />
        <SummaryCard
          title="დაფარული პროდუქტები"
          value={`${summary.covered} / ${summary.products}`}
          sub={
            summary.noRule === 1
              ? 'მხოლოდ „დელივერის“ წესი არ აქვს'
              : `${summary.noRule} წესის გარეშე`
          }
        />
        <SummaryCard
          title="გადაფარვები"
          value={`${summary.overlapping} პროდუქტი`}
          sub="ერთ პროდუქტზე ორი ან მეტი წესი"
        />
        <SummaryCard
          title="ფასდაკლების მოცულობა კამპანიაში"
          value={formatGel(summary.campaignDiscountValue)}
          sub={`~10% თითო პროდუქტზე · სია ${formatGel(summary.campaignListTotal)}`}
        />
      </div>

      <ValidityTimeline
        rules={rules}
        todayIso={data.at}
        todayLabel={viewDateLabel}
        selectedCode={selectedCode}
        onSelect={selectRule}
      />

      {/* წესების ცხრილი + მარჯვენა დეტალების პანელი */}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(18rem,1fr)]">
        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-100 px-4 py-3">
            <h2 className="text-sm font-semibold text-gray-900">წესები Balance-იდან</h2>
            <p className="mt-0.5 text-xs text-gray-500">
              სტრიქონზე დაჭერით დეტალები მარჯვენა პანელში გამოჩნდება
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-3 py-2.5 font-medium">კოდი</th>
                  <th className="px-3 py-2.5 font-medium">წესი</th>
                  <th className="px-3 py-2.5 font-medium">ფასდაკლება</th>
                  <th className="px-3 py-2.5 font-medium">პირობა</th>
                  <th className="px-3 py-2.5 font-medium">პროდუქტები</th>
                  <th className="px-3 py-2.5 font-medium">მყიდველები</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((rule) => {
                  const active = rule.code === selectedCode;
                  return (
                    <tr
                      key={rule.code}
                      onClick={() => selectRule(rule.code)}
                      className={`cursor-pointer border-t border-gray-100 transition-colors ${
                        active
                          ? 'bg-violet-50 ring-1 ring-inset ring-violet-200'
                          : 'hover:bg-gray-50'
                      }`}
                    >
                      <td className="px-3 py-3 align-top font-mono text-xs text-gray-500">
                        {rule.code}
                      </td>
                      <td className="max-w-[280px] px-3 py-3 align-top">
                        <div className="font-medium text-gray-900">
                          {shortRuleTitle(rule)}
                        </div>
                        <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-gray-500">
                          {rule.name}
                        </div>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${typeBadgeClass(rule.type)}`}
                        >
                          {discountLabel(rule)}
                        </span>
                      </td>
                      <td className="px-3 py-3 align-top text-xs text-gray-600">
                        {conditionLabel(rule)}
                      </td>
                      <td className="px-3 py-3 align-top text-xs text-gray-700">
                        {rule.type === 'points' && rule.productCount === 0
                          ? 'ფასის ტიპით'
                          : rule.productCount}
                      </td>
                      <td className="px-3 py-3 align-top text-xs">
                        <BuyerCell rule={rule} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <div ref={detailRef} className="xl:sticky xl:top-4">
          <RuleDetailPanel rule={selected} todayIso={data.at} allRules={rules} />
        </div>
      </div>

      {/* Product prices */}
      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-gray-900">
            პროდუქტის ფასები აპში
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-gray-200 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => void switchTime('today')}
                className={`rounded-md px-2.5 py-1 ${
                  timeMode === 'today'
                    ? 'bg-gray-900 text-white'
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                დღეს · {realTodayLabel}
              </button>
              <button
                type="button"
                onClick={() => void switchTime('campaign')}
                className={`rounded-md px-2.5 py-1 ${
                  timeMode === 'campaign'
                    ? 'bg-gray-900 text-white'
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                კამპანიის დროს
              </button>
            </div>
            {(
              [
                ['all', `ყველა ${summary.products}`],
                ['overlap', `გადაფარვა ${summary.overlapping}`],
                ['one', `ერთი წესი ${summary.oneRule}`],
                ['none', `წესის გარეშე ${summary.noRule}`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setProductFilter(key)}
                className={`rounded-full px-2.5 py-1 text-xs ${
                  productFilter === key
                    ? 'bg-violet-100 text-violet-800'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {label}
              </button>
            ))}
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="პროდუქტის ძიება…"
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs outline-none focus:border-violet-400"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500">
              <tr>
                <th className="px-3 py-2 font-medium">პროდუქტი</th>
                <th className="px-3 py-2 font-medium">სია ფასი</th>
                <th className="px-3 py-2 font-medium">წესები</th>
                <th className="px-3 py-2 font-medium">ყველა იხდის</th>
                <th className="px-3 py-2 font-medium">შეზღუდული მყიდველი</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.slice(0, 200).map((p) => (
                <tr key={p.uid} className="border-t border-gray-100">
                  <td className="px-3 py-2">
                    <div className="font-medium text-gray-900">{p.name}</div>
                    <div className="text-xs text-gray-500">{p.category || '—'}</div>
                  </td>
                  <td className="px-3 py-2 tabular-nums text-gray-700">
                    {formatGel(p.basePrice)}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {p.rules.length === 0 && (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                      {p.rules.map((code) => {
                        const rule = rules.find((r) => r.code === code);
                        return (
                          <span
                            key={code}
                            className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium text-white ${typeColor(rule?.type ?? null)}`}
                          >
                            {shortCode(code)}
                          </span>
                        );
                      })}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="font-medium tabular-nums text-gray-900">
                      {formatGel(p.everyonePrice)}
                    </div>
                    <div className="text-[11px] text-gray-500">{p.everyoneExplain}</div>
                  </td>
                  <td className="px-3 py-2">
                    {p.restrictedPrice == null ? (
                      <span className="text-gray-400">—</span>
                    ) : (
                      <>
                        <div className="font-medium tabular-nums text-gray-900">
                          {formatGel(p.restrictedPrice)}
                        </div>
                        <div className="text-[11px] text-gray-500">
                          {p.restrictedExplain}
                        </div>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-gray-100 px-4 py-3 text-xs text-gray-500">
          შეზღუდული მყიდველი = Comments-ში პირადი ნომრით ნაპოვნი მომხმარებელი. წესი
          009-ის სპეც. ფასი არ ჩანს, თუ ფასის ტიპი Prices ფიდში არაა. ნაჩვენებია{' '}
          {Math.min(filteredProducts.length, 200)} / {filteredProducts.length} სტრიქონი.
        </p>
      </section>

      {/* Weekly schedule + data checks */}
      <div className="grid gap-4 lg:grid-cols-2">
        <WeeklySchedule rules={rules} />
        <DataChecksPanel checks={dataChecks} />
      </div>
    </div>
  );
}

function SummaryCard({
  title,
  value,
  sub,
}: {
  title: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
        {title}
      </p>
      <p className="mt-1 text-2xl font-semibold text-gray-900">{value}</p>
      <p className="mt-1 text-xs text-gray-500">{sub}</p>
    </div>
  );
}

function BuyerCell({ rule }: { rule: MonitorRule }) {
  if (rule.buyer.status === 'everyone') {
    return <span className="text-gray-600">ყველა</span>;
  }
  if (rule.buyer.status === 'loyalty') {
    return <span className="text-gray-600">ლოიალობის ბარათის მფლობელები</span>;
  }
  if (rule.buyer.status === 'not_found') {
    return (
      <span className="text-red-600">
        ID არ მოიძებნა
        <span className="block text-[11px] text-red-500">
          ID *******{rule.buyer.idLast4} — აპში არაა
        </span>
      </span>
    );
  }
  if (rule.buyer.status === 'matched') {
    return (
      <span className="text-gray-800">
        {rule.buyer.name}
        <span className="block text-[11px] text-gray-500">
          ID *******{rule.buyer.idLast4}
        </span>
      </span>
    );
  }
  return <span className="text-red-600">არავალიდური Comments</span>;
}

function RuleDetailPanel({
  rule,
  todayIso,
  allRules,
}: {
  rule: MonitorRule | null;
  todayIso: string;
  allRules: MonitorRule[];
}) {
  if (!rule) {
    return (
      <section className="rounded-xl border border-dashed border-gray-200 bg-white p-6 text-center shadow-sm">
        <p className="text-sm text-gray-500">
          აირჩიე წესი ცხრილიდან ან ტაიმლაინიდან
        </p>
      </section>
    );
  }

  const overlapOthers = allRules
    .filter((r) => r.code !== rule.code)
    .filter((r) =>
      r.productUids.some((u) =>
        rule.productUids.map((x) => x.toLowerCase()).includes(u.toLowerCase())
      )
    )
    .map((r) => shortCode(r.code));

  const overlapCount = rule.productUids.filter((uid) =>
    allRules.some(
      (r) =>
        r.code !== rule.code &&
        r.productUids.some((u) => u.toLowerCase() === uid.toLowerCase())
    )
  ).length;

  const meta: Array<{ label: string; value: React.ReactNode }> = [
    { label: 'ტიპი', value: typeLabel(rule.type) },
    { label: 'ფასდაკლება', value: discountLabel(rule) },
    { label: 'პირობა', value: conditionLabel(rule) },
    {
      label: 'პერიოდი',
      value: `${formatDdMm(rule.startDate)} – ${formatDdMm(rule.endDate)}`,
    },
    { label: 'განრიგი', value: scheduleSummary(rule) },
    {
      label: 'მყიდველები',
      value: (
        <span
          className={
            rule.buyer.status === 'not_found' || rule.buyer.status === 'invalid'
              ? 'text-red-600'
              : undefined
          }
        >
          {buyerSummary(rule)}
        </span>
      ),
    },
  ];

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[11px] text-gray-400">{rule.code}</p>
          <h3 className="text-base font-semibold text-gray-900">
            {shortRuleTitle(rule)}
          </h3>
          <p className="mt-1 text-xs leading-snug text-gray-500">{rule.name}</p>
        </div>
        <span
          className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ${typeBadgeClass(rule.type)}`}
        >
          {discountLabel(rule)}
        </span>
      </div>

      <p className="mt-3 text-xs font-medium leading-snug text-red-600">
        {statusLabel(rule, todayIso)}
      </p>

      <dl className="mt-4 space-y-2 border-t border-gray-100 pt-3">
        {meta.map((row) => (
          <div key={row.label} className="grid grid-cols-[6.5rem_1fr] gap-2 text-xs">
            <dt className="text-gray-400">{row.label}</dt>
            <dd className="font-medium text-gray-800">{row.value}</dd>
          </div>
        ))}
      </dl>

      <h4 className="mt-5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
        კატეგორიები ამ წესში
      </h4>
      <ul className="mt-2 space-y-1.5">
        {rule.categories.map((c) => (
          <li
            key={c.id}
            className="flex items-center justify-between gap-2 text-sm text-gray-700"
          >
            <span className="truncate">{c.name}</span>
            <span className="shrink-0 tabular-nums text-gray-500">
              {c.products}
            </span>
          </li>
        ))}
        {rule.categories.length === 0 && (
          <li className="text-xs text-gray-400">კატეგორიის სამიზნეები არაა</li>
        )}
      </ul>

      {(rule.productCount >= 50 && overlapCount > 0) ||
      rule.warnings.includes('special_price_type_missing') ? (
        <div className="mt-4 space-y-2">
          {rule.productCount >= 50 && overlapCount > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-snug text-amber-950">
              თითქმის მთელ კატალოგს ფარავს. მისი {overlapCount} პროდუქტი სხვა
              წესსაც იღებს
              {overlapOthers.length ? ` (${overlapOthers.join(', ')})` : ''}.
            </div>
          )}
          {rule.warnings.includes('special_price_type_missing') && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-snug text-red-800">
              SpecialPrice ტიპი Prices ფიდში არ არის — სპეც. ფასი ვერ
              გამოითვლება.
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}

function ValidityTimeline({
  rules,
  todayIso,
  todayLabel,
  selectedCode,
  onSelect,
}: {
  rules: MonitorRule[];
  todayIso: string;
  todayLabel: string;
  selectedCode: string | null;
  onSelect: (code: string) => void;
}) {
  const dated = rules.filter((r) => r.startDate && r.endDate);
  if (!dated.length) return null;

  const today = todayIso.slice(0, 10);
  const starts = dated.map((r) => r.startDate!);
  const ends = dated.map((r) => r.endDate!);

  const earliest = starts.reduce((a, b) => (a < b ? a : b));
  const latestEnd = ends.reduce((a, b) => (a > b ? a : b));
  const rangeEnd = latestEnd > today ? latestEnd : today;

  const rangeStart = monthStart(earliest);
  const rangeFinish = monthEnd(rangeEnd);

  const minMs = dateMs(rangeStart, false);
  const maxMs = dateMs(rangeFinish, true);
  const span = Math.max(1, maxMs - minMs);

  const pct = (iso: string, endOfDay = false) =>
    Math.min(100, Math.max(0, ((dateMs(iso, endOfDay) - minMs) / span) * 100));

  const todayPct = pct(today);
  const months = listMonths(rangeStart, rangeFinish);

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-gray-900">მოქმედების ვადები</h2>
        <div className="flex flex-wrap gap-3 text-[11px] text-gray-500">
          <span className="inline-flex items-center gap-1.5">
            <i className="inline-block h-2.5 w-2.5 rounded-full bg-violet-500" />
            პროცენტი
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="inline-block h-2.5 w-2.5 rounded-full bg-teal-500" />
            სპეც. ფასი
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="inline-block h-2.5 w-2.5 rounded-full bg-orange-500" />
            ლოიალობის ქულები
          </span>
        </div>
      </div>

      <div className="grid grid-cols-[minmax(11rem,16rem)_1fr] gap-x-3">
        <div aria-hidden className="h-5" />
        <div className="relative h-5">
          {months.map((m) => (
            <span
              key={m.key}
              className="absolute top-0 -translate-x-1/2 text-[10px] font-medium uppercase tracking-wide text-gray-400"
              style={{ left: `${m.pct}%` }}
            >
              {m.label}
            </span>
          ))}
        </div>

        <div aria-hidden />
        <div className="relative mb-1 h-4">
          <span
            className="absolute top-0 z-20 -translate-x-1/2 whitespace-nowrap text-[10px] font-semibold text-red-600"
            style={{ left: `${todayPct}%` }}
          >
            დღეს · {todayLabel}
          </span>
        </div>

        {dated.map((rule) => {
          const left = pct(rule.startDate!);
          const right = pct(rule.endDate!, true);
          const width = Math.max(0.8, right - left);
          const active = rule.code === selectedCode;
          const rangeText = `${formatDdMm(rule.startDate)} – ${formatDdMm(rule.endDate)}`;
          return (
            <div key={rule.code} className="contents">
              <button
                type="button"
                onClick={() => onSelect(rule.code)}
                className={`flex h-9 items-center truncate rounded-md px-1.5 text-left text-xs transition-colors ${
                  active
                    ? 'bg-violet-50 text-violet-900'
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                <span className="mr-1.5 shrink-0 font-mono text-[10px] text-gray-400">
                  {rule.code}
                </span>
                <span className="truncate font-medium">{shortRuleTitle(rule)}</span>
              </button>
              <button
                type="button"
                onClick={() => onSelect(rule.code)}
                className="relative h-9 w-full"
                title={rangeText}
              >
                <div className="absolute inset-y-0 left-0 right-0 border-b border-gray-100" />
                <div
                  className={`absolute top-2 flex h-5 items-center overflow-hidden rounded-md px-2 text-[10px] font-medium text-white shadow-sm ${typeColor(rule.type)} ${
                    active ? 'ring-2 ring-violet-300 ring-offset-1' : ''
                  }`}
                  style={{ left: `${left}%`, width: `${width}%` }}
                >
                  <span className="truncate opacity-95">{rangeText}</span>
                </div>
                <div
                  className="pointer-events-none absolute bottom-0 top-0 z-10 w-px bg-red-500"
                  style={{ left: `${todayPct}%` }}
                />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function dateMs(iso: string, endOfDay: boolean): number {
  return new Date(
    `${iso}T${endOfDay ? '23:59:59' : '00:00:00'}+04:00`
  ).getTime();
}

function monthStart(iso: string): string {
  const [y, m] = iso.split('-').map(Number);
  return `${y}-${String(m).padStart(2, '0')}-01`;
}

function monthEnd(iso: string): string {
  const [y, m] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
}

function listMonths(
  rangeStart: string,
  rangeFinish: string
): Array<{ key: string; label: string; pct: number }> {
  const minMs = dateMs(rangeStart, false);
  const maxMs = dateMs(rangeFinish, true);
  const span = Math.max(1, maxMs - minMs);
  const out: Array<{ key: string; label: string; pct: number }> = [];
  const [sy, sm] = rangeStart.split('-').map(Number);
  const [ey, em] = rangeFinish.split('-').map(Number);
  let y = sy;
  let m = sm;
  while (y < ey || (y === ey && m <= em)) {
    const startIso = `${y}-${String(m).padStart(2, '0')}-01`;
    const endIso = monthEnd(startIso);
    const midMs = (dateMs(startIso, false) + dateMs(endIso, true)) / 2;
    const pct = ((midMs - minMs) / span) * 100;
    out.push({
      key: startIso,
      label: new Date(`${startIso}T12:00:00+04:00`).toLocaleString('ka-GE', {
        month: 'short',
        timeZone: 'Asia/Tbilisi',
      }),
      pct: Math.min(100, Math.max(0, pct)),
    });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

function WeeklySchedule({ rules }: { rules: MonitorRule[] }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <h2 className="mb-3 text-sm font-semibold text-gray-900">ყოველკვირეული განრიგი</h2>
      <div className="overflow-x-auto">
        <table className="min-w-full text-center text-xs">
          <thead>
            <tr className="text-gray-500">
              <th className="px-2 py-1 text-left font-medium">წესი</th>
              {WEEKDAY_SHORT.map((d) => (
                <th key={d} className="px-2 py-1 font-medium">
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rules.map((rule) => {
              const chosen = rule.schedule.filter((s) => s.isChosen);
              const days =
                chosen.length === 0
                  ? new Set([1, 2, 3, 4, 5, 6, 7])
                  : new Set(
                      chosen
                        .map((s) => s.weekDay)
                        .filter((d): d is number => d != null)
                    );
              return (
                <tr key={rule.code} className="border-t border-gray-100">
                  <td className="max-w-[14rem] px-2 py-1.5 text-left text-gray-700">
                    <span className="block truncate text-xs font-medium">
                      {shortRuleTitle(rule)}
                    </span>
                    <span className="font-mono text-[10px] text-gray-400">
                      {rule.code}
                    </span>
                  </td>
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                    <td key={d} className="px-2 py-1.5">
                      {days.has(d) ? (
                        <span
                          className={`inline-block h-5 w-5 rounded ${typeColor(rule.type)} opacity-80`}
                          title={WEEKDAY_SHORT[d - 1]}
                        />
                      ) : (
                        <span className="inline-block h-5 w-5 rounded bg-gray-100" />
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[11px] text-gray-500">
        IsChosen: No მწკრივებს engine უგულებელყოფს. ცარიელი განრიგი = ყველა დღე.
      </p>
    </section>
  );
}

function DataChecksPanel({
  checks,
}: {
  checks: DiscountMonitorResponse['dataChecks'];
}) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <h2 className="mb-3 text-sm font-semibold text-gray-900">მონაცემების შემოწმება</h2>
      <ul className="space-y-3">
        {checks.map((c) => (
          <li key={`${c.code}-${c.rules?.join(',') ?? ''}`} className="flex gap-2">
            <span
              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                c.level === 'error' ? 'bg-red-500' : 'bg-amber-500'
              }`}
            />
            <div>
              <p className="text-sm font-medium text-gray-900">
                {checkTitle(c.code)}
              </p>
              <p className="text-xs text-gray-600">{c.message}</p>
              {c.rules && c.rules.length > 0 && (
                <p className="mt-0.5 font-mono text-[11px] text-gray-400">
                  {c.rules.join(', ')}
                </p>
              )}
            </div>
          </li>
        ))}
        {checks.length === 0 && (
          <li className="text-sm text-gray-500">პრობლემა არ აღმოჩნდა.</li>
        )}
      </ul>
    </section>
  );
}
