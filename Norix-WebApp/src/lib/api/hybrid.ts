// SPEC-002 §6. Explicit public search contract, no local post-filtering.
export type HybridQuery = {
  filters: Record<string, unknown>;
  search?: string;
  categoryId?: string;
  categoryName?: string;
  subcategories?: string[];
  page: number;
  limit: number;
  sort: string;
};
export async function requestHybrid(
  base: string,
  query: HybridQuery,
  signal: AbortSignal,
) {
  const response = await fetch(base + "/filter-fields/hybrid/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify(query),
  });
  if (!response.ok) throw new Error("Catalogue search failed");
  return response.json();
}
