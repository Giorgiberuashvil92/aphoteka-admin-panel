import { getBalanceItems } from './balanceSync';
function rowStr(row: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    const v = row[k];
    if (v !== null && v !== undefined && v !== '') return String(v).trim();
  }
  return '';
}

/** Balance Items რიგიდან — `sku` (Code) → ნომენკლატურის `uid` */
export function balanceUidForSku(
  balanceItemRows: Record<string, unknown>[],
  sku: string
): string | undefined {
  const s = sku.trim();
  if (!s) return undefined;
  for (const row of balanceItemRows) {
    if (String(row.IsGroup ?? '').toLowerCase() === 'true') continue;
    const code = rowStr(row, 'Code', 'code', 'SKU', 'sku');
    if (code !== s) continue;
    const uid = rowStr(row, 'uid', 'UID', 'Ref', 'UUID');
    if (uid) return uid;
  }
  return undefined;
}

export function rowsFromBalanceItemPricing(data: unknown): Record<string, unknown>[] {
  return getBalanceItems(data);
}

/**
 * ItemPricing ჩანაწერები, რომლებიც ეხება DB-ში არსებულ პროდუქტებს:
 * `Code`/SKU ან `Item` (Balance uid) ემთხვევა.
 */
export function itemPricingRowsForDbProducts(
  pricingRows: Record<string, unknown>[],
  dbProducts: { sku: string }[],
  balanceItemRows: Record<string, unknown>[]
): Record<string, unknown>[] {
  const skuSet = new Set(
    dbProducts.map((p) => p.sku?.trim()).filter((x): x is string => Boolean(x))
  );
  if (skuSet.size === 0) return [];

  const balanceUids = new Set<string>();
  for (const sku of skuSet) {
    const uid = balanceUidForSku(balanceItemRows, sku);
    if (uid) balanceUids.add(uid);
  }

  return pricingRows.filter((row) => {
    const code = rowStr(row, 'Code', 'code', 'SKU', 'sku', 'InternalArticle');
    const itemRef = rowStr(row, 'Item', 'item', 'uid', 'UID', 'NomenclatureRef', 'Ref');
    if (code && skuSet.has(code)) return true;
    if (itemRef && balanceUids.has(itemRef)) return true;
    return false;
  });
}
