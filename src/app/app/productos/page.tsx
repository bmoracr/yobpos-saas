"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Plus,
  Search,
  AlertTriangle,
  Edit3,
  Trash2,
  PackagePlus,
  X,
  Loader2,
  FolderPlus,
  Barcode,
  History,
} from "lucide-react";
import { formatCRC, formatDateCR } from "@/lib/format";
import { IVA_RATES_CR, UNITS_OF_MEASURE_CR } from "@/lib/constants";
import { CabysPicker } from "@/components/CabysPicker";
import { LockChip, usePlanGate } from "@/components/PlanGateProvider";
import { BarcodeLabelsModal } from "@/components/BarcodeLabelsModal";
import type { CategoryDTO, ProductDTO } from "@/types/pos";

interface VariantFormRow {
  id?: string;
  size: string;
  color: string;
  sku: string;
  barcode: string;
  priceOverride: string;
  stock: string;
  minStock: string;
}

export default function ProductosPage() {
  const { hasFeature, requestUpgrade } = usePlanGate();
  const canVariantsBulk = hasFeature("PRODUCT_VARIANTS_BULK");
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [error, setError] = useState("");

  // Modal nueva categoría
  const [newCatName, setNewCatName] = useState("");
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [labelsModalOpen, setLabelsModalOpen] = useState(false);

  // Modal crear/editar producto
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductDTO | null>(null);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const [cabysCode, setCabysCode] = useState("2316102000100");
  const [ivaRate, setIvaRate] = useState<number>(13);
  const [unitOfMeasure, setUnitOfMeasure] = useState<"Unid" | "kg" | "g" | "L">("Unid");
  const [allowDecimalQty, setAllowDecimalQty] = useState(false);
  const [hasVariants, setHasVariants] = useState(false);
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("0");
  const [stock, setStock] = useState("10");
  const [minStock, setMinStock] = useState("5");
  const [variants, setVariants] = useState<VariantFormRow[]>([]);

  // Modal ajuste rápido de stock
  const [stockModalProduct, setStockModalProduct] = useState<ProductDTO | null>(null);
  const [stockVariantId, setStockVariantId] = useState<string>("");
  const [stockType, setStockType] = useState<"RESTOCK" | "LOSS" | "INTERNAL_USE" | "ADJUSTMENT">("RESTOCK");
  const [stockDelta, setStockDelta] = useState("5");
  const [stockNote, setStockNote] = useState("Ingreso de mercadería");

  // Tab Movimientos / Kardex
  const [activeTab, setActiveTab] = useState<"catalog" | "movements">("catalog");
  const [movements, setMovements] = useState<
    Array<{
      id: string;
      type: string;
      referenceType: string;
      referenceId: string;
      quantityDelta: number;
      note: string;
      createdAt: string;
      product: { name: string; sku: string; unitOfMeasure: string };
      variant: { size: string; color: string } | null;
      user: { name: string };
      customer: { id: string; name: string } | null;
    }>
  >([]);
  const [movTypeFilter, setMovTypeFilter] = useState("ALL");
  const [movQuery, setMovQuery] = useState("");
  const [loadingMovements, setLoadingMovements] = useState(false);

  const loadMovements = useCallback(async () => {
    setLoadingMovements(true);
    try {
      const params = new URLSearchParams();
      if (movTypeFilter && movTypeFilter !== "ALL") params.set("type", movTypeFilter);
      if (movQuery.trim()) params.set("q", movQuery.trim());
      const res = await fetch(`/api/inventory-movements?${params.toString()}`);
      const data = await res.json();
      setMovements(data.movements || []);
    } finally {
      setLoadingMovements(false);
    }
  }, [movTypeFilter, movQuery]);

  useEffect(() => {
    if (activeTab === "movements") {
      void loadMovements();
    }
  }, [activeTab, loadMovements]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (categoryFilter) params.set("categoryId", categoryFilter);
      if (onlyLowStock) params.set("lowStock", "true");

      const [prodRes, catRes] = await Promise.all([
        fetch(`/api/products?${params.toString()}`),
        fetch("/api/categories"),
      ]);
      const [prodData, catData] = await Promise.all([prodRes.json(), catRes.json()]);
      setProducts(prodData.products || []);
      setCategories(catData.categories || []);
    } catch {
      setError("Error cargando inventario.");
    } finally {
      setLoading(false);
    }
  }, [query, categoryFilter, onlyLowStock]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openCreateModal() {
    setEditingProduct(null);
    setName("");
    setCategoryId(categories[0]?.id || "");
    setSku(`SKU-${Math.floor(1000 + Math.random() * 9000)}`);
    setBarcode("");
    setCabysCode("6222100000000");
    setIvaRate(13);
    setUnitOfMeasure("Unid");
    setAllowDecimalQty(false);
    setHasVariants(false);
    setPrice("");
    setCost("0");
    setStock("10");
    setMinStock("5");
    setVariants([]);
    setError("");
    setModalOpen(true);
  }

  function openEditModal(product: ProductDTO) {
    setEditingProduct(product);
    setName(product.name);
    setCategoryId(product.categoryId || "");
    setSku(product.sku);
    setBarcode(product.barcode);
    setCabysCode(product.cabysCode);
    setIvaRate(product.ivaRate);
    setUnitOfMeasure(product.unitOfMeasure as "Unid" | "kg" | "g" | "L");
    setAllowDecimalQty(product.allowDecimalQty);
    setHasVariants(product.hasVariants);
    setPrice(String(product.price));
    setCost(String(product.cost));
    setStock(String(product.stock));
    setMinStock(String(product.minStock));
    setVariants(
      product.variants.map((v) => ({
        id: v.id,
        size: v.size,
        color: v.color,
        sku: v.sku,
        barcode: v.barcode,
        priceOverride: v.priceOverride ? String(v.priceOverride) : "",
        stock: String(v.stock),
        minStock: String(v.minStock),
      }))
    );
    setError("");
    setModalOpen(true);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const payload = {
      categoryId: categoryId || null,
      name: name.trim(),
      sku: sku.trim(),
      barcode: barcode.trim(),
      cabysCode: cabysCode.trim(),
      ivaRate,
      unitOfMeasure,
      allowDecimalQty,
      hasVariants,
      price: parseFloat(price) || 0,
      cost: parseFloat(cost) || 0,
      stock: parseFloat(stock) || 0,
      minStock: parseFloat(minStock) || 0,
      variants: hasVariants
        ? variants.map((v) => ({
            id: v.id,
            size: v.size.trim(),
            color: v.color.trim(),
            sku: v.sku.trim(),
            barcode: v.barcode.trim(),
            priceOverride: v.priceOverride ? parseFloat(v.priceOverride) : null,
            stock: parseFloat(v.stock) || 0,
            minStock: parseFloat(v.minStock) || 3,
          }))
        : [],
    };

    try {
      const url = editingProduct
        ? `/api/products/${editingProduct.id}`
        : "/api/products";
      const method = editingProduct ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo guardar el producto.");
        setSaving(false);
        return;
      }

      setModalOpen(false);
      await loadData();
    } catch {
      setError("Error de red al guardar producto.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteProduct(product: ProductDTO) {
    if (!confirm(`¿Desactivar "${product.name}" del catálogo?`)) return;
    await fetch(`/api/products/${product.id}`, { method: "DELETE" });
    await loadData();
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCatName.trim() }),
    });
    if (res.ok) {
      setNewCatName("");
      setCatModalOpen(false);
      await loadData();
    }
  }

  async function handleAdjustStock(e: React.FormEvent) {
    e.preventDefault();
    if (!stockModalProduct) return;
    const rawDelta = parseFloat(stockDelta);
    if (!Number.isFinite(rawDelta) || rawDelta === 0) return;

    const delta =
      stockType === "LOSS" || stockType === "INTERNAL_USE"
        ? -Math.abs(rawDelta)
        : rawDelta;

    const res = await fetch(`/api/products/${stockModalProduct.id}/stock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        variantId: stockModalProduct.hasVariants ? stockVariantId : null,
        movementType: stockType,
        delta,
        note: stockNote.trim() || "Ajuste manual",
      }),
    });
    if (res.ok) {
      setStockModalProduct(null);
      await loadData();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Productos e Inventario CABYS
          </h1>
          <p className="text-xs text-slate-500">
            Administra precios PVP (IVA incluido), granel, tallas/colores y alertas de stock.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              if (!canVariantsBulk) {
                requestUpgrade("PRODUCT_VARIANTS_BULK", "productos");
                return;
              }
              setLabelsModalOpen(true);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              canVariantsBulk
                ? "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                : "border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-50"
            }`}
          >
            <Barcode className="h-4 w-4" />
            <span>Etiquetas de Barras</span>
            {!canVariantsBulk && <LockChip plan="Pro" />}
          </button>
          <button
            type="button"
            onClick={() => setCatModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <FolderPlus className="h-4 w-4" />
            <span>Nueva Categoría</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Agregar Producto</span>
          </button>
        </div>
      </div>

      {/* Tabs Catálogo / Movimientos */}
      <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setActiveTab("catalog")}
          className={`rounded-lg px-4 py-1.5 text-xs font-bold cursor-pointer ${
            activeTab === "catalog" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
          }`}
        >
          Catálogo ({products.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("movements")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-bold cursor-pointer ${
            activeTab === "movements" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
          }`}
        >
          <History className="h-3.5 w-3.5" />
          <span>Movimientos / Kardex</span>
        </button>
      </div>

      {activeTab === "catalog" ? (
        <>
      {/* Filtros */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, SKU, código de barras o CABYS..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Todas las categorías</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyLowStock}
            onChange={(e) => setOnlyLowStock(e.target.checked)}
            className="rounded text-emerald-600"
          />
          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
          <span>Solo Stock Bajo</span>
        </label>
      </div>

      {/* Tabla */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Producto / SKU</th>
                <th className="px-4 py-3">CABYS / IVA</th>
                <th className="px-4 py-3">Precio PVP</th>
                <th className="px-4 py-3">Inventario</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-xs text-slate-500">
                    Cargando catálogo...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-xs text-slate-500">
                    No se encontraron productos.
                  </td>
                </tr>
              ) : (
                products.map((p) => {
                  const isLow = p.hasVariants
                    ? p.variants.some((v) => v.stock <= v.minStock)
                    : p.stock <= p.minStock;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{p.name}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono">{p.sku}</span>
                          {p.barcode && <span className="font-mono">· {p.barcode}</span>}
                          {p.category && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px]">
                              {p.category.name}
                            </span>
                          )}
                        </div>
                        {p.hasVariants && p.variants.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {p.variants.map((v) => (
                              <span
                                key={v.id}
                                className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                                  v.stock <= v.minStock
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {v.size}/{v.color}: <strong>{v.stock}</strong>
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs text-slate-700">{p.cabysCode}</p>
                        <span
                          className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            p.ivaRate === 1
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-sky-100 text-sky-800"
                          }`}
                        >
                          IVA {p.ivaRate}%
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{formatCRC(p.price)}</p>
                        <p className="text-[11px] text-slate-500">por {p.unitOfMeasure}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                            isLow
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {isLow && <AlertTriangle className="h-3 w-3" />}
                          {p.stock} {p.unitOfMeasure}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="Reabastecer o ajustar stock"
                            onClick={() => {
                              setStockModalProduct(p);
                              setStockVariantId(p.variants[0]?.id || "");
                              setStockType("RESTOCK");
                              setStockDelta("5");
                              setStockNote("Ingreso de mercadería");
                            }}
                            className="rounded-lg p-2 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                          >
                            <PackagePlus className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            title="Editar"
                            onClick={() => openEditModal(p)}
                            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            title="Desactivar"
                            onClick={() => handleDeleteProduct(p)}
                            className="rounded-lg p-2 text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={movQuery}
                onChange={(e) => setMovQuery(e.target.value)}
                placeholder="Buscar producto, SKU, cliente o responsable..."
                className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <select
              value={movTypeFilter}
              onChange={(e) => setMovTypeFilter(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
            >
              <option value="ALL">Todos los movimientos</option>
              <option value="SALE">Salida por venta</option>
              <option value="CREDIT_SALE">Salida por fiado</option>
              <option value="LAYAWAY">Salida por apartado</option>
              <option value="RETURN">Devolución / NC</option>
              <option value="RESTOCK">Ingreso / Compra</option>
              <option value="ADJUSTMENT">Ajuste manual</option>
              <option value="LOSS">Merma / Dañado</option>
              <option value="INTERNAL_USE">Consumo interno</option>
            </select>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Tipo de operación</th>
                    <th className="px-4 py-3">Producto</th>
                    <th className="px-4 py-3 text-right">Cantidad</th>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Responsable</th>
                    <th className="px-4 py-3">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingMovements ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        <Loader2 className="mx-auto h-5 w-5 animate-spin text-emerald-600" />
                      </td>
                    </tr>
                  ) : movements.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">
                        No hay movimientos registrados con este filtro.
                      </td>
                    </tr>
                  ) : (
                    movements.map((m) => {
                      const meta: Record<string, { label: string; cls: string }> = {
                        SALE: { label: "Salida por venta", cls: "bg-slate-100 text-slate-800" },
                        CREDIT_SALE: { label: "Salida por fiado", cls: "bg-sky-100 text-sky-800" },
                        LAYAWAY: { label: "Salida por apartado", cls: "bg-indigo-100 text-indigo-800" },
                        RETURN: { label: "Devolución / NC", cls: "bg-emerald-100 text-emerald-800" },
                        RESTOCK: { label: "Ingreso / Compra", cls: "bg-teal-100 text-teal-800" },
                        ADJUSTMENT: { label: "Ajuste", cls: "bg-amber-100 text-amber-800" },
                        LOSS: { label: "Merma / Dañado", cls: "bg-red-100 text-red-700" },
                        INTERNAL_USE: { label: "Consumo interno", cls: "bg-orange-100 text-orange-800" },
                      };
                      const badge = meta[m.type] || { label: m.type, cls: "bg-slate-100 text-slate-700" };
                      return (
                        <tr key={m.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                            {formatDateCR(m.createdAt)}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-bold text-slate-900">{m.product.name}</p>
                            <p className="text-[11px] text-slate-400">
                              {m.product.sku}
                              {m.variant ? ` · ${m.variant.size} / ${m.variant.color}` : ""}
                            </p>
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-extrabold ${
                              m.quantityDelta >= 0 ? "text-emerald-700" : "text-red-700"
                            }`}
                          >
                            {m.quantityDelta > 0 ? "+" : ""}
                            {m.quantityDelta} {m.product.unitOfMeasure}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {m.customer?.name || "—"}
                          </td>
                          <td className="px-4 py-3 text-slate-700">{m.user.name}</td>
                          <td className="px-4 py-3 text-slate-500">{m.note || "—"}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal Nueva Categoría */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={handleCreateCategory}
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Nueva Categoría</h3>
              <button type="button" onClick={() => setCatModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <input
              type="text"
              required
              autoFocus
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Ej: Lácteos, Ropa Deportiva..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-600 py-2 text-sm font-bold text-white hover:bg-emerald-700 cursor-pointer"
            >
              Guardar Categoría
            </button>
          </form>
        </div>
      )}

      {/* Modal Ajuste de Stock */}
      {labelsModalOpen && (
        <BarcodeLabelsModal
          products={products}
          onClose={() => setLabelsModalOpen(false)}
        />
      )}

      {stockModalProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={handleAdjustStock}
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Ajustar Stock · {stockModalProduct.name}
              </h3>
              <button type="button" onClick={() => setStockModalProduct(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            {stockModalProduct.hasVariants && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Variante (Talla / Color)
                </label>
                <select
                  value={stockVariantId}
                  onChange={(e) => setStockVariantId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {stockModalProduct.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.size} / {v.color} (actual: {v.stock})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tipo de movimiento
              </label>
              <select
                value={stockType}
                onChange={(e) => {
                  const next = e.target.value as
                    | "RESTOCK"
                    | "LOSS"
                    | "INTERNAL_USE"
                    | "ADJUSTMENT";
                  setStockType(next);
                  if (next === "RESTOCK") setStockNote("Ingreso / compra a proveedor");
                  else if (next === "LOSS") setStockNote("Merma / producto dañado o vencido");
                  else if (next === "INTERNAL_USE") setStockNote("Consumo interno del comercio");
                  else setStockNote("Ajuste por conteo físico");
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="RESTOCK">Ingreso / Reabastecimiento (+)</option>
                <option value="LOSS">Salida parcial por Merma / Dañado (-)</option>
                <option value="INTERNAL_USE">Salida parcial por Consumo interno (-)</option>
                <option value="ADJUSTMENT">Ajuste manual de conteo (+/-)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {stockType === "LOSS" || stockType === "INTERNAL_USE"
                  ? "Cantidad de salida (unidades a descontar)"
                  : "Cantidad (+ ingreso, - ajuste)"}
              </label>
              <input
                type="number"
                step="any"
                required
                value={stockDelta}
                onChange={(e) => setStockDelta(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-bold"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Motivo
              </label>
              <input
                type="text"
                value={stockNote}
                onChange={(e) => setStockNote(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 cursor-pointer"
            >
              Aplicar Movimiento
            </button>
          </form>
        </div>
      )}

      {/* Modal Crear/Editar Producto */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-lg font-bold text-slate-900">
                {editingProduct ? "Editar Producto" : "Nuevo Producto"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="flex-1 space-y-4 overflow-y-auto p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nombre del producto *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej: Arroz Tío Pelón / Camiseta..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Categoría
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Sin categoría</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    SKU interno *
                  </label>
                  <input
                    type="text"
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Código de Barras (EAN / Interno)
                  </label>
                  <input
                    type="text"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="744100..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    Clasificación Fiscal Hacienda v4.4
                  </span>
                  <CabysPicker
                    currentCode={cabysCode}
                    onSelect={(entry) => {
                      setCabysCode(entry.code);
                      setIvaRate(entry.ivaRate);
                    }}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Código CABYS (13 dígitos) *
                    </label>
                    <input
                      type="text"
                      required
                      pattern="\d{13}"
                      value={cabysCode}
                      onChange={(e) => setCabysCode(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Tarifa IVA Costa Rica *
                    </label>
                    <select
                      value={ivaRate}
                      onChange={(e) => setIvaRate(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {IVA_RATES_CR.map((r) => (
                        <option key={r.rate} value={r.rate}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Precio Venta PVP (₡ IVA incl.) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Costo aproximado (₡)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Unidad de medida
                    </label>
                    {!canVariantsBulk && (
                      <button
                        type="button"
                        onClick={() =>
                          requestUpgrade("PRODUCT_VARIANTS_BULK", "productos")
                        }
                        className="cursor-pointer"
                      >
                        <LockChip plan="Pro" />
                      </button>
                    )}
                  </div>
                  <select
                    value={unitOfMeasure}
                    onChange={(e) => {
                      const val = e.target.value as "Unid" | "kg" | "g" | "L";
                      if (!canVariantsBulk && val !== "Unid") {
                        requestUpgrade("PRODUCT_VARIANTS_BULK", "productos");
                        return;
                      }
                      setUnitOfMeasure(val);
                      setAllowDecimalQty(val !== "Unid");
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    {UNITS_OF_MEASURE_CR.map((u) => (
                      <option key={u.code} value={u.code}>
                        {u.code !== "Unid" && !canVariantsBulk
                          ? `${u.label} (Pro)`
                          : u.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowDecimalQty}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      if (!canVariantsBulk && checked) {
                        requestUpgrade("PRODUCT_VARIANTS_BULK", "productos");
                        return;
                      }
                      setAllowDecimalQty(checked);
                    }}
                  />
                  <span>Permite cantidades decimales (venta a granel)</span>
                  {!canVariantsBulk && <LockChip plan="Pro" />}
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasVariants}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      if (!canVariantsBulk && checked) {
                        requestUpgrade("PRODUCT_VARIANTS_BULK", "productos");
                        return;
                      }
                      setHasVariants(checked);
                      if (checked && variants.length === 0) {
                        setVariants([
                          {
                            size: "M",
                            color: "Negro",
                            sku: `${sku || "VAR"}-M-NEG`,
                            barcode: "",
                            priceOverride: "",
                            stock: "5",
                            minStock: "2",
                          },
                        ]);
                      }
                    }}
                  />
                  <span>Tiene variantes (Tallas / Colores para tienda de ropa)</span>
                  {!canVariantsBulk && <LockChip plan="Pro" />}
                </label>
              </div>

              {!hasVariants ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Stock actual
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={stock}
                      onChange={(e) => setStock(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Stock mínimo (alerta)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={minStock}
                      onChange={(e) => setMinStock(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-900">
                      Variantes por Talla y Color
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setVariants((prev) => [
                          ...prev,
                          {
                            size: "L",
                            color: "Blanco",
                            sku: `${sku || "VAR"}-${prev.length + 1}`,
                            barcode: "",
                            priceOverride: "",
                            stock: "5",
                            minStock: "2",
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Agregar variante</span>
                    </button>
                  </div>

                  {variants.map((v, idx) => (
                    <div
                      key={idx}
                      className="grid gap-2 rounded-xl bg-white p-2.5 border border-indigo-100 sm:grid-cols-6"
                    >
                      <input
                        type="text"
                        required
                        placeholder="Talla"
                        value={v.size}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, size: e.target.value } : row
                            )
                          )
                        }
                        className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Color"
                        value={v.color}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, color: e.target.value } : row
                            )
                          )
                        }
                        className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        required
                        placeholder="SKU"
                        value={v.sku}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, sku: e.target.value } : row
                            )
                          )
                        }
                        className="rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Barras"
                        value={v.barcode}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, barcode: e.target.value } : row
                            )
                          )
                        }
                        className="rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs"
                      />
                      <input
                        type="number"
                        min="0"
                        placeholder="Stock"
                        value={v.stock}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, stock: e.target.value } : row
                            )
                          )
                        }
                        className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-bold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setVariants((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="rounded-lg border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        Quitar
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {error && (
                <div className="rounded-xl bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Guardar Producto</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
