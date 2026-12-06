export type DiscountType = 'percent' | 'special_price' | 'points';
export type DiscountConditionKind = 'none' | 'min_sale_amount';

export type RuleStatus =
  | 'live'
  | 'scheduled'
  | 'expired'
  | 'off_schedule'
  | 'disabled'
  | 'invalid'
  | 'buyer_not_found';

export type DataCheckLevel = 'error' | 'notice';

export type BuyerMatchStatus =
  | 'everyone'
  | 'matched'
  | 'not_found'
  | 'invalid'
  | 'loyalty';

export interface NormalizedScheduleRow {
  isChosen: boolean;
  weekDay: number | null;
  weekDayRaw: string;
  startPeriod: string | null;
  endPeriod: string | null;
  invalid?: boolean;
}

export interface NormalizedRuleItem {
  itemUid: string;
}

export interface NormalizedRule {
  code: string;
  name: string;
  isActive: boolean;
  startDate: string | null;
  endDate: string | null;
  type: DiscountType | null;
  typeRaw: string;
  percentage: number | null;
  pointsValue: number | null;
  amount: number | null;
  currency: string | null;
  condition: DiscountConditionKind | null;
  conditionRaw: string;
  specialPrice: string | null;
  loyaltyCardType: string | null;
  pointsAccrualMethod: string | null;
  roundUp: boolean | null;
  commentsRaw: string;
  buyerPersonalId: string | null;
  buyerParse: 'empty' | 'personal_id' | 'invalid';
  items: NormalizedRuleItem[];
  schedule: NormalizedScheduleRow[];
  /** უცნობი ველები / parse შეცდომები — Data checks-ში */
  invalidReasons: string[];
}

export interface NormalizedItem {
  uid: string;
  name: string;
  group: string;
  isGroup: boolean;
  isDeleted: boolean;
}

export interface NormalizedPrice {
  priceType: string;
  itemUid: string;
  currencyId: string;
  currencyCode: string | null;
  price: number;
}

export interface CustomerRef {
  customerId: string;
  name: string;
  personalId: string;
  hasLoyaltyCard?: boolean;
}

export interface RuleCategoryHit {
  id: string;
  name: string;
  products: number;
}

export interface MonitorBuyerInfo {
  status: BuyerMatchStatus;
  idLast4: string | null;
  customerId: string | null;
  name: string | null;
}

export interface MonitorRule {
  code: string;
  name: string;
  type: DiscountType | null;
  value: number | null;
  condition: {
    kind: DiscountConditionKind;
    amount?: number;
    currency?: string;
  };
  startDate: string | null;
  endDate: string | null;
  status: RuleStatus;
  balanceIsActive: boolean;
  schedule: Array<{
    weekDay: number | null;
    weekDayRaw: string;
    startPeriod: string | null;
    endPeriod: string | null;
    isChosen: boolean;
  }>;
  categories: RuleCategoryHit[];
  productCount: number;
  productUids: string[];
  buyer: MonitorBuyerInfo;
  warnings: string[];
  specialPriceTypeId: string | null;
}

export interface AppliedRuleExplain {
  code: string;
  kind: DiscountType;
  detail: string;
}

export interface MonitorProduct {
  uid: string;
  name: string;
  category: string;
  basePrice: number;
  rules: string[];
  everyonePrice: number;
  everyoneExplain: string;
  restrictedPrice: number | null;
  restrictedExplain: string | null;
  appliedEveryone: AppliedRuleExplain[];
  appliedRestricted: AppliedRuleExplain[];
}

export interface DataCheck {
  level: DataCheckLevel;
  code: string;
  message: string;
  rules?: string[];
}

export interface DiscountMonitorSummary {
  rules: number;
  live: number;
  expiredButActive: number;
  products: number;
  covered: number;
  overlapping: number;
  percentRules: number;
  specialPriceRules: number;
  loyaltyRules: number;
  oneRule: number;
  noRule: number;
  campaignDiscountValue: number;
  campaignListTotal: number;
}

export interface DiscountMonitorResponse {
  generatedAt: string;
  balanceSyncedAt: string;
  at: string;
  summary: DiscountMonitorSummary;
  rules: MonitorRule[];
  products: MonitorProduct[];
  dataChecks: DataCheck[];
}

export interface PriceResult {
  basePrice: number;
  finalPrice: number;
  pointsEarned: number;
  applied: AppliedRuleExplain[];
  explain: string;
}
