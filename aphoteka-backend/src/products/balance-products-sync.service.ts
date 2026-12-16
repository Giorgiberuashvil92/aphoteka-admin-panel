import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, type ClientSession } from 'mongoose';
import { BalanceExchangeService } from '../balance/balance-exchange.service';
import {
  Category,
  CategoryDocument,
} from '../categories/schemas/category.schema';
import {
  aggregateExchangeStocksByItemUid,
  buildBalanceWarehouseNameByUuid,
  buildDiscountMapsFromBalanceApi,
  buildPriceByUuid,
  buildSkuToBalanceItemUid,
  buildTaxationByUuid,
  earliestExpiryIsoFromSeriesLines,
  formatSerialSummaryForBalanceSeries,
  getBalanceItems,
  getBalancePricesRows,
  getItemUuid,
  groupItemsSeriesByNomenclatureItemUid,
  isBalanceGroupRow,
  mapBalanceItemToProduct,
  mergeBalanceItemSeriesFromStocks,
  normalizeBalanceItemSeriesRows,
  stockLinesHaveSeriesUuid,
  type AggregatedBalanceStockForItem,
  type BalanceDiscountForItem,
  type BalanceItemSeriesLine,
  type BalanceSyncProductPatch,
} from '../balance/balance-sync.util';
import { Product, ProductDocument } from './schemas/product.schema';

const DISCOUNT_SYNC_FIELDS = [
  'balanceDiscountPercent',
  'balanceDiscountAmount',
  'balanceDiscountName',
  'balanceDiscountUid',
  'balanceDiscountRulePercent',
  'balanceDiscountRuleAmount',
  'balanceDiscountCondition',
  'balanceDiscountStartDate',
  'balanceDiscountEndDate',
  'balanceDiscountSchedule',
  'balanceDiscountComments',
  'balanceDiscountMinOrderAmount',
  'balanceLoyaltyCardType',
  'balancePointsAccrualMethod',
  'balancePointsValue',
] as const;

export type BalanceProductsSyncResult = {
  ok: boolean;
  created: number;
  updated: number;
  total: number;
  error?: string;
  errors?: string[];
  itemsSeriesBulkUsed?: boolean;
  itemsSeriesBulkLineCount?: number;
  categories?: {
    created: number;
    updated: number;
    total: number;
    errors?: string[];
  };
  skipped?: boolean;
  reason?: string;
};

const NULL_BALANCE_UID = '00000000-0000-0000-0000-000000000000';

/** Balance → MongoDB — იგივე ლოგიკა რაც admin `POST /api/balance/sync-stocks` */
@Injectable()
export class BalanceProductsSyncService {
  private readonly logger = new Logger(BalanceProductsSyncService.name);
  private syncInFlight = false;

  constructor(
    @InjectModel(Product.name)
    private productModel: Model<ProductDocument>,
    @InjectModel(Category.name)
    private categoryModel: Model<CategoryDocument>,
    private readonly balanceExchange: BalanceExchangeService,
    private readonly config: ConfigService,
  ) {}

  private balanceRowString(
    row: Record<string, unknown>,
    ...keys: string[]
  ): string {
    for (const key of keys) {
      const value = row[key];
      if (value !== null && value !== undefined && value !== '') {
        return String(value).trim();
      }
    }
    return '';
  }

  private balanceGroupParentUid(row: Record<string, unknown>): string {
    return this.balanceRowString(row, 'Group', 'group', 'GroupRef');
  }

  private balanceGroupName(row: Record<string, unknown>): string {
    return (
      this.balanceRowString(row, 'Name', 'FullName', 'Description') ||
      this.balanceRowString(row, 'Code', 'InternalArticle') ||
      getItemUuid(row) ||
      'Balance group'
    );
  }

  private balanceGroupDepth(
    row: Record<string, unknown>,
    groupByUid: Map<string, Record<string, unknown>>,
  ): number {
    let parentUid = this.balanceGroupParentUid(row);
    const seen = new Set<string>();
    let depth = 0;
    while (parentUid && parentUid !== NULL_BALANCE_UID) {
      const key = parentUid.toLowerCase();
      if (seen.has(key)) throw new Error('Balance group cycle');
      seen.add(key);
      const parent = groupByUid.get(key);
      if (!parent) throw new Error('Missing Balance parent');
      depth++;
      parentUid = this.balanceGroupParentUid(parent);
    }
    return depth;
  }

  private async syncBalanceCategories(
    items: Record<string, unknown>[],
    session: ClientSession,
  ) {
    const groups = items.filter(isBalanceGroupRow);
    if (groups.length === 0) return { created: 0, updated: 0, total: 0 };

    const groupByUid = new Map<string, Record<string, unknown>>();
    for (const row of groups) {
      const uid = getItemUuid(row);
      if (uid) groupByUid.set(uid.toLowerCase(), row);
    }

    if (groupByUid.size !== groups.length)
      throw new Error('Invalid or duplicate Balance group uid');
    for (const row of groups) this.balanceGroupDepth(row, groupByUid);
    const sortedGroups = [...groups].sort(
      (a, b) =>
        this.balanceGroupDepth(a, groupByUid) -
        this.balanceGroupDepth(b, groupByUid),
    );

    const existing = await this.categoryModel
      .find()
      .session(session)
      .lean()
      .exec();
    const byBalanceUid = new Map<string, any>();

    for (const category of existing as any[]) {
      if (category.balanceUid) {
        byBalanceUid.set(String(category.balanceUid).toLowerCase(), category);
      }
    }

    let created = 0;
    let updated = 0;
    for (const row of sortedGroups) {
      const balanceUid = getItemUuid(row);
      if (!balanceUid) continue;
      const parentBalanceUid = this.balanceGroupParentUid(row);
      const parentCategory =
        parentBalanceUid && parentBalanceUid !== NULL_BALANCE_UID
          ? byBalanceUid.get(parentBalanceUid.toLowerCase())
          : undefined;
      const parentId = parentCategory?._id ?? null;
      const name = this.balanceGroupName(row);
      const payload = {
        name,
        parentId,
        balanceUid,
        balanceParentUid:
          parentBalanceUid && parentBalanceUid !== NULL_BALANCE_UID
            ? parentBalanceUid
            : undefined,
        active: true,
        balanceRetired: false,
        sortOrder: Number(row.Code ?? row.SortOrder ?? 0) || 0,
      };
      const existingCategory = byBalanceUid.get(balanceUid.toLowerCase());

      if (existingCategory?._id) {
        const doc = await this.categoryModel
          .findByIdAndUpdate(
            existingCategory._id,
            payload.balanceParentUid
              ? payload
              : { $set: payload, $unset: { balanceParentUid: 1 } },
            { new: true, session },
          )
          .lean()
          .exec();
        if (doc) {
          byBalanceUid.set(balanceUid.toLowerCase(), doc);
        }
        updated++;
      } else {
        const [doc] = await this.categoryModel.create([payload], { session });
        const plain = doc.toObject();
        byBalanceUid.set(balanceUid.toLowerCase(), plain);
        created++;
      }
    }
    // CAT-13. Keep removed group records and rules available for inspection.
    await this.categoryModel.updateMany(
      {
        balanceUid: {
          $type: 'string',
          $nin: groups.map((row) => getItemUuid(row)),
        },
      },
      { $set: { balanceRetired: true } },
      { session },
    );

    return {
      created,
      updated,
      total: groups.length,
    };
  }

  isSyncEnabled(): boolean {
    const flag = this.config.get<string>('BALANCE_SYNC_ENABLED')?.trim();
    if (flag === '0' || flag?.toLowerCase() === 'false') return false;
    return true;
  }

  async syncFromBalance(): Promise<BalanceProductsSyncResult> {
    if (this.syncInFlight) {
      return {
        ok: true,
        created: 0,
        updated: 0,
        total: 0,
        skipped: true,
        reason: 'sync_already_in_progress',
      };
    }

    this.syncInFlight = true;
    const started = Date.now();

    try {
      const balanceData =
        await this.balanceExchange.fetchBalanceStocksForSync();
      if (balanceData == null) {
        return {
          ok: false,
          created: 0,
          updated: 0,
          total: 0,
          error: 'Balance Stocks/Items ვერ ჩაიტვირთა',
        };
      }

      const items = getBalanceItems(balanceData);
      const leafUuids = [
        ...new Set(
          items
            .filter((row) => !isBalanceGroupRow(row))
            .map((row) => getItemUuid(row))
            .filter((x): x is string => Boolean(x)),
        ),
      ];

      const perItemPrices = await Promise.allSettled(
        leafUuids.map((id) =>
          this.balanceExchange.fetchBalancePricesByUuidForSync(id),
        ),
      );
      let pricesRows = perItemPrices
        .filter(
          (r): r is PromiseFulfilledResult<unknown | null> =>
            r.status === 'fulfilled' && r.value != null,
        )
        .flatMap((r) => getBalancePricesRows(r.value));

      if (pricesRows.length === 0) {
        const pricesData =
          await this.balanceExchange.fetchBalancePricesForSync();
        if (pricesData != null) {
          pricesRows = getBalancePricesRows(pricesData);
        }
      }

      const priceByUuid = buildPriceByUuid(pricesRows);
      const taxationByUuid = buildTaxationByUuid(pricesRows);
      try {
        const itemPricingRaw =
          await this.balanceExchange.fetchBalanceItemPricingForSync();
        if (itemPricingRaw != null) {
          for (const [uid, tax] of buildTaxationByUuid(
            getBalanceItems(itemPricingRaw),
          )) {
            taxationByUuid.set(uid, tax);
          }
        }
      } catch {
        /* optional */
      }

      const leafItems = items.filter((row) => !isBalanceGroupRow(row));
      const products = leafItems.map((item, i) =>
        mapBalanceItemToProduct(item, i, items, priceByUuid, taxationByUuid),
      );
      const withSku = products.filter((p) => p.sku);

      let stockByItemUid = new Map<string, AggregatedBalanceStockForItem>();
      try {
        const whData =
          await this.balanceExchange.fetchBalanceWarehousesForSync();
        const whNames = whData
          ? buildBalanceWarehouseNameByUuid(whData)
          : new Map<string, string>();
        let exchangeRaw =
          await this.balanceExchange.fetchBalanceExchangeStocksForSync({
            docTemplate: true,
          });
        if (exchangeRaw == null) {
          exchangeRaw =
            await this.balanceExchange.fetchBalanceExchangeStocksForSync({
              total: false,
            });
        }
        if (exchangeRaw != null) {
          stockByItemUid = aggregateExchangeStocksByItemUid(
            getBalanceItems(exchangeRaw),
            whNames,
          );
        }
      } catch {
        /* optional */
      }

      const skuToBalanceItemUid = buildSkuToBalanceItemUid(leafItems);

      let discountsLoaded = false;
      let discountByItemUid = new Map<string, BalanceDiscountForItem>();
      let discountUnconditional: BalanceDiscountForItem | undefined;
      try {
        const discountsRaw =
          await this.balanceExchange.fetchBalanceDiscountsForSync();
        if (discountsRaw != null) {
          const maps = buildDiscountMapsFromBalanceApi(discountsRaw, items);
          discountsLoaded = true;
          discountByItemUid = maps.byItemUid;
          discountUnconditional = maps.unconditional;
        }
      } catch {
        /* optional */
      }

      const seriesByItemUid = new Map<string, BalanceItemSeriesLine[]>();
      const seriesFetchOk = new Set<string>();
      let bulkGrouped = new Map<string, BalanceItemSeriesLine[]>();
      try {
        const fullList =
          await this.balanceExchange.fetchBalanceItemsSeriesFullListForSync();
        if (fullList != null) {
          bulkGrouped = groupItemsSeriesByNomenclatureItemUid(fullList);
        }
      } catch {
        /* optional */
      }

      for (const uid of leafUuids) {
        const fromBulk = bulkGrouped.get(uid.trim().toLowerCase());
        if (fromBulk?.length) {
          seriesByItemUid.set(uid, fromBulk);
          seriesFetchOk.add(uid);
        }
      }

      const missingSeriesUids = leafUuids.filter(
        (uid) => !seriesFetchOk.has(uid),
      );
      if (missingSeriesUids.length > 0) {
        const seriesSettled = await Promise.allSettled(
          missingSeriesUids.map((uid) =>
            this.balanceExchange.fetchBalanceItemsSeriesForItemForSync(uid),
          ),
        );
        missingSeriesUids.forEach((uid, i) => {
          const r = seriesSettled[i];
          if (r.status === 'fulfilled' && r.value != null) {
            seriesFetchOk.add(uid);
            seriesByItemUid.set(uid, normalizeBalanceItemSeriesRows(r.value));
          }
        });
      }

      // SY-10/11. Finish HTTP reads before beginning the database transaction.
      if (!withSku.length || !items.some(isBalanceGroupRow))
        throw new Error('Incomplete Balance catalogue');
      if (
        leafItems.some(
          (item) => !String(item.Code ?? item.code ?? '').trim(),
        ) ||
        new Set(withSku.map((p) => p.sku)).size !== withSku.length
      )
        throw new Error('Missing or duplicate Balance Code');
      const writes = withSku.map((product) => {
        const sku = String(product.sku).trim();
        const itemUid = skuToBalanceItemUid.get(sku) ?? '';
        const agg = itemUid ? stockByItemUid.get(itemUid) : undefined;
        const stockLines = agg?.lines ?? [];
        const apiSeries =
          itemUid && seriesFetchOk.has(itemUid)
            ? (seriesByItemUid.get(itemUid) ?? [])
            : [];
        const shouldPatchSeries =
          Boolean(itemUid) &&
          (seriesFetchOk.has(itemUid) || stockLinesHaveSeriesUuid(stockLines));
        const mergedSeries = shouldPatchSeries
          ? mergeBalanceItemSeriesFromStocks(apiSeries, stockLines)
          : undefined;
        const disc =
          (itemUid
            ? discountByItemUid.get(itemUid.trim().toLowerCase())
            : undefined) ?? discountUnconditional;

        const payload = this.buildPayload(
          product,
          itemUid,
          disc,
          mergedSeries,
          agg,
        );

        const unset: Record<string, 1> = {};
        for (const field of [
          ...(discountsLoaded ? DISCOUNT_SYNC_FIELDS : []),
          'balanceRx',
          'packageWeightKg',
          'balanceCategoryUid',
          'productNameBrand',
          'countryOfOrigin',
          'strength',
          'dosageForm',
        ]) {
          if (payload[field] === undefined) unset[field] = 1;
        }
        if (payload.balanceDiscountPercent !== undefined) {
          unset.balanceDiscountAmount = 1;
        }
        if (payload.balanceDiscountAmount !== undefined) {
          unset.balanceDiscountPercent = 1;
        }
        const set = Object.fromEntries(
          Object.entries(payload).filter(
            ([k, v]) =>
              v !== undefined && !(k in unset) && k !== 'filterValues',
          ),
        );
        return {
          updateOne: {
            filter: { sku },
            update: { $set: set, $unset: unset },
            upsert: true,
          },
        };
      });
      const { categoriesSync, created, updated } =
        await this.productModel.db.transaction(async (session) => {
          const categoriesSync = await this.syncBalanceCategories(
            items,
            session,
          );
          const outcome = await this.productModel.bulkWrite(writes, {
            session,
            ordered: true,
          });
          return {
            categoriesSync,
            created: outcome.upsertedCount,
            updated: outcome.matchedCount,
          };
        });

      let itemsSeriesBulkLineCount = 0;
      for (const lines of bulkGrouped.values()) {
        itemsSeriesBulkLineCount += lines.length;
      }

      this.logger.log(
        `[sync] ${Date.now() - started}ms — created=${created} updated=${updated} total=${withSku.length}`,
      );

      return {
        ok: true,
        created,
        updated,
        total: withSku.length,
        categories: categoriesSync,

        itemsSeriesBulkUsed: bulkGrouped.size > 0,
        itemsSeriesBulkLineCount:
          bulkGrouped.size > 0 ? itemsSeriesBulkLineCount : undefined,
      };
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      this.logger.error(`[sync] ${message}`);
      return {
        ok: false,
        created: 0,
        updated: 0,
        total: 0,
        error: message,
      };
    } finally {
      this.syncInFlight = false;
    }
  }

  private buildPayload(
    product: BalanceSyncProductPatch,
    itemUid: string,
    disc: BalanceDiscountForItem | undefined,
    mergedSeries: BalanceItemSeriesLine[] | undefined,
    agg: AggregatedBalanceStockForItem | undefined,
  ): BalanceSyncProductPatch {
    return {
      ...product,
      ...(itemUid ? { balanceNomenclatureItemUid: itemUid } : {}),
      ...(disc
        ? {
            ...(disc.balanceDiscountPercent != null
              ? {
                  balanceDiscountPercent: disc.balanceDiscountPercent,
                  balanceDiscountAmount: undefined,
                }
              : {}),
            ...(disc.balanceDiscountAmount != null
              ? {
                  balanceDiscountAmount: disc.balanceDiscountAmount,
                  balanceDiscountPercent: undefined,
                }
              : {}),
            ...(disc.balanceDiscountName
              ? { balanceDiscountName: disc.balanceDiscountName }
              : {}),
            ...(disc.balanceDiscountUid
              ? { balanceDiscountUid: disc.balanceDiscountUid }
              : {}),
            ...(disc.balanceDiscountRulePercent != null
              ? { balanceDiscountRulePercent: disc.balanceDiscountRulePercent }
              : {}),
            ...(disc.balanceDiscountRuleAmount != null
              ? { balanceDiscountRuleAmount: disc.balanceDiscountRuleAmount }
              : {}),
            ...(disc.balanceDiscountCondition
              ? { balanceDiscountCondition: disc.balanceDiscountCondition }
              : {}),
            ...(disc.balanceDiscountStartDate
              ? { balanceDiscountStartDate: disc.balanceDiscountStartDate }
              : {}),
            ...(disc.balanceDiscountEndDate
              ? { balanceDiscountEndDate: disc.balanceDiscountEndDate }
              : {}),
            ...(disc.balanceDiscountSchedule
              ? { balanceDiscountSchedule: disc.balanceDiscountSchedule }
              : {}),
            ...(disc.balanceDiscountComments
              ? { balanceDiscountComments: disc.balanceDiscountComments }
              : {}),
            ...(disc.balanceDiscountMinOrderAmount != null
              ? {
                  balanceDiscountMinOrderAmount:
                    disc.balanceDiscountMinOrderAmount,
                }
              : {}),
            ...(disc.balanceLoyaltyCardType
              ? { balanceLoyaltyCardType: disc.balanceLoyaltyCardType }
              : {}),
            ...(disc.balancePointsAccrualMethod
              ? { balancePointsAccrualMethod: disc.balancePointsAccrualMethod }
              : {}),
            ...(disc.balancePointsValue != null
              ? { balancePointsValue: disc.balancePointsValue }
              : {}),
          }
        : {}),
      ...(mergedSeries !== undefined
        ? {
            balanceItemSeries: mergedSeries,
            serialNumber:
              mergedSeries.length > 0
                ? (formatSerialSummaryForBalanceSeries(mergedSeries) ??
                  product.serialNumber)
                : product.serialNumber,
            expiryDate:
              mergedSeries.length > 0
                ? (earliestExpiryIsoFromSeriesLines(mergedSeries) ??
                  product.expiryDate)
                : product.expiryDate,
          }
        : {}),
      ...(agg
        ? {
            quantity: agg.totalQuantity,
            reservedQuantity: agg.totalReserve,
            balanceStockBreakdown: agg.lines,
            totalPrice:
              product.price != null
                ? Number(product.price) * agg.totalQuantity
                : product.totalPrice,
          }
        : {}),
    };
  }
}
