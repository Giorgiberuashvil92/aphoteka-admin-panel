"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/ui/modal";
import { productsApi } from "@/lib/api/products";
import type { Product } from "@/types";

export function SalesDiscountModal({ product, productId, onClose, onSaved }: {
  product: Product;
  productId: string;
  onClose: () => void;
  onSaved: (percent: number) => void;
}) {
  const [value, setValue] = useState(String(product.salesDiscountPercent ?? 0));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const percent = Number(value);
  const valid = value !== "" && percent >= 0 && percent <= 100;
  const preview = (product.price * (1 - percent / 100)).toFixed(2);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    setError(null);
    try {
      const result = await productsApi.updateSalesDiscount(productId, percent);
      onSaved(result.salesDiscountPercent);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ფასდაკლება ვერ შეინახა");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal isOpen onClose={() => { if (!saving) onClose(); }} className="mx-4 max-w-md p-6">
      <form onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="sales-discount-title" className="space-y-4">
        <div className="pr-12">
          <h2 id="sales-discount-title" className="text-xl font-semibold text-gray-900 dark:text-white">გაყიდვის ფასდაკლება</h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{product.name}</p>
        </div>
        <label className="block text-sm font-medium text-gray-800 dark:text-gray-200">
          ფასდაკლება (%)
          <input type="number" min="0" max="100" step="0.01" required value={value} disabled={saving}
            onChange={(event) => setValue(event.target.value)}
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-600 dark:bg-gray-900" />
        </label>
        <p className="text-sm text-gray-600 dark:text-gray-300">გასაუქმებლად მიუთითეთ 0%.</p>
        {valid && Number.isFinite(product.price) && (
          <div className="rounded-lg bg-gray-50 p-3 text-sm text-gray-800 dark:bg-gray-800 dark:text-gray-200">
            ფასი ამ ფასდაკლებით <strong className="float-right tabular-nums">₾{preview}</strong>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" disabled={saving} onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm dark:text-white">გაუქმება</button>
          <button disabled={saving || !valid} className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{saving ? "ინახება…" : "შენახვა"}</button>
        </div>
      </form>
    </Modal>
  );
}
