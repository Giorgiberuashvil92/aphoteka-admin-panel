"use client";

import { useState } from "react";
import ExcelCatalogTable from "@/components/products/ExcelCatalogTable";
import GroupedSalesCatalog from "@/components/products/GroupedSalesCatalog";

export default function ExcelDiscountsCatalogPage() {
  const [editingOnlineDiscounts, setEditingOnlineDiscounts] = useState(false);

  return (
    <div className="space-y-5">
      <div role="group" aria-label="გაყიდვების მართვის ხედები" className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={!editingOnlineDiscounts} onClick={() => setEditingOnlineDiscounts(false)}
          className="rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-800 aria-pressed:bg-brand-600 aria-pressed:text-white dark:border-gray-700 dark:text-white">
          დაჯგუფებული ფასდაკლებები
        </button>
        <button type="button" aria-pressed={editingOnlineDiscounts} onClick={() => setEditingOnlineDiscounts(true)}
          className="rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-800 aria-pressed:bg-brand-600 aria-pressed:text-white dark:border-gray-700 dark:text-white">
          ონლაინ ფასდაკლების რედაქტირება
        </button>
      </div>
      {editingOnlineDiscounts
        ? <ExcelCatalogTable mode="discounts" title="ონლაინ ფასდაკლების რედაქტირება" />
        : <GroupedSalesCatalog title="გაყიდვების მართვა" />}
    </div>
  );
}
