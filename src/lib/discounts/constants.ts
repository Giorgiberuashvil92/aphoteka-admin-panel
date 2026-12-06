/** Balance ნაგულისხმევი ფასის ტიპი (საფასო / list price) */
export const DEFAULT_PRICE_TYPE_ID =
  '17de6652-1934-11f1-80c5-005056b1761c';

/** Currency GUID → ISO კოდი (Prices ფიდი ID-ს აბრუნებს) */
export const CURRENCY_ID_MAP: Record<string, string> = {
  '096787de-1934-11f1-80c5-005056b1761c': 'GEL',
};

export const ROOT_GROUP_UID = '00000000-0000-0000-0000-000000000000';

export const TBILISI_TZ = 'Asia/Tbilisi';

/**
 * გადაფარვის წესი: `best` = უდიდესი ფასდაკლება იგებს; `stack` = ერთმანეთზე.
 * ბიზნესი ჯერ არ გადაწყვეტილა — ნაგულისხმევი best.
 */
export type DiscountStackingMode = 'best' | 'stack';

export const DISCOUNT_STACKING: DiscountStackingMode =
  (process.env.DISCOUNT_STACKING as DiscountStackingMode | undefined) ===
  'stack'
    ? 'stack'
    : 'best';

/** Balance პასუხების კეში (მილიწამები) */
export const BALANCE_CACHE_TTL_MS = 5 * 60 * 1000;

/** კატეგორიის ხის მაქს. სიღრმე (loop guard) */
export const MAX_CATEGORY_WALK_DEPTH = 20;

export const GEORGIAN_WEEKDAY_TO_ISO: Record<string, number> = {
  ორშაბათი: 1,
  სამშაბათი: 2,
  ოთხშაბათი: 3,
  ხუთშაბათი: 4,
  პარასკევი: 5,
  შაბათი: 6,
  კვირა: 7,
};

export const DISCOUNT_TYPE_MAP: Record<
  string,
  'percent' | 'special_price' | 'points'
> = {
  პროცენტი: 'percent',
  'სპეციალური ფასი': 'special_price',
  'ქულების დარიცხვა': 'points',
};

export const DISCOUNT_CONDITION_MAP: Record<
  string,
  'none' | 'min_sale_amount'
> = {
  უპირობოდ: 'none',
  'გაყიდვის თანხაზე': 'min_sale_amount',
};
