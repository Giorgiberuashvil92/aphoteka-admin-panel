import {
  balanceGetJson,
  BALANCE_PUBLICATION_ID,
} from '@/lib/api/balanceClient';

const BALANCE_EXCHANGE_UID = 'b067980d-7eb5-11ec-80d2-000c29409daa';

export const BALANCE_PRICING_URL =
  process.env.BALANCE_PRICING_URL?.trim() ||
  `https://cloud.balance.ge/sm/a/Balance/${BALANCE_PUBLICATION_ID}/hs/Exchange/ItemPricing`;

function itemPricingUrl(extra?: Record<string, string>): string {
  const u = new URL(BALANCE_PRICING_URL);
  u.searchParams.set('uid', BALANCE_EXCHANGE_UID);
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (v) u.searchParams.set(k, v);
    }
  }
  return u.toString();
}

/** სრული ItemPricing სია (ან დამატებითი query პარამეტრებით) */
export async function fetchBalanceItemPricing(
  query?: Record<string, string>
): Promise<unknown> {
  return balanceGetJson(itemPricingUrl(query));
}

/** უკუთავსებობა ძველ სახელთან */
export async function fetchBalancePricing(): Promise<unknown> {
  return fetchBalanceItemPricing();
}
export { itemPricingRowsForDbProducts, rowsFromBalanceItemPricing, balanceUidForSku } from './balanceSku';
