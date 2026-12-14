"use client";
import { useEffect, useState } from "react";
import { requestHybrid } from "@/lib/api/hybrid";
import { API_CONFIG } from "@/config/api.config";
import { mapApiProduct } from "@/lib/api/products";
import { CatalogProductCard } from "./CatalogProductCard";

type Choice = string | boolean;
type Bounds = { min?: number; max?: number };
type Values = Record<string, Choice[] | Bounds>;
type Result = {
  products: Record<string, unknown>[];
  total: number;
  facets: {
    key: string;
    label: string;
    unit?: string;
    type: string;
    min?: number;
    max?: number;
    options: { label?: string; value: Choice; count: number }[];
  }[];
};
const button =
  "rounded-lg border border-norix-border px-3 py-2 text-sm hover:bg-norix-gray-100 disabled:opacity-50";
const describe = (v: Choice) =>
  typeof v === "boolean" ? (v ? "კი" : "არა") : v;
export function HybridCatalog({
  title,
  search,
  categoryId,
  subcategories,
  initial,
  sort,
  page,
  limit,
}: {
  title: string;
  search?: string;
  categoryId?: string;
  subcategories?: string[];
  initial: Bounds;
  sort: string;
  page: number;
  limit: number;
}) {
  const [query, setQuery] = useState({
    page,
    sort,
    filters: (initial.min != null || initial.max != null
      ? { price: initial }
      : {}) as Values,
  });
  const [draft, edit] = useState<Values>(query.filters);
  const [result, show] = useState<Result>();
  const [busy, loading] = useState(true),
    [error, warn] = useState(false),
    [term, find] = useState("");
  function set(next: typeof query) {
    loading(true);
    warn(false);
    setQuery(next);
  }
  useEffect(() => {
    const abort = new AbortController();
    requestHybrid(
      API_CONFIG.BASE_URL,
      { ...query, search, categoryId, subcategories, limit },
      abort.signal,
    )
      .then((data) => {
        if (!abort.signal.aborted) show(data);
      })
      .catch(() => {
        if (!abort.signal.aborted) warn(true);
      })
      .finally(() => {
        if (!abort.signal.aborted) loading(false);
      });
    return () => abort.abort();
  }, [query, search, categoryId, subcategories, limit]);
  function change(values: Values, k: string, v: Choice[] | Bounds) {
    const next = { ...values };
    if (Object.keys(v).length) next[k] = v;
    else delete next[k];
    return next;
  }
  function apply(filters: Values) {
    edit(filters);
    set({ ...query, filters, page: 1 });
  }
  return (
    <div className="mx-auto w-full px-4 py-6 md:px-8 lg:px-12">
      <h1 className="mb-6 text-2xl font-bold">{title}</h1>
      <div className="flex flex-col gap-8 lg:flex-row">
        <aside className="space-y-4 lg:w-72 lg:shrink-0">
          <input
            className={button + " w-full"}
            placeholder="ვარიანტის ძიება"
            value={term}
            onChange={(e) => find(e.target.value)}
          />
          {result?.facets.map((f) => {
            const v = draft[f.key],
              selected = Array.isArray(v) ? v : [],
              bounds = Array.isArray(v) ? {} : v || {};
            return (
              <details
                key={f.key}
                open
                className="border-b border-norix-border pb-3"
              >
                <summary className="cursor-pointer font-semibold">
                  {f.label} {f.unit}
                </summary>
                {f.type === "range" ? (
                  <div className="mt-2 flex gap-1">
                    {(["min", "max"] as const).map((k) => (
                      <input
                        type="number"
                        step="any"
                        className={button + " w-1/2"}
                        key={k}
                        aria-label={f.label + " " + k}
                        placeholder={String(f[k] ?? "")}
                        value={bounds[k] ?? ""}
                        onChange={(e) => {
                          const b = { ...bounds };
                          if (!e.target.value) delete b[k];
                          else b[k] = e.target.valueAsNumber;
                          edit(change(draft, f.key, b));
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="max-h-56 overflow-auto">
                    {f.options
                      .filter((o) =>
                        (o.label || describe(o.value))
                          .toLowerCase()
                          .includes(term.toLowerCase()),
                      )
                      .map((o) => (
                        <label
                          key={String(o.value)}
                          className="mt-2 block text-sm"
                        >
                          <input
                            type="checkbox"
                            checked={selected.includes(o.value)}
                            onChange={(e) =>
                              edit(
                                change(
                                  draft,
                                  f.key,
                                  e.target.checked
                                    ? [...selected, o.value]
                                    : selected.filter((x) => x !== o.value),
                                ),
                              )
                            }
                          />{" "}
                          {o.label || describe(o.value)} ({o.count})
                        </label>
                      ))}
                  </div>
                )}
              </details>
            );
          })}
          <div className="sticky bottom-0 flex gap-2 bg-white py-3">
            <button
              onClick={() => apply(draft)}
              className="rounded-lg bg-norix-blue px-3 py-2 text-sm text-white"
            >
              გაფილტვრა
            </button>
            <button
              className={button}
              onClick={() => {
                find("");
                apply({});
              }}
            >
              გასუფთავება
            </button>
          </div>
        </aside>
        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex flex-wrap items-center justify-between">
            <span>
              {busy
                ? "იტვირთება…"
                : error
                  ? ""
                  : (result?.total ?? 0) + " პროდუქტი"}
            </span>
            <select
              className={button}
              value={query.sort}
              onChange={(e) => set({ ...query, sort: e.target.value, page: 1 })}
            >
              <option value="popular">სტანდარტული</option>
              <option value="price-asc">ფასი ↑</option>
              <option value="price-desc">ფასი ↓</option>
              <option value="name">სახელი</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(query.filters).map(([k, v]) => {
              const f = result?.facets.find((x) => x.key === k);
              return Array.isArray(v) ? (
                v.map((x) => (
                  <button
                    key={k + String(x)}
                    className={button}
                    onClick={() =>
                      apply(
                        change(
                          query.filters,
                          k,
                          v.filter((y) => y !== x),
                        ),
                      )
                    }
                  >
                    {f?.label}{" "}
                    {f?.options.find((o) => o.value === x)?.label ||
                      describe(x)}{" "}
                    ×
                  </button>
                ))
              ) : (
                <button
                  key={k}
                  className={button}
                  onClick={() => apply(change(query.filters, k, {}))}
                >
                  {f?.label} {v.min ?? "…"} – {v.max ?? "…"} ×
                </button>
              );
            })}
          </div>
          {error ? (
            <button className={button} onClick={() => set({ ...query })}>
              ჩატვირთვა ვერ მოხერხდა · ხელახლა ცდა
            </button>
          ) : (
            !busy &&
            result && (
              <>
                {!result.total && <p>პროდუქტი ვერ მოიძებნა</p>}
                <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
                  {result.products.map((raw) => (
                    <CatalogProductCard
                      key={String(raw.id)}
                      product={mapApiProduct(raw)}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-center gap-3">
                  <button
                    className={button}
                    disabled={query.page <= 1}
                    onClick={() => set({ ...query, page: query.page - 1 })}
                  >
                    წინა
                  </button>
                  {query.page} / {Math.max(1, Math.ceil(result.total / limit))}
                  <button
                    className={button}
                    disabled={query.page * limit >= result.total}
                    onClick={() => set({ ...query, page: query.page + 1 })}
                  >
                    შემდეგი
                  </button>
                </div>
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
}
