"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import { Modal } from "@/components/ui/modal";
import type { FilterField } from "@/lib/api/filter-fields";
export const endpoint = "/filter-fields/hybrid";
type Rule = {
  uid: string;
  required: boolean;
  visible: boolean;
  enabled: boolean;
  order: number;
};
type Field = Omit<FilterField, "id"> & {
  automatic?: boolean;
  visible?: boolean;
  rules?: Rule[];
  unit?: string;
  aliases?: Record<string, string>;
};
type Group = { uid: string; path: string[]; name: string };
type Value = string | string[] | number | boolean | null;
export type RecordInfo = {
  sku: string;
  id: string;
  path: string[];
  missing: string[];
  completed: number;
  required: number;
  applicable: string[];
  conflicts: string[];
  derived: Record<string, Value>;
  values: Record<string, Value>;
};
export type Management = {
  fields: Field[];
  products: RecordInfo[];
  groups: Group[];
  canConfigure: boolean;
  facets: {
    key: string;
    options: { value: Value; count: number; label?: string }[];
    min?: number;
    max?: number;
  }[];
};
const control =
  "rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900 dark:text-white";
const primary =
  "rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50";
const panel =
  "max-h-[85vh] max-w-2xl space-y-4 overflow-auto rounded-xl bg-white p-6 text-sm dark:bg-gray-800 dark:text-white";
const text = (v: Value) =>
  Array.isArray(v)
    ? v.join(", ")
    : v === true
      ? "კი"
      : v === false
        ? "არა"
        : String(v ?? "—");
const pathName = (groups: Group[], path: string[]) =>
  path.map((k) => groups.find((g) => g.uid === k)?.name).join(" › ");
export const statuses = [
  "ყველა სტატუსი",
  "შევსებული",
  "ნაწილობრივ შევსებული",
  "შესავსები",
  "კატეგორია არ არის კონფიგურირებული",
  "საჭიროებს გადამოწმებას",
  "სავალდებულო ველები არ არის",
];
export function status(p?: RecordInfo) {
  return statuses[
    !p || !p.path.length || !p.applicable.length
      ? 4
      : p.conflicts.length
        ? 5
        : !p.required
          ? 6
          : !p.missing.length
            ? 1
            : p.completed
              ? 2
              : 3
  ];
}
function inherit(f: Field, path: string[]) {
  for (const uid of [...path].reverse().concat("*")) {
    const rule = f.rules?.find((r) => r.uid === uid);
    if (rule) return rule;
  }
  return {
    uid: "*",
    enabled: !f.rules?.length,
    required: false,
    visible: true,
    order: f.sortOrder,
  };
}
export function Enrichment({
  config,
  p,
  name,
  close,
  saved,
}: {
  config: Management;
  p: RecordInfo;
  name: string;
  close: () => void;
  saved: () => void;
}) {
  const [patch, set] = useState<Record<string, Value>>({});
  const [error, alert] = useState(""),
    [busy, lock] = useState(false),
    [query, find] = useState("");
  const values = { ...p.values, ...patch };
  const fields = config.fields
    .filter((f) => p.applicable.includes(f.key))
    .sort((a, b) => inherit(a, p.path).order - inherit(b, p.path).order);
  async function save(partial: boolean) {
    if (
      !partial &&
      fields.some(
        (f) =>
          inherit(f, p.path).required &&
          (values[f.key] == null || values[f.key] === ""),
      )
    )
      return alert("შეავსეთ სავალდებულო ველები ან შეინახეთ ნაწილობრივ.");
    lock(true);
    try {
      await api.patch(endpoint + "/values/" + p.id, { values: patch });
      saved();
    } catch {
      alert("შენახვა ვერ მოხერხდა. შეამოწმეთ მნიშვნელობები და წვდომა.");
    } finally {
      lock(false);
    }
  }
  return (
    <Modal isOpen onClose={close} className={panel}>
      <h2 className="pr-8 text-lg font-semibold">{name}</h2>
      <h3>ინფორმაცია ბალანსიდან · {p.sku}</h3>
      <p>{pathName(config.groups, p.path)}</p>
      <div className="grid gap-2 rounded-lg bg-gray-50 p-3 sm:grid-cols-2 dark:bg-gray-900">
        {config.fields
          .filter((f) => f.automatic && f.key !== "category")
          .map((f) => (
            <span key={f.key}>
              {f.label}: {text(p.derived[f.key])}
            </span>
          ))}
      </div>
      {p.conflicts.length > 0 && (
        <p className="text-amber-600">
          გადასამოწმებელია: {p.conflicts.join(", ")}
        </p>
      )}
      <h3>დამატებითი მახასიათებლები</h3>
      <input
        className={control}
        placeholder="ვარიანტის ძიება"
        value={query}
        onChange={(e) => find(e.target.value)}
      />
      {fields.map((f) => {
        const k = f.key,
          v = values[k],
          update = (x: Value) => set({ ...patch, [k]: x }),
          options = f.options.filter(
            (x) =>
              x.toLowerCase().includes(query.toLowerCase()) ||
              v === x ||
              (Array.isArray(v) && v.includes(x)),
          );
        return (
          <fieldset key={k} className="space-y-2">
            <legend>
              {f.label}
              {inherit(f, p.path).required ? " *" : ""} {f.unit} · წინა:{" "}
              {text(p.values[k])}
            </legend>
            {f.type === "range" ? (
              <input
                type="number"
                step="any"
                className={control}
                value={String(v ?? "")}
                onChange={(e) =>
                  update(e.target.value === "" ? null : e.target.valueAsNumber)
                }
              />
            ) : f.type === "multi" ? (
              options.map((x) => {
                const a = Array.isArray(v)
                  ? v
                  : typeof v === "string"
                    ? [v]
                    : [];
                return (
                  <label key={x} className="mr-3">
                    <input
                      type="checkbox"
                      checked={a.includes(x)}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...a, x]
                          : a.filter((y) => y !== x);
                        update(next.length ? next : null);
                      }}
                    />{" "}
                    {x}
                  </label>
                );
              })
            ) : (
              <select
                className={control}
                value={String(v ?? "")}
                onChange={(e) =>
                  update(
                    !e.target.value
                      ? null
                      : f.type === "boolean"
                        ? e.target.value === "true"
                        : e.target.value,
                  )
                }
              >
                <option value="">უცნობია</option>
                {f.type === "boolean" ? (
                  <>
                    <option value="true">კი</option>
                    <option value="false">არა</option>
                  </>
                ) : (
                  options.map((x) => <option key={x}>{x}</option>)
                )}
              </select>
            )}
          </fieldset>
        );
      })}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={control} onClick={close}>
          გაუქმება
        </button>
        {[true, false].map((partial) => (
          <button
            key={String(partial)}
            disabled={busy || !Object.keys(patch).length}
            className={partial ? control : primary}
            onClick={() => save(partial)}
          >
            {partial ? "ნაწილობრივ შენახვა" : "შენახვა"}
          </button>
        ))}
      </div>
    </Modal>
  );
}
const empty: Field = {
  key: "",
  label: "",
  type: "select",
  sortOrder: 0,
  isActive: true,
  options: [],
  rules: [],
};
export default function HybridFilters() {
  const [data, set] = useState<Management>(),
    [tab, change] = useState(0),
    [query, find] = useState(""),
    [edit, setEdit] = useState<Field>(),
    [uid, choose] = useState("*"),
    [error, alert] = useState(""),
    [busy, lock] = useState(false),
    [term, search] = useState("");
  const load = () =>
    api
      .get<Management>(endpoint + "/management/config")
      .then(set)
      .catch(() => alert("ჩატვირთვა ვერ მოხერხდა."));
  useEffect(() => {
    void load();
  }, []);
  if (!data || !data.canConfigure)
    return <p>{error || (!data ? "იტვირთება…" : "წვდომა შეზღუდულია")}</p>;
  const { groups, fields, products, facets } = data;
  const path = groups.find((g) => g.uid === uid)?.path || [];
  const existing = !!edit && "automatic" in edit;
  const patch = (v: Partial<Field>) => setEdit({ ...edit!, ...v });
  const rule = edit && inherit(edit, path);
  const others = edit?.rules?.filter((r) => r.uid !== uid) || [];
  const original = edit?.rules?.some((r) => r.uid === uid);
  const display = facets.find((f) => f.key === edit?.key);
  const override = (v: Partial<Rule>) => {
    const inheritGlobal = uid !== "*" && !edit?.rules?.length && rule?.enabled;
    patch({
      rules: [
        ...others,
        ...(inheritGlobal ? [{ ...rule!, uid: "*" }] : []),
        { ...rule!, uid, ...v },
      ],
    });
  };
  async function save() {
    if (!edit) return;
    if (!existing && fields.some((f) => f.key === edit.key))
      return alert("გასაღები უკვე არსებობს");
    lock(true);
    try {
      await api.put(endpoint + "/definitions/" + encodeURIComponent(edit.key), {
        field: edit,
      });
      setEdit(undefined);
      alert("");
      await load();
    } catch {
      alert("შეამოწმეთ გასაღები, ტიპი და ვარიანტები.");
    } finally {
      lock(false);
    }
  }
  const matches = (x: string) => x.toLowerCase().includes(query.toLowerCase());
  return (
    <div className="space-y-5 p-4 text-sm dark:text-white">
      <div className="flex justify-between">
        <h1 className="text-2xl font-bold">ფილტრები</h1>
        <button
          className={primary}
          onClick={() => {
            setEdit(empty);
            search("");
            alert("");
          }}
        >
          + ახალი ფილტრი
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {[
          "ავტომატური ფილტრები",
          "დამატებითი ფილტრები",
          "კატეგორიების ფილტრები",
        ].map((x, i) => (
          <button
            key={x}
            className={tab === i ? primary : control}
            onClick={() => {
              change(i);
              find("");
            }}
          >
            {x}
          </button>
        ))}
      </div>
      <input
        value={query}
        onChange={(e) => find(e.target.value)}
        className={control}
        placeholder="ძიება…"
      />
      {tab === 2 && (
        <div className="max-h-64 overflow-auto rounded-lg border border-gray-200 bg-white p-3 dark:bg-gray-800">
          <button
            className={uid === "*" ? primary : control}
            onClick={() => choose("*")}
          >
            ყველა კატეგორია
          </button>
          {groups
            .map((g) => ({ ...g, title: pathName(groups, g.path) || g.name }))
            .filter((g) => matches(g.title))
            .sort((a, b) => a.title.localeCompare(b.title))
            .map((g) => {
              const rows = products.filter((p) => p.path.includes(g.uid));
              return (
                <button
                  key={g.uid}
                  onClick={() => choose(g.uid)}
                  className={
                    "my-1 block w-full text-left " +
                    (g.uid === uid ? primary : control)
                  }
                >
                  {g.title} · პირდაპირ{" "}
                  {rows.filter((p) => p.path.at(-1) === g.uid).length} / სულ{" "}
                  {rows.length} · შევსებული{" "}
                  {rows.filter((p) => p.required && !p.missing.length).length}{" "}
                  {!g.path.length
                    ? "⚠"
                    : !fields.some((f) => f.rules?.some((r) => r.uid === g.uid))
                      ? "· გადასამოწმებელი"
                      : ""}
                </button>
              );
            })}
        </div>
      )}
      {tab === 2 && <p>{pathName(groups, path) || "ყველა კატეგორია"}</p>}
      <div className="overflow-auto rounded-lg border border-gray-200 bg-white dark:bg-gray-800">
        <table className="w-full whitespace-nowrap text-left">
          <thead className="bg-gray-50 dark:bg-gray-900">
            <tr>
              {["ფილტრი", "წყარო", "ტიპი", "გამოყენება", "წესი", ""].map(
                (h) => (
                  <th key={h} className="p-3">
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {fields
              .filter(
                (f) =>
                  tab === 2 ||
                  (Boolean(f.automatic) === (tab === 0) &&
                    matches(f.label + " " + f.key)),
              )
              .sort((a, b) => inherit(a, path).order - inherit(b, path).order)
              .map((f) => {
                const r = inherit(f, path),
                  rows = products.filter(
                    (p) => uid === "*" || p.path.includes(uid),
                  );
                return (
                  <tr
                    key={f.key}
                    className="border-t border-gray-200 dark:border-gray-700"
                  >
                    <td className="p-3">
                      {f.label}
                      <div className="text-xs text-gray-500">{f.key}</div>
                    </td>
                    <td>{f.automatic ? "Balance" : "დამატებითი"}</td>
                    <td>
                      {f.type} {f.unit}
                    </td>
                    <td>
                      {
                        rows.filter(
                          (p) =>
                            (f.automatic ? p.derived : p.values)[f.key] != null,
                        ).length
                      }{" "}
                      / {rows.length}
                    </td>
                    <td>
                      {!f.isActive || !r.enabled
                        ? "გამორთული"
                        : r.required
                          ? "სავალდებულო"
                          : "აქტიური"}{" "}
                      {uid !== r.uid ? "· მემკვიდრეობით" : ""}
                    </td>
                    <td>
                      <button
                        className="p-3 text-brand-500"
                        onClick={() => {
                          setEdit({ ...f, automatic: !!f.automatic });
                          search("");
                          alert("");
                        }}
                      >
                        მართვა
                      </button>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      {edit && rule && (
        <Modal isOpen onClose={() => setEdit(undefined)} className={panel}>
          <h2 className="text-lg font-semibold">
            {edit.label || "ახალი ფილტრი"}
          </h2>
          <div className="grid gap-2 sm:grid-cols-2">
            <label>
              გასაღები{" "}
              <input
                className={control}
                disabled={existing}
                value={edit.key}
                onChange={(e) => patch({ key: e.target.value })}
              />
            </label>
            <label>
              დასახელება{" "}
              <input
                className={control}
                value={edit.label}
                onChange={(e) => patch({ label: e.target.value })}
              />
            </label>
            <select
              className={control}
              value={edit.type}
              disabled={existing}
              onChange={(e) => patch({ type: e.target.value as Field["type"] })}
            >
              {["select", "multi", "boolean", "range"].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <label>
              რიგი{" "}
              <input
                className={control}
                type="number"
                min="0"
                value={edit.sortOrder}
                onChange={(e) => patch({ sortOrder: +e.target.value })}
              />
            </label>
          </div>
          <label>
            <input
              type="checkbox"
              checked={edit.isActive}
              onChange={(e) => patch({ isActive: e.target.checked })}
            />{" "}
            აქტიური
          </label>{" "}
          ·{" "}
          <label>
            <input
              type="checkbox"
              checked={edit.visible !== false}
              onChange={(e) => patch({ visible: e.target.checked })}
            />{" "}
            მომხმარებლისთვის ხილული
          </label>
          {edit.type === "range" && !edit.automatic && (
            <input
              className={control}
              placeholder="ერთეული"
              value={edit.unit || ""}
              onChange={(e) => patch({ unit: e.target.value })}
            />
          )}
          <input
            className={control}
            placeholder="ვარიანტის ძიება"
            value={term}
            onChange={(e) => search(e.target.value)}
          />
          {edit.automatic ? (
            <div className="max-h-48 overflow-auto">
              {edit.type === "range" && (
                <p>
                  {display?.min ?? "—"} – {display?.max ?? "—"}
                </p>
              )}
              {facets
                .find((f) => f.key === edit.key)
                ?.options.filter((o) =>
                  String(o.label ?? o.value).includes(term),
                )
                .map((o) => (
                  <div key={String(o.value)}>
                    {o.label || text(o.value)} ({o.count}){" "}
                    {edit.type === "multi" && edit.key !== "category" && (
                      <input
                        className={control}
                        placeholder="საერთო სახელი"
                        value={edit.aliases?.[String(o.value)] || ""}
                        onChange={(e) => {
                          const aliases = { ...edit.aliases };
                          if (e.target.value)
                            aliases[String(o.value)] = e.target.value;
                          else delete aliases[String(o.value)];
                          patch({ aliases });
                        }}
                      />
                    )}
                  </div>
                ))}
            </div>
          ) : (
            ["multi", "select"].includes(edit.type) && (
              <>
                <label className="block">
                  ვარიანტები სასურველი რიგით · თითო ხაზზე ერთი
                  <textarea
                    className={control + " block w-full"}
                    rows={5}
                    value={edit.options.join("\n")}
                    onChange={(e) =>
                      patch({
                        options: e.target.value
                          ? e.target.value.split("\n")
                          : [],
                      })
                    }
                  />
                </label>
                {term && (
                  <p>
                    {edit.options.filter((x) => x.includes(term)).join(", ")}
                  </p>
                )}
              </>
            )
          )}
          <select
            className={control + " w-full"}
            value={uid}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="*">ყველა კატეგორია</option>
            {groups
              .filter((g) => g.path.length)
              .map((g) => (
                <option key={g.uid} value={g.uid}>
                  {pathName(groups, g.path)}
                </option>
              ))}
          </select>
          <div className="flex flex-wrap gap-3">
            {(["enabled", "required", "visible"] as const).map((k, i) =>
              edit.automatic && k === "required" ? null : (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={rule[k]}
                    onChange={(e) => override({ [k]: e.target.checked })}
                  />{" "}
                  {["ჩართული", "სავალდებულო", "ხილული"][i]}
                </label>
              ),
            )}
            <label>
              რიგი{" "}
              <input
                type="number"
                className={control + " w-20"}
                value={rule.order}
                onChange={(e) => override({ order: +e.target.value })}
              />
            </label>
            <button
              disabled={!original}
              onClick={() => patch({ rules: others })}
            >
              წესის მოხსნა
            </button>
          </div>
          <div className="rounded-lg bg-gray-50 p-3 dark:bg-gray-900">
            <b>წინასწარი ნახვა · {edit.label}</b>
            <p>
              ფარმაცევტი ·{" "}
              {edit.automatic
                ? "მხოლოდ წაკითხვა"
                : !edit.isActive || !rule.enabled
                  ? "გამორთული"
                  : rule.required
                    ? "სავალდებულო"
                    : "არჩევითი"}
            </p>
            <p>
              მომხმარებელი ·{" "}
              {edit.isActive &&
              rule.enabled &&
              rule.visible &&
              edit.visible !== false
                ? "ხილული"
                : "დამალული"}
            </p>
            <p>
              წესები ·{" "}
              {edit.rules
                ?.map((r) =>
                  r.uid === "*"
                    ? "ყველა"
                    : groups.find((g) => g.uid === r.uid)?.name ||
                      "გადასამოწმებელი",
                )
                .join(", ") || "ყველა"}
            </p>
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="flex gap-3">
            <button className={primary} disabled={busy} onClick={save}>
              შენახვა
            </button>
            <button onClick={() => setEdit(undefined)}>გაუქმება</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
