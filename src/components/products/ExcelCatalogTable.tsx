"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {api} from "@/lib/api/client";
import {Enrichment,endpoint,status,statuses,type Management} from "./HybridFilters";
import PageBreadCrumb from "@/components/common/PageBreadCrumb";
import { SalesDiscountModal } from "./SalesDiscountModal";
import { PharmacistCatalogEditModal } from "./PharmacistCatalogEditModal";
import { productsApi } from "@/lib/api/products";
import { filterFieldsApi, type FilterField } from "@/lib/api/filter-fields";
import { loadBalanceCatalog, type CatalogProduct } from "@/lib/api/catalogBalance";
import type { Product } from "@/types";

type CatalogMode = "common" | "pharmacist-source" | "pharmacist-stock" | "accountant" | "discounts";

type Cell = string | number | boolean | Date | null | undefined;


// Column labels that differ from the Balance Exchange/Items field names.
const BALANCE_COLUMN_FIELDS: Record<string, string[]> = {
  "Qty on Hand": ["Quantity"],
  "Stock value (gel)": ["TotalPrice"],
  "საქონლის ფასი": ["TotalPrice"],
  "Package Weight  kg.": ["Weight"],
  "Cost (GEL)": ["UnitCost", "Cost"],
  "ერთეულის ფასი": ["Price", "UnitPrice"],
  "გასაყიდი ფასი": ["Price", "UnitPrice"],
  "Discount Price (GEL)": ["DiscountPrice"],
  "Reorder Level": ["ReorderLevel"],
  "VAT Rate": ["VATRate", "Taxation"],
  "Commission %": ["CommissionPercent"],
  "Active Ingredient": ["ActiveIngredients", "GenericName"],
  "Dosage Form": ["DosageForm"],
  "Rx Required": ["PrescriptionRequired"],
  "Manufacturer Brand": ["Brand", "ProductNameBrand"],
  "Manufacturer country": ["CountryOfOrigin"],
  "Product Description PDF": ["ProductDescriptionPDF"],
  "On Sale": ["OnSale"],
  "Discount Name": ["DiscountName"],
  "მყიდველი": ["Buyer"],
};

const MONEY_COLUMNS = new Set([
  "საქონლის ფასი", "Stock value (gel)", "Cost (GEL)", "ერთეულის ფასი",
  "გასაყიდი ფასი", "Discount Price (GEL)",
]);

function withBalanceValues(product: CatalogProduct, row: Record<string, Cell>): Record<string, Cell> {
  const item = product.balanceCatalogItem;
  if (!item) return row;
  for (const column of Object.keys(row)) {
    const keys = [column, ...(BALANCE_COLUMN_FIELDS[column] ?? [])];
    const value = keys.map((key) => item[key]).find((value) =>
      value !== undefined && value !== null && value !== "" &&
      ["string", "number", "boolean"].includes(typeof value)
    );
    if (value === undefined) continue;
    row[column] = MONEY_COLUMNS.has(column) ? money(value as Cell)
      : ["StartDate", "EndDate"].includes(column) ? date(value as Cell)
        : text(value as Cell);
  }
  return row;
}

function recordValue(product: Product, ...keys: string[]): Cell {
  const row = product as Product & Record<string, unknown>;
  for (const key of keys) {
    const direct = row[key];
    if (direct !== undefined && direct !== null && direct !== "") return direct as Cell;
    const filter = product.filterValues?.[key];
    if (filter !== undefined && filter !== null && filter !== "") {
      return Array.isArray(filter) ? filter.join(", ") : filter;
    }
  }
  return undefined;
}

function text(value: Cell): string {
  if (value === undefined || value === null || value === "") return "—";
  if (typeof value === "boolean") return value ? "Y" : "N";
  return String(value);
}

function money(value: Cell): string {
  if (value === undefined || value === null || value === "") return "—";
  const n = Number(value);
  return Number.isFinite(n) ? `₾${n.toFixed(2)}` : text(value);
}

function date(value: Cell): string {
  if (!value) return "—";
  const raw = String(value);
  const georgianDate = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(raw);
  const parsed = new Date(georgianDate ? `${georgianDate[3]}-${georgianDate[2]}-${georgianDate[1]}` : raw);
  return Number.isNaN(parsed.getTime()) ? text(value) : parsed.toLocaleDateString("ka-GE");
}

function productName(product: Product): string {
  return text(product.productNameBrand || product.name);
}

function productInternalArticle(product: Product): string {
  return text((product as Product & { InternalArticle?: Cell }).InternalArticle);
}

function category(product: Product): string {
  return text([product.mainCategory, product.subcategory].filter(Boolean).join(" / "));
}

const PHARMACIST_COLUMNS = [
  "InternalArticle", "Barcode", "Name", "Unit", "FullName", "Group",
  "ItemsSeriesNumber", "ItemsSeriesValidUntil",
  "Active Ingredient", "Dosage Form", "Strength", "Rx Required", "Manufacturer Brand",
  "Manufacturer country", "Product Description PDF", "Filters",
] as const;

const ACCOUNTANT_COLUMNS = [
  "InternalArticle", "Barcode", "Name", "Unit", "InventoriesAccount", "ExpensesAccount",
  "RevenuesAccount", "CostsAccount", "VATPayableAccount", "ProductionAccount",
  "Cost (GEL)", "გასაყიდი ფასი", "Discount Price (GEL)", "On Sale",
  "VAT Rate", "Commission %",
] as const;

const COMMON_COLUMNS = [
  "InternalArticle", "Barcode", "Name", "Unit", "FullName", "Group", "ItemsSeriesNumber", "ItemsSeriesValidUntil",
  "Active Ingredient", "Dosage Form", "Strength", "Rx Required", "Brand", "Manufacturer", "Product Description PDF",
  "Quantity", "საქონლის ფასი", "Reorder Level", "Warehouse", "Availability", "Weight",
  "InventoriesAccount", "ExpensesAccount", "RevenuesAccount", "CostsAccount", "VATPayableAccount", "ProductionAccount",
  "Cost (GEL)", "ერთეულის ფასი", "Discount Price (GEL)", "On Sale", "VAT Rate", "Commission %", "Discount Name",
  "IsActive", "StartDate", "EndDate", "DiscountType", "Percentage", "DiscountCondition", "Amount", "Currency", "Items",
  "Schedule", "Comments", "SpecialPrice", "LoyaltyCardType", "PointsAccrualMethod", "PointsValue", "RoundUp", "Rating", "მყიდველი",
] as const;

const PHARMACIST_STOCK_COLUMNS = [
  "InternalArticle", "Barcode", "Name", "Unit", "Qty on Hand", "Stock value (gel)", "Reorder Level", "Warehouse",
  "Availability", "Package Weight  kg.", "Rating",
] as const;

const DISCOUNT_COLUMNS = [
  "InternalArticle", "Barcode", "Name", "Retail Price (GEL)", "ონლაინ ფასდაკლება (%)", "Unit", "Discount Name", "IsActive", "StartDate", "EndDate", "DiscountType",
  "Percentage", "DiscountCondition", "Amount", "Currency", "Items", "Schedule", "Comments", "SpecialPrice",
  "LoyaltyCardType", "PointsAccrualMethod", "PointsValue", "RoundUp", "Rating",
] as const;

function genericRow(product: Product): Record<string, Cell> {
  const row = product as Product & Record<string, unknown>;
  const qty = recordValue(product, "quantity", "qtyOnHand", "Qty on Hand");
  const price = Number(product.price);
  const discountPercent = Number(recordValue(product, "balanceDiscountPercent", "percentage"));
  const discountAmount = Number(recordValue(product, "balanceDiscountAmount", "amount"));
  const discountPrice = Number.isFinite(price)
    ? Number.isFinite(discountPercent) ? Math.max(0, price * (1 - discountPercent / 100))
      : Number.isFinite(discountAmount) ? Math.max(0, price - discountAmount) : undefined
    : undefined;
  return {
    InternalArticle: productInternalArticle(product),
    Barcode: text(product.barcode), Name: text(product.name), Unit: text(product.unitOfMeasure),
    "FullName": productName(product), Group: category(product), ItemsSeriesNumber: text(product.balanceItemSeries?.[0]?.seriesNumber || product.serialNumber),
    ItemsSeriesValidUntil: date(product.balanceItemSeries?.[0]?.expiryDate || product.expiryDate),
    "Active Ingredient": text(product.activeIngredients || product.genericName),
    "Dosage Form": text(product.dosageForm), Strength: text(product.strength), "Rx Required": text(product.prescriptionRequired),
    Brand: text(product.productNameBrand), Manufacturer: text(product.manufacturer),
    "Product Description PDF": text(recordValue(product, "productDescriptionPdf", "descriptionPdf")),
    Quantity: text(qty), "Qty on Hand": text(qty),
    "საქონლის ფასი": money(product.totalPrice), "Stock value (gel)": money(product.totalPrice),
    "Reorder Level": text(product.reorderLevel),
    Warehouse: text(recordValue(product, "warehouse", "warehouseName")), Availability: text(recordValue(product, "availability")),
    Weight: text(recordValue(product, "packageWeight", "weight")),
    "Package Weight  kg.": text(recordValue(product, "packageWeight", "weight")),
    InventoriesAccount: text(product.balanceInventoriesAccount), ExpensesAccount: text(product.balanceExpensesAccount),
    RevenuesAccount: text(product.balanceRevenuesAccount), CostsAccount: text(row.balanceCostsAccount as Cell),
    VATPayableAccount: text(product.balanceVatPayableAccount), ProductionAccount: text(row.balanceProductionAccount as Cell),
    "Cost (GEL)": money(recordValue(product, "cost", "costPrice")),
    "ერთეულის ფასი": money(product.price), "Retail Price (GEL)": money(product.price),
    "Discount Price (GEL)": money(discountPrice), "On Sale": text(recordValue(product, "onSale", "isOnSale")),
    "VAT Rate": text(recordValue(product, "vatRate", "taxation")), "Commission %": text(recordValue(product, "commissionPercent", "commission")),
    "Discount Name": text(product.balanceDiscountName), IsActive: text(recordValue(product, "isActive") ?? product.active),
    StartDate: date(product.balanceDiscountStartDate), EndDate: date(product.balanceDiscountEndDate),
    DiscountType: text(recordValue(product, "discountType")), Percentage: text(product.balanceDiscountPercent),
    DiscountCondition: text(product.balanceDiscountCondition), Amount: text(product.balanceDiscountAmount),
    Currency: text(recordValue(product, "currency")), Items: text(recordValue(product, "items")),
    Schedule: text(product.balanceDiscountSchedule), Comments: text(product.balanceDiscountComments),
    SpecialPrice: text(recordValue(product, "specialPrice")), LoyaltyCardType: text(product.balanceLoyaltyCardType),
    PointsAccrualMethod: text(product.balancePointsAccrualMethod), PointsValue: text(product.balancePointsValue),
    RoundUp: text(recordValue(product, "roundUp")), Rating: text(recordValue(product, "rating")),
    "მყიდველი": text(product.buyer),
  };
}

function pharmacistRow(product: Product): Record<string, Cell> {
  const series = product.balanceItemSeries?.[0];
  return {
    InternalArticle: productInternalArticle(product),
    Barcode: text(product.barcode),
    Name: text(product.name),
    Unit: text(product.unitOfMeasure),
    FullName: productName(product),
    Group: category(product),
    ItemsSeriesNumber: text(series?.seriesNumber || product.serialNumber),
    ItemsSeriesValidUntil: date(series?.expiryDate || product.expiryDate),
    "Active Ingredient": text(product.activeIngredients || product.genericName),
    "Dosage Form": text(product.dosageForm),
    Strength: text(product.strength),
    "Rx Required": text(product.prescriptionRequired),
    "Manufacturer Brand": text(product.productNameBrand || product.manufacturer),
    "Manufacturer country": text(product.countryOfOrigin),
    "Product Description PDF": text(recordValue(product, "productDescriptionPdf", "descriptionPdf")),
    Filters: text(recordValue(product, "filters", "filter")),
  };
}

function accountantRow(product: Product): Record<string, Cell> {
  const row = product as Product & Record<string, unknown>;
  const discountPercent = Number(recordValue(product, "balanceDiscountPercent", "percentage"));
  const discountAmount = Number(recordValue(product, "balanceDiscountAmount", "amount"));
  const price = Number(product.price);
  const discountPrice = Number.isFinite(price)
    ? Number.isFinite(discountPercent)
      ? Math.max(0, price * (1 - discountPercent / 100))
      : Number.isFinite(discountAmount)
        ? Math.max(0, price - discountAmount)
        : undefined
    : undefined;
  return {
    InternalArticle: productInternalArticle(product),
    Barcode: text(product.barcode),
    Name: text(product.name),
    Unit: text(product.unitOfMeasure),
    InventoriesAccount: text(product.balanceInventoriesAccount),
    ExpensesAccount: text(product.balanceExpensesAccount),
    RevenuesAccount: text(product.balanceRevenuesAccount),
    CostsAccount: text(row.balanceCostsAccount as Cell),
    VATPayableAccount: text(row.balanceVatPayableAccount),
    ProductionAccount: text(row.balanceProductionAccount as Cell),
    "Cost (GEL)": money(recordValue(product, "cost", "costPrice")),
    "გასაყიდი ფასი": money(product.price),
    "Discount Price (GEL)": money(discountPrice),
    "On Sale": text(recordValue(product, "onSale", "isOnSale")),
    "VAT Rate": text(recordValue(product, "vatRate", "taxation")),
    "Commission %": text(recordValue(product, "commissionPercent", "commission")),
  };
}

function salesProductId(product?: CatalogProduct): string | undefined {
  const id = product?.id || (product as (CatalogProduct & { _id?: string }) | undefined)?._id;
  return id && /^[a-f0-9]{24}$/i.test(id) ? id : undefined;
}

export default function ExcelCatalogTable({ mode, title }: { mode: CatalogMode; title: string }) {
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<CatalogProduct | null>(null);
  const [filterFields, setFilterFields] = useState<FilterField[]>([]);
  const [filterError, setFilterError] = useState<string | null>(null);
  const hybrid=mode==="pharmacist-source"||mode==="common";
  const [management,configure]=useState<Management>();
  const [progress,filterBy]=useState("");
  const info=useMemo(()=>new Map(management?.products.map(p=>[p.sku,p])),[management]);
  const selected=editing&&info.get(editing.sku);
  const salesMode = mode === "discounts";
  const [salesNotice, setSalesNotice] = useState("");
  const canEdit = salesMode || mode === "common" || mode === "pharmacist-source" || mode === "pharmacist-stock";

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setWarning(null);
    try {
      const [response,config] = await Promise.all([

        productsApi.getAll({ limit: 10000 }),
        hybrid?api.get<Management>(endpoint+"/management/config"):undefined,
        filterFieldsApi.getActive().then((fields) => {
          setFilterFields(fields.filter((field) => field.isActive).sort((a, b) => a.sortOrder - b.sortOrder));
          setFilterError(null);
        }).catch(() => {
          setFilterFields([]);
          setFilterError("ფილტრების ჩატვირთვა ვერ მოხერხდა. სცადეთ გვერდის განახლება.");
        }),
      ]);
      configure(config);
      const result = await loadBalanceCatalog(Array.isArray(response.data) ? response.data : []);
      setProducts(result.products);
      setWarning(result.warnings.length ? `ბალანსის წყაროები ვერ ჩაიტვირთა: ${result.warnings.join(", ")}` : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "კატალოგის ჩატვირთვა ვერ მოხერხდა");
    } finally {
      setLoading(false);
    }
  }, [hybrid]);

  useEffect(() => { void load(); }, [load]);

  const productsByUid = useMemo(() => new Map(products.map((product) => [
    product.balanceNomenclatureItemUid, product,
  ])), [products]);

  const baseColumns = mode === "common" ? COMMON_COLUMNS : mode === "pharmacist-source" ? PHARMACIST_COLUMNS : mode === "pharmacist-stock" ? PHARMACIST_STOCK_COLUMNS : mode === "discounts" ? DISCOUNT_COLUMNS : ACCOUNTANT_COLUMNS;
  const columns=useMemo(()=>hybrid?[...baseColumns,"მდგომარეობა","სავალდებულო","შესავსები","Balance","კონფლიქტი","დამატებითი"]:baseColumns,[baseColumns,hybrid]);
  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products
      .filter(p=>!progress||status(info.get(p.sku))===progress)
      .flatMap((product) => mode === "discounts" && product.balanceDiscountRows?.length
        ? product.balanceDiscountRows.map((rule) => ({ ...product, balanceCatalogItem: { ...product.balanceCatalogItem, ...rule } }))
        : [product])
      .map((product): Record<string, Cell> => {
        const row = mode === "common" || mode === "pharmacist-stock" || mode === "discounts" ? genericRow(product) : mode === "pharmacist-source" ? pharmacistRow(product) : accountantRow(product);
        if (mode === "discounts") {
          row["ონლაინ ფასდაკლება (%)"] = salesProductId(product) ? product.salesDiscountPercent ?? 0 : undefined;
        }
        if (mode === "pharmacist-source") row.Filters = filterFields.flatMap((field) => {
          const value = product.filterValues?.[field.key];
          if (value === undefined || value === "" || (Array.isArray(value) && !value.length)) return [];
          return [`${field.label}: ${Array.isArray(value) ? value.join(", ") : typeof value === "boolean" ? value ? "კი" : "არა" : value}`];
        }).join("; ") || "—";
        const p=info.get(product.sku);
        if(hybrid){
          row["მდგომარეობა"]=status(p);
          if(p){
            row["სავალდებულო"]=p.required?p.completed+"/"+p.required:"—";
            row["შესავსები"]=p.missing.join(", ");
            row["Balance"]=Object.values(p.derived).filter(v=>v!=null&&(!Array.isArray(v)||v.length)).length+"/"+management?.fields.filter(f=>f.automatic).length;
            row["კონფლიქტი"]=p.conflicts.join(", ");
            row["დამატებითი"]=p.applicable.map(k=>k+": "+(p.values[k]??"—")).join("; ");
          }
        }
        return { ...withBalanceValues(product, row), __productUid: product.balanceNomenclatureItemUid };
      })
      .filter((row) => !query || columns.some((column) => text(row[column]).toLowerCase().includes(query)));
  }, [columns, mode, products, search, filterFields,info,management,progress,hybrid]);

  const editingSalesId = salesMode ? salesProductId(editing ?? undefined) : undefined;

  return (
    <div className="space-y-6">
      {editing && editingSalesId && <SalesDiscountModal
        product={editing}
        productId={editingSalesId}
        onClose={() => setEditing(null)}
        onSaved={(percent) => {
          setProducts((current) => current.map((product) =>
            salesProductId(product) === editingSalesId ? { ...product, salesDiscountPercent: percent } : product,
          ));
          setEditing(null);
          setSalesNotice(`${editing.name} · ფასდაკლება შენახულია (${percent}%)`);
        }}
      />}
      {editing&&hybrid&&selected&&management&&<Enrichment p={selected} config={management} name={editing.name} close={()=>setEditing(null)} saved={()=>{setEditing(null);void load()}}/>}
      {editing && !hybrid && !salesMode && <PharmacistCatalogEditModal product={editing} columns={columns} filterFields={filterFields} filterError={filterError} displayValues={withBalanceValues(editing, genericRow(editing))} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
      <PageBreadCrumb pageTitle={title} />
      <div className="flex flex-col gap-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold text-gray-900 dark:text-white">{title}</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{salesMode ? "ონლაინ ფასდაკლებების მართვა" : "Excel-ის შესაბამისი ველები"} · {rows.length} ჩანაწერი</p>
        </div>
        <div className="flex gap-2">
          {hybrid&&<select className="rounded-lg border p-2 dark:bg-gray-900" value={progress} onChange={e=>filterBy(e.target.value)}>{statuses.map((x,i)=><option key={x} value={i?x:""}>{x}</option>)}</select>}
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ძიება..." className="w-56 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900 dark:text-white" />
          <button type="button" onClick={() => void load()} className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600">განახლება</button>
        </div>
      </div>
      {salesMode && <p className="text-sm text-gray-600 dark:text-gray-300">
        ონლაინ ფასდაკლება და Balance-ის წესები ერთად განსაზღვრავს შეკვეთის საბოლოო ფასს. რედაქტირება ხელმისაწვდომია ონლაინ კატალოგში დაკავშირებულ პროდუქტებზე.
      </p>}
      {salesNotice && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800 dark:bg-green-950 dark:text-green-200">{salesNotice}</p>}
      {warning ? <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">{warning}</div> : null}
      {error ? <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div> : null}
      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-gray-50 dark:bg-gray-900"><tr>{columns.map((column) => <th key={column} className="whitespace-nowrap px-3 py-3 text-xs font-medium text-gray-600 dark:text-gray-300">{column}</th>)}{canEdit && <th className={salesMode ? "sticky right-0 bg-gray-50 px-3 py-3 text-xs font-medium dark:bg-gray-900" : "px-3 py-3 text-xs font-medium"}>მოქმედება</th>}</tr></thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {loading ? <tr><td colSpan={columns.length + (canEdit ? 1 : 0)} className="px-6 py-8 text-center text-sm text-gray-500">იტვირთება...</td></tr> : rows.length === 0 ? <tr><td colSpan={columns.length + (canEdit ? 1 : 0)} className="px-6 py-8 text-center text-sm text-gray-500">ჩანაწერები არ მოიძებნა</td></tr> : rows.map((row, index) => {
                const product = salesMode
                  ? typeof row.__productUid === "string" ? productsByUid.get(row.__productUid) : undefined
                  : canEdit ? products.find((item) => item.balanceNomenclatureItemUid === row.__productUid) : undefined;
                const editable = !!product && (!hybrid||info.has(product.sku)) && (!salesMode || !!salesProductId(product));
                return <tr key={`${text(row.InternalArticle)}-${index}`} className="hover:bg-gray-50 dark:hover:bg-gray-700">{columns.map((column) => <td key={column} className="max-w-[220px] truncate px-3 py-3 text-gray-700 dark:text-gray-300" title={text(row[column])}>{text(row[column])}</td>)}{canEdit && <td className={salesMode ? "sticky right-0 bg-white px-3 py-3 dark:bg-gray-800" : "px-3 py-3"}>
                  {editable ? <button type="button" className="whitespace-nowrap rounded-lg border border-brand-500 px-3 py-2 text-brand-500" onClick={() => {
                    setSalesNotice("");
                    setEditing(product);
                  }}>{salesMode ? "ფასდაკლების შეცვლა" : "რედაქტირება"}</button> : "—"}
                </td>}</tr>;
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
