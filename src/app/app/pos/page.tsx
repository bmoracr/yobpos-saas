"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  Scale,
  Shirt,
  Landmark,
  Loader2,
  CreditCard,
  Banknote,
  Smartphone,
  ArrowRightLeft,
  X,
  CheckCircle2,
  Barcode,
  Monitor,
  Wifi,
  WifiOff,
  RefreshCw,
  BookUser,
  ShieldAlert,
} from "lucide-react";
import { formatCRC, formatUSD, round2 } from "@/lib/format";
import { calculateLineAmounts } from "@/lib/hacienda";
import { ID_TYPES_CR, PAYMENT_METHODS_CR } from "@/lib/constants";
import { ReceiptModal } from "@/components/ReceiptModal";
import { StoreBadge } from "@/components/StoreBadge";
import { LockChip, usePlanGate } from "@/components/PlanGateProvider";
import { canRole } from "@/lib/rbac";
import type {
  CategoryDTO,
  ProductDTO,
  ProductVariantDTO,
  SaleDTO,
  TenantDTO,
} from "@/types/pos";

interface CartLine {
  key: string;
  productId: string;
  variantId: string | null;
  name: string;
  variantLabel: string;
  unitOfMeasure: string;
  allowDecimalQty: boolean;
  unitPrice: number;
  ivaRate: number;
  quantity: number;
  discount: number;
}

interface PaymentLine {
  id: string;
  methodCode: "01" | "02" | "04" | "06" | "99";
  receivedCurrency: "CRC" | "USD";
  receivedAmount: string;
  reference: string;
}

export default function PosPage() {
  const { hasFeature, requestUpgrade, userRole } = usePlanGate();
  const canOpenShift = canRole(userRole, "CASH_REGISTER_OPEN");
  const canMixedCurrency = hasFeature("MIXED_MULTI_CURRENCY");
  const canCustomerView = hasFeature("CUSTOMER_EXPERIENCE");
  const canCreditLayaway = hasFeature("CREDIT_LAYAWAY");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [tenant, setTenant] = useState<TenantDTO | null>(null);
  const [hasOpenShift, setHasOpenShift] = useState(false);

  // Abrir caja rápida desde POS
  const [openingFloat, setOpeningFloat] = useState("50000");
  const [openingShiftLoading, setOpeningShiftLoading] = useState(false);

  // Filtros catálogo
  const [query, setQuery] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");

  // Carrito
  const [cart, setCart] = useState<CartLine[]>([]);
  const [docType, setDocType] = useState<"TE" | "FE">("TE");
  const [customerName, setCustomerName] = useState("");
  const [customerIdType, setCustomerIdType] = useState("01");
  const [customerTaxId, setCustomerTaxId] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");

  // Modales auxiliares
  const [variantModalProduct, setVariantModalProduct] = useState<ProductDTO | null>(null);
  const [weightModalProduct, setWeightModalProduct] = useState<ProductDTO | null>(null);
  const [weightInput, setWeightInput] = useState("0.5");

  // Modal de cobro
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [customerDisplay, setCustomerDisplay] = useState(false);
  const [payments, setPayments] = useState<PaymentLine[]>([]);
  const [submittingSale, setSubmittingSale] = useState(false);
  const [posError, setPosError] = useState("");

  // Ticket completado
  const [completedSale, setCompletedSale] = useState<SaleDTO | null>(null);

  // Modo sin internet (Offline-first) y cola de ventas
  const [isOnline, setIsOnline] = useState(true);
  const [offlineQueueCount, setOfflineQueueCount] = useState(0);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [offlineNotice, setOfflineNotice] = useState("");

  // Autocompletado Hacienda CR
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupNotice, setLookupNotice] = useState("");

  // Envío rápido de carrito a Fiado / Apartado
  const [creditModalOpen, setCreditModalOpen] = useState(false);
  const [creditCustomers, setCreditCustomers] = useState<
    Array<{
      id: string;
      name: string;
      creditLimit: number;
      availableCredit?: number;
      creditEnabled?: boolean;
      creditSuspendedReason?: string;
    }>
  >([]);
  const [creditCustomerId, setCreditCustomerId] = useState("");
  const [creditType, setCreditType] = useState<"FIADO" | "APARTADO">("FIADO");
  const [creditInitial, setCreditInitial] = useState("0");
  const [creditDueDate, setCreditDueDate] = useState("");
  const [creditSaving, setCreditSaving] = useState(false);
  const [creditError, setCreditError] = useState("");

  const loadPosData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, catRes, cashRes, setRes] = await Promise.all([
        fetch("/api/products"),
        fetch("/api/categories"),
        fetch("/api/cash-register"),
        fetch("/api/settings"),
      ]);
      const [prodData, catData, cashData, setData] = await Promise.all([
        prodRes.json(),
        catRes.json(),
        cashRes.json(),
        setRes.json(),
      ]);
      const nextProducts = prodData.products || [];
      const nextCategories = catData.categories || [];
      const nextTenant = setData.tenant || null;
      setProducts(nextProducts);
      setCategories(nextCategories);
      setHasOpenShift(Boolean(cashData.activeShift));
      setTenant(nextTenant);
      try {
        localStorage.setItem(
          "yobpos_pos_cache",
          JSON.stringify({
            products: nextProducts,
            categories: nextCategories,
            tenant: nextTenant,
            cachedAt: new Date().toISOString(),
          })
        );
      } catch {
        // ignore quota errors
      }
    } catch {
      try {
        const raw = localStorage.getItem("yobpos_pos_cache");
        if (raw) {
          const cached = JSON.parse(raw);
          setProducts(cached.products || []);
          setCategories(cached.categories || []);
          setTenant(cached.tenant || null);
          setOfflineNotice("Mostrando catálogo local en caché (sin conexión).");
        } else {
          setPosError("No se pudieron cargar los datos de caja.");
        }
      } catch {
        setPosError("No se pudieron cargar los datos de caja.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const syncOfflineQueue = useCallback(async () => {
    try {
      const raw = localStorage.getItem("yobpos_offline_sales_queue");
      const queue = raw ? (JSON.parse(raw) as Array<{ id: string; payload: unknown }>) : [];
      if (queue.length === 0) {
        setOfflineQueueCount(0);
        return;
      }
      setSyncingOffline(true);
      const remaining: Array<{ id: string; payload: unknown }> = [];
      let synced = 0;
      for (const entry of queue) {
        try {
          const res = await fetch("/api/sales", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(entry.payload),
          });
          if (res.ok) synced += 1;
          else remaining.push(entry);
        } catch {
          remaining.push(entry);
        }
      }
      localStorage.setItem("yobpos_offline_sales_queue", JSON.stringify(remaining));
      setOfflineQueueCount(remaining.length);
      if (synced > 0) {
        setOfflineNotice(`${synced} venta(s) offline sincronizada(s) correctamente.`);
        await loadPosData();
      }
    } finally {
      setSyncingOffline(false);
    }
  }, [loadPosData]);

  useEffect(() => {
    loadPosData();
    if (typeof window !== "undefined") {
      setIsOnline(navigator.onLine);
      try {
        const raw = localStorage.getItem("yobpos_offline_sales_queue");
        const arr = raw ? JSON.parse(raw) : [];
        setOfflineQueueCount(Array.isArray(arr) ? arr.length : 0);
      } catch {
        setOfflineQueueCount(0);
      }
      const onOnline = () => {
        setIsOnline(true);
        void syncOfflineQueue();
      };
      const onOffline = () => setIsOnline(false);
      window.addEventListener("online", onOnline);
      window.addEventListener("offline", onOffline);
      return () => {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("offline", onOffline);
      };
    }
  }, [loadPosData, syncOfflineQueue]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategoryId && p.categoryId !== selectedCategoryId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.variants.some(
          (v) =>
            v.barcode.toLowerCase().includes(q) ||
            v.sku.toLowerCase().includes(q)
        )
      );
    });
  }, [products, query, selectedCategoryId]);

  const cartSummary = useMemo(() => {
    let subtotalNet = 0;
    let discountTotal = 0;
    let taxTotal = 0;
    let total = 0;
    const taxByRate: Record<number, number> = {};

    for (const line of cart) {
      const calc = calculateLineAmounts(
        line.unitPrice,
        line.quantity,
        line.discount,
        line.ivaRate
      );
      subtotalNet = round2(subtotalNet + calc.netAmount);
      discountTotal = round2(discountTotal + line.discount);
      taxTotal = round2(taxTotal + calc.taxAmount);
      total = round2(total + calc.lineTotal);
      taxByRate[line.ivaRate] = round2((taxByRate[line.ivaRate] || 0) + calc.taxAmount);
    }

    return { subtotalNet, discountTotal, taxTotal, total, taxByRate };
  }, [cart]);

  const addLineToCart = useCallback(
    (product: ProductDTO, variant: ProductVariantDTO | null, qty: number) => {
      const key = variant ? `${product.id}:${variant.id}` : product.id;
      const unitPrice =
        variant && variant.priceOverride && variant.priceOverride > 0
          ? variant.priceOverride
          : product.price;
      const variantLabel = variant ? `${variant.size} / ${variant.color}` : "";

      setCart((prev) => {
        const existing = prev.find((l) => l.key === key);
        if (existing) {
          return prev.map((l) =>
            l.key === key
              ? {
                  ...l,
                  quantity: product.allowDecimalQty
                    ? Math.round((l.quantity + qty) * 1000) / 1000
                    : l.quantity + qty,
                }
              : l
          );
        }
        return [
          ...prev,
          {
            key,
            productId: product.id,
            variantId: variant ? variant.id : null,
            name: product.name,
            variantLabel,
            unitOfMeasure: product.unitOfMeasure,
            allowDecimalQty: product.allowDecimalQty,
            unitPrice,
            ivaRate: product.ivaRate,
            quantity: qty,
            discount: 0,
          },
        ];
      });
    },
    []
  );

  function handleProductClick(product: ProductDTO) {
    setPosError("");
    if (product.hasVariants) {
      setVariantModalProduct(product);
      return;
    }
    if (product.allowDecimalQty) {
      setWeightInput("0.5");
      setWeightModalProduct(product);
      return;
    }
    addLineToCart(product, null, 1);
  }

  function handleBarcodeEnter(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const raw = query.trim().toLowerCase();
    if (!raw) return;

    // 1. Coincidencia exacta en variante
    for (const p of products) {
      const exactVar = p.variants.find(
        (v) => v.barcode.toLowerCase() === raw || v.sku.toLowerCase() === raw
      );
      if (exactVar) {
        addLineToCart(p, exactVar, 1);
        setQuery("");
        return;
      }
    }

    // 2. Coincidencia exacta en producto
    const exactProd = products.find(
      (p) => p.barcode.toLowerCase() === raw || p.sku.toLowerCase() === raw
    );
    if (exactProd) {
      setQuery("");
      handleProductClick(exactProd);
      return;
    }

    // 3. Si hay un único resultado visible
    if (filteredProducts.length === 1) {
      const single = filteredProducts[0];
      setQuery("");
      handleProductClick(single);
    }
  }

  const openCheckoutModal = useCallback(() => {
    setPosError("");
    if (!hasOpenShift) {
      setPosError("Debe abrir la caja antes de realizar cobros.");
      return;
    }
    if (cart.length === 0) {
      setPosError("Agregue al menos un producto al carrito.");
      return;
    }
    if (docType === "FE") {
      if (customerName.trim().length < 2 || customerTaxId.replace(/\D/g, "").length < 9) {
        setPosError(
          "Para Factura Electrónica ingrese el nombre y cédula del cliente (9+ dígitos)."
        );
        return;
      }
    }
    setCustomerDisplay(false);
    setPayments([
      {
        id: "pay-1",
        methodCode: "01",
        receivedCurrency: "CRC",
        receivedAmount: String(cartSummary.total),
        reference: "",
      },
    ]);
    setCheckoutOpen(true);
  }, [cart.length, cartSummary.total, customerName, customerTaxId, docType, hasOpenShift]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "F9" && !checkoutOpen) {
        e.preventDefault();
        openCheckoutModal();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [checkoutOpen, openCheckoutModal]);

  const exchangeRate = tenant?.usdExchangeRate || 515;

  const paymentSummary = useMemo(() => {
    let tenderedCrc = 0;
    for (const p of payments) {
      const num = parseFloat(p.receivedAmount) || 0;
      const crc = p.receivedCurrency === "USD" ? round2(num * exchangeRate) : round2(num);
      tenderedCrc = round2(tenderedCrc + crc);
    }
    const pendingCrc = round2(Math.max(0, cartSummary.total - tenderedCrc));
    const changeCrc = round2(Math.max(0, tenderedCrc - cartSummary.total));
    return { tenderedCrc, pendingCrc, changeCrc };
  }, [payments, exchangeRate, cartSummary.total]);

  async function handleQuickOpenShift(e: React.FormEvent) {
    e.preventDefault();
    setOpeningShiftLoading(true);
    setPosError("");
    try {
      const res = await fetch("/api/cash-register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          openingAmount: parseFloat(openingFloat) || 0,
          notes: "Apertura rápida desde POS",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPosError(data.error || "No se pudo abrir la caja.");
      } else {
        setHasOpenShift(true);
        searchInputRef.current?.focus();
      }
    } catch {
      setPosError("Error de red al abrir la caja.");
    } finally {
      setOpeningShiftLoading(false);
    }
  }

  async function handleConfirmSale() {
    setPosError("");
    setSubmittingSale(true);
    try {
      const formattedPayments = payments
        .map((p) => ({
          methodCode: p.methodCode,
          receivedCurrency: p.receivedCurrency,
          receivedAmount: parseFloat(p.receivedAmount) || 0,
          reference: p.reference.trim() || null,
        }))
        .filter((p) => p.receivedAmount > 0);

      const payload = {
        docType,
        customer:
          docType === "FE"
            ? {
                name: customerName.trim(),
                idType: customerIdType,
                taxId: customerTaxId.trim(),
                email: customerEmail.trim(),
              }
            : { name: "Cliente Contado" },
        items: cart.map((line) => ({
          productId: line.productId,
          variantId: line.variantId,
          quantity: line.quantity,
          discount: line.discount,
        })),
        payments: formattedPayments,
      };

      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setPosError(data.error || "No se pudo registrar la venta.");
        setSubmittingSale(false);
        return;
      }

      setCheckoutOpen(false);
      setCart([]);
      setDocType("TE");
      setCustomerName("");
      setCustomerTaxId("");
      setCustomerEmail("");
      setLookupNotice("");
      setCompletedSale(data.sale);
      await loadPosData();
      searchInputRef.current?.focus();
    } catch {
      // Guardar venta en cola local sin internet para no detener el mostrador
      try {
        const raw = localStorage.getItem("yobpos_offline_sales_queue");
        const queue = raw ? JSON.parse(raw) : [];
        const offlinePayload = {
          docType,
          customer:
            docType === "FE"
              ? {
                  name: customerName.trim(),
                  idType: customerIdType,
                  taxId: customerTaxId.trim(),
                  email: customerEmail.trim(),
                }
              : { name: "Cliente Contado" },
          items: cart.map((line) => ({
            productId: line.productId,
            variantId: line.variantId,
            quantity: line.quantity,
            discount: line.discount,
          })),
          payments: payments
            .map((p) => ({
              methodCode: p.methodCode,
              receivedCurrency: p.receivedCurrency,
              receivedAmount: parseFloat(p.receivedAmount) || 0,
              reference: p.reference.trim() || null,
            }))
            .filter((p) => p.receivedAmount > 0),
        };
        queue.push({
          id: `offline-${Date.now()}`,
          createdAt: new Date().toISOString(),
          payload: offlinePayload,
        });
        localStorage.setItem("yobpos_offline_sales_queue", JSON.stringify(queue));
        setOfflineQueueCount(queue.length);
        setOfflineNotice(
          "Sin internet: venta guardada en cola local. Se emitirá automáticamente al reconectar."
        );
        setCheckoutOpen(false);
        setCart([]);
      } catch {
        setPosError("Error de conexión al procesar el cobro.");
      }
    } finally {
      setSubmittingSale(false);
    }
  }

  async function handleLookupHaciendaPos() {
    setLookupNotice("");
    const digits = customerTaxId.replace(/\D/g, "");
    if (digits.length < 9) {
      setLookupNotice("Ingrese 9+ dígitos para buscar en Hacienda.");
      return;
    }
    setLookupLoading(true);
    try {
      const res = await fetch(`/api/hacienda/lookup?cedula=${encodeURIComponent(digits)}`);
      const json = await res.json();
      if (json.found && json.name) {
        setCustomerName(json.name);
        if (json.idType) setCustomerIdType(json.idType);
        setLookupNotice("Completado desde Hacienda CR.");
      } else {
        setLookupNotice(json.message || "No encontrado.");
      }
    } catch {
      setLookupNotice("Sin conexión con Hacienda.");
    } finally {
      setLookupLoading(false);
    }
  }

  async function openQuickCreditModal() {
    if (!canCreditLayaway) {
      requestUpgrade("CREDIT_LAYAWAY", "pos");
      return;
    }
    setCreditError("");
    setCreditInitial("0");
    setCreditType("FIADO");
    setCreditModalOpen(true);
    try {
      const res = await fetch("/api/customers");
      const json = await res.json();
      const rows = json.customers || [];
      setCreditCustomers(rows);
      setCreditCustomerId(rows[0]?.id || "");
    } catch {
      setCreditError("No se pudo cargar el directorio de clientes.");
    }
  }

  async function handleConfirmQuickCredit(e: React.FormEvent) {
    e.preventDefault();
    if (!creditCustomerId) {
      setCreditError("Selecciona un cliente.");
      return;
    }
    setCreditSaving(true);
    setCreditError("");
    try {
      const res = await fetch("/api/credit-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: creditCustomerId,
          type: creditType,
          totalAmount: cartSummary.total,
          initialPayment: parseFloat(creditInitial) || 0,
          dueDate: creditDueDate || null,
          items: cart.map((l) => ({
            productId: l.productId,
            variantId: l.variantId,
            name: l.name,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCreditError(json.error || "No se pudo registrar.");
        return;
      }
      setCreditModalOpen(false);
      setCheckoutOpen(false);
      setCart([]);
      setOfflineNotice(
        `${creditType === "FIADO" ? "Fiado" : "Apartado"} registrado correctamente por ${formatCRC(cartSummary.total)}.`
      );
      await loadPosData();
    } finally {
      setCreditSaving(false);
    }
  }

  if (loading && !tenant) {
    return (
      <div className="flex h-[70vh] items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        <span>Cargando terminal de punto de venta...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {(!isOnline || offlineQueueCount > 0 || offlineNotice) && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs font-semibold ${
            !isOnline || offlineQueueCount > 0
              ? "border-amber-300 bg-amber-50 text-amber-900"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {isOnline ? (
              <Wifi className="h-4 w-4 text-emerald-600" />
            ) : (
              <WifiOff className="h-4 w-4 text-amber-600" />
            )}
            <span>
              {!isOnline
                ? "Modo sin internet activo: puedes seguir cobrando y las ventas se guardan en cola local."
                : offlineQueueCount > 0
                  ? `${offlineQueueCount} venta(s) pendiente(s) de sincronizar.`
                  : offlineNotice}
            </span>
          </div>
          {isOnline && offlineQueueCount > 0 && (
            <button
              type="button"
              disabled={syncingOffline}
              onClick={() => void syncOfflineQueue()}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-amber-700 cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${syncingOffline ? "animate-spin" : ""}`} />
              <span>Sincronizar ahora</span>
            </button>
          )}
        </div>
      )}

      {!hasOpenShift && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-amber-100 p-2 text-amber-700">
                <Landmark className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-amber-900">
                  No tienes una caja abierta asignada
                </h2>
                <p className="text-xs text-amber-800">
                  {canOpenShift
                    ? "Puedes abrir tu propia caja aquí o asignar cajas independientes al equipo desde Cajas y Cortes."
                    : "Tu usuario no tiene una caja abierta actualmente. Solicita a un Supervisor o Administrador que abra tu caja."}
                </p>
              </div>
            </div>
            {canOpenShift ? (
              <form onSubmit={handleQuickOpenShift} className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  step="100"
                  value={openingFloat}
                  onChange={(e) => setOpeningFloat(e.target.value)}
                  className="w-32 rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:outline-none"
                  placeholder="50000"
                />
                <button
                  type="submit"
                  disabled={openingShiftLoading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60 cursor-pointer"
                >
                  {openingShiftLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Abrir Caja</span>
                </button>
              </form>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white/80 px-3 py-2 text-xs font-bold text-amber-900">
                <ShieldAlert className="h-4 w-4" />
                <span>Requiere Supervisor</span>
              </span>
            )}
          </div>
        </div>
      )}

      {posError && !checkoutOpen && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
          {posError}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Catálogo y Escáner (Izquierda) */}
        <div className="space-y-4 lg:col-span-7 xl:col-span-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="relative">
              <Barcode className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-emerald-600" />
              <input
                ref={searchInputRef}
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleBarcodeEnter}
                placeholder="Escanear código de barras o buscar producto / SKU (Enter para agregar)..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3 pl-11 pr-10 text-sm font-medium focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategoryId("")}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  selectedCategoryId === ""
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                Todos ({products.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    selectedCategoryId === cat.id
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {/* Grid de productos */}
          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              No hay productos que coincidan con tu búsqueda.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((product) => {
                const isLow = product.hasVariants
                  ? product.variants.some((v) => v.stock <= v.minStock)
                  : product.stock <= product.minStock;
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => handleProductClick(product)}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-emerald-500 hover:shadow-md cursor-pointer"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {product.category?.name || "General"}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            product.ivaRate === 1
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-sky-50 text-sky-700"
                          }`}
                        >
                          IVA {product.ivaRate}%
                        </span>
                      </div>

                      <h3 className="mt-2 line-clamp-2 text-sm font-bold text-slate-900 group-hover:text-emerald-700">
                        {product.name}
                      </h3>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {product.barcode || product.sku}
                      </p>
                    </div>

                    <div className="mt-4 flex items-end justify-between border-t border-slate-100 pt-3">
                      <div>
                        <p className="text-lg font-extrabold text-slate-900">
                          {formatCRC(product.price)}
                        </p>
                        {product.allowDecimalQty && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                            <Scale className="h-3 w-3" /> por {product.unitOfMeasure}
                          </span>
                        )}
                      </div>

                      <div className="text-right">
                        {product.hasVariants ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700">
                            <Shirt className="h-3 w-3" />
                            {product.variants.length} opciones
                          </span>
                        ) : (
                          <span
                            className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                              product.stock <= 0
                                ? "bg-red-50 text-red-700"
                                : isLow
                                  ? "bg-amber-50 text-amber-700"
                                  : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            Stock: {product.stock} {product.unitOfMeasure}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Carrito y Comprobante (Derecha) */}
        <div className="lg:col-span-5 xl:col-span-4">
          <div className="sticky top-16 flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Ticket de Venta ({cart.length})
                </h2>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                >
                  Vaciar
                </button>
              )}
            </div>

            {/* Selector Tiquete / Factura */}
            <div className="border-b border-slate-100 p-3">
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setDocType("TE")}
                  className={`rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
                    docType === "TE"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Tiquete Electrónico
                </button>
                <button
                  type="button"
                  onClick={() => setDocType("FE")}
                  className={`rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
                    docType === "FE"
                      ? "bg-white text-emerald-700 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Factura Electrónica
                </button>
              </div>

              {docType === "FE" && (
                <div className="mt-3 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                  <p className="text-[11px] font-bold uppercase text-emerald-800">
                    Datos Receptor Hacienda v4.4
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={customerIdType}
                      onChange={(e) => setCustomerIdType(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      {ID_TYPES_CR.map((t) => (
                        <option key={t.code} value={t.code}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={customerTaxId}
                        onChange={(e) => setCustomerTaxId(e.target.value)}
                        placeholder="Cédula *"
                        className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={lookupLoading}
                        onClick={handleLookupHaciendaPos}
                        title="Autocompletar nombre desde Hacienda CR"
                        className="rounded-lg bg-emerald-700 px-2 py-1.5 text-[10px] font-bold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        {lookupLoading ? "..." : "CR"}
                      </button>
                    </div>
                  </div>
                  {lookupNotice && (
                    <p className="text-[10px] font-semibold text-sky-800">{lookupNotice}</p>
                  )}
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Nombre completo o Razón Social *"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="Correo para envío XML/PDF (opcional)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}
            </div>

            {/* Líneas del carrito */}
            <div className="max-h-[38vh] divide-y divide-slate-100 overflow-y-auto px-4">
              {cart.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  <Search className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                  Haz clic en un producto o escanea su código de barras para comenzar.
                </div>
              ) : (
                cart.map((line) => {
                  const calc = calculateLineAmounts(
                    line.unitPrice,
                    line.quantity,
                    line.discount,
                    line.ivaRate
                  );
                  return (
                    <div key={line.key} className="py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-slate-900">
                            {line.name}
                          </p>
                          {line.variantLabel && (
                            <p className="text-[11px] font-medium text-indigo-700">
                              {line.variantLabel}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-500">
                            {formatCRC(line.unitPrice)} / {line.unitOfMeasure} · IVA {line.ivaRate}%
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) => prev.filter((l) => l.key !== line.key))
                          }
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev
                                  .map((l) =>
                                    l.key === line.key
                                      ? {
                                          ...l,
                                          quantity: l.allowDecimalQty
                                            ? Math.round((l.quantity - 0.25) * 1000) / 1000
                                            : l.quantity - 1,
                                        }
                                      : l
                                  )
                                  .filter((l) => l.quantity > 0)
                              )
                            }
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Minus className="h-3 w-3" />
                          </button>

                          <input
                            type="number"
                            min={line.allowDecimalQty ? "0.05" : "1"}
                            step={line.allowDecimalQty ? "0.05" : "1"}
                            value={line.quantity}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              if (!Number.isFinite(val) || val <= 0) return;
                              setCart((prev) =>
                                prev.map((l) =>
                                  l.key === line.key ? { ...l, quantity: val } : l
                                )
                              );
                            }}
                            className="w-14 rounded-lg border border-slate-200 py-1 text-center text-xs font-bold"
                          />

                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((l) =>
                                  l.key === line.key
                                    ? {
                                        ...l,
                                        quantity: l.allowDecimalQty
                                          ? Math.round((l.quantity + 0.25) * 1000) / 1000
                                          : l.quantity + 1,
                                      }
                                    : l
                                )
                              )
                            }
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <p className="text-sm font-extrabold text-slate-900">
                          {formatCRC(calc.lineTotal)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Totales */}
            <div className="border-t border-slate-200 bg-slate-50/70 p-4 space-y-2 rounded-b-2xl">
              <div className="flex justify-between text-xs text-slate-600">
                <span>Subtotal Neto</span>
                <span>{formatCRC(cartSummary.subtotalNet)}</span>
              </div>
              {Object.entries(cartSummary.taxByRate).map(([rate, amt]) => (
                <div key={rate} className="flex justify-between text-xs text-slate-600">
                  <span>IVA {rate}%</span>
                  <span>{formatCRC(amt)}</span>
                </div>
              ))}
              <div className="flex items-baseline justify-between border-t border-slate-200 pt-2">
                <div>
                  <span className="text-sm font-bold text-slate-900">Total a Cobrar</span>
                  <p className="text-[11px] text-slate-500">
                    ≈ {formatUSD(cartSummary.total / exchangeRate)} (TC ₡{exchangeRate})
                  </p>
                </div>
                <span className="text-2xl font-extrabold text-emerald-700">
                  {formatCRC(cartSummary.total)}
                </span>
              </div>

              <button
                type="button"
                onClick={openCheckoutModal}
                disabled={cart.length === 0 || !hasOpenShift}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Cobrar Venta (F9)</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Selector de Variantes (Ropa) */}
      {variantModalProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {variantModalProduct.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Seleccione la talla y color para agregar al ticket
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVariantModalProduct(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid max-h-72 gap-2 overflow-y-auto">
              {variantModalProduct.variants.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    addLineToCart(variantModalProduct, v, 1);
                    setVariantModalProduct(null);
                  }}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-left transition hover:border-emerald-500 hover:bg-emerald-50/50 cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Talla {v.size} · {v.color}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400">
                      SKU: {v.sku} {v.barcode ? `· ${v.barcode}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-extrabold text-slate-900">
                      {formatCRC(v.priceOverride || variantModalProduct.price)}
                    </p>
                    <span
                      className={`text-[11px] font-semibold ${
                        v.stock <= v.minStock ? "text-amber-700" : "text-emerald-700"
                      }`}
                    >
                      {v.stock} disponibles
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal Peso / Granel */}
      {weightModalProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {weightModalProduct.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Precio: {formatCRC(weightModalProduct.price)} / {weightModalProduct.unitOfMeasure}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWeightModalProduct(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-4 gap-2">
                {["0.25", "0.5", "1", "2"].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setWeightInput(preset)}
                    className={`rounded-xl border py-2 text-xs font-bold cursor-pointer ${
                      weightInput === preset
                        ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {preset} {weightModalProduct.unitOfMeasure}
                  </button>
                ))}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Cantidad exacta ({weightModalProduct.unitOfMeasure})
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  autoFocus
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-lg font-bold text-slate-900"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
                <span className="text-xs text-slate-600">Total estimado</span>
                <span className="text-base font-extrabold text-emerald-700">
                  {formatCRC((parseFloat(weightInput) || 0) * weightModalProduct.price)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  const qty = parseFloat(weightInput);
                  if (!Number.isFinite(qty) || qty <= 0) return;
                  addLineToCart(weightModalProduct, null, qty);
                  setWeightModalProduct(null);
                }}
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 cursor-pointer"
              >
                Agregar al Ticket
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Cobro (Single o Pago Mixto + Vista Cliente) */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {customerDisplay ? "Pantalla para Cliente" : "Finalizar Cobro"}
                </h3>
                <p className="text-xs text-slate-500">
                  {docType === "FE"
                    ? `Factura Electrónica para ${customerName}`
                    : "Tiquete Electrónico · Consumidor Final"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!canCustomerView && !customerDisplay) {
                      requestUpgrade("CUSTOMER_EXPERIENCE", "pos");
                      return;
                    }
                    setCustomerDisplay((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    customerDisplay
                      ? "bg-slate-900 text-white"
                      : !canCustomerView
                      ? "border border-amber-200 bg-amber-50/80 text-slate-700 hover:bg-amber-50"
                      : "border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" />
                  <span>{customerDisplay ? "Controles de Caja" : "Vista Cliente"}</span>
                  {!canCustomerView && !customerDisplay && <LockChip plan="Pro" />}
                </button>
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {customerDisplay && tenant ? (
              <div className="flex-1 overflow-y-auto bg-slate-50 p-6">
                <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-md">
                  <div
                    className="h-3 w-full"
                    style={{ backgroundColor: tenant.brandColor || "#059669" }}
                  />
                  <div className="p-6 text-center space-y-5">
                    <div className="flex flex-col items-center gap-2">
                      <StoreBadge
                        name={tenant.name}
                        brandColor={tenant.brandColor}
                        logoInitials={tenant.logoInitials}
                        logoUrl={tenant.logoUrl}
                        size="lg"
                      />
                      <h4 className="text-lg font-extrabold text-slate-900">
                        {tenant.name}
                      </h4>
                      <p className="text-xs text-slate-500">
                        ¡Gracias por su compra! Verifique el detalle de su pago:
                      </p>
                    </div>

                    <div className="rounded-2xl bg-slate-900 p-5 text-white">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Total a Pagar
                      </p>
                      <p className="mt-1 text-4xl font-extrabold tracking-tight">
                        {formatCRC(cartSummary.total)}
                      </p>
                      <p className="mt-1 text-xs text-slate-300">
                        Equivalente: {formatUSD(cartSummary.total / exchangeRate)}
                      </p>
                    </div>

                    {(() => {
                      const sinpeAmount = round2(
                        payments
                          .filter((p) => p.methodCode === "06")
                          .reduce((acc, p) => acc + (parseFloat(p.receivedAmount) || 0), 0)
                      );
                      if (sinpeAmount > 0 && tenant.sinpePhone) {
                        return (
                          <div className="rounded-2xl border-2 border-sky-300 bg-sky-50 p-4 space-y-1">
                            <p className="text-xs font-bold uppercase tracking-wider text-sky-800">
                              Pago con SINPE Móvil
                            </p>
                            <p className="font-mono text-2xl font-extrabold text-sky-950">
                              {tenant.sinpePhone}
                            </p>
                            <p className="text-xs font-semibold text-sky-900">
                              Monto a transferir: {formatCRC(sinpeAmount)}
                            </p>
                          </div>
                        );
                      }
                      return null;
                    })()}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                        <p className="text-[11px] font-semibold uppercase text-slate-500">
                          Monto Recibido
                        </p>
                        <p className="mt-1 text-xl font-extrabold text-slate-900">
                          {formatCRC(paymentSummary.tenderedCrc)}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5">
                        <p className="text-[11px] font-semibold uppercase text-emerald-700">
                          Su Vuelto
                        </p>
                        <p className="mt-1 text-xl font-extrabold text-emerald-700">
                          {formatCRC(paymentSummary.changeCrc)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setCustomerDisplay(false)}
                      className="text-xs font-bold text-slate-600 underline hover:text-slate-900 cursor-pointer"
                    >
                      Volver a controles de caja
                    </button>
                  </div>
                </div>
              </div>
            ) : (
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {tenant?.sinpePhone && (
                <div className="flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-900">
                  <span>Número SINPE Móvil del comercio:</span>
                  <strong className="font-mono text-sm">{tenant.sinpePhone}</strong>
                </div>
              )}

              <div className="space-y-3">
                {payments.map((pay, idx) => (
                  <div
                    key={pay.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Medio de Pago #{idx + 1}
                      </span>
                      {payments.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPayments((prev) => prev.filter((p) => p.id !== pay.id))
                          }
                          className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                        >
                          Quitar
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {PAYMENT_METHODS_CR.slice(0, 4).map((m) => {
                        const active = pay.methodCode === m.code;
                        const Icon =
                          m.code === "01"
                            ? Banknote
                            : m.code === "06"
                              ? Smartphone
                              : m.code === "02"
                                ? CreditCard
                                : ArrowRightLeft;
                        return (
                          <button
                            key={m.code}
                            type="button"
                            onClick={() =>
                              setPayments((prev) =>
                                prev.map((item) =>
                                  item.id === pay.id
                                    ? {
                                        ...item,
                                        methodCode: m.code,
                                        receivedCurrency:
                                          m.code === "01" ? item.receivedCurrency : "CRC",
                                      }
                                    : item
                                )
                              )
                            }
                            className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 px-2 text-xs font-bold transition cursor-pointer ${
                              active
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            <span>{m.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <label className="block text-[11px] font-semibold text-slate-600">
                            Monto recibido ({pay.receivedCurrency})
                          </label>
                          {pay.methodCode === "01" && !canMixedCurrency && (
                            <button
                              type="button"
                              onClick={() =>
                                requestUpgrade("MIXED_MULTI_CURRENCY", "pos")
                              }
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 hover:underline cursor-pointer"
                            >
                              <span>$ USD</span>
                              <LockChip plan="Pro" />
                            </button>
                          )}
                        </div>
                        <div className="flex gap-1.5">
                          {pay.methodCode === "01" && (
                            <select
                              value={pay.receivedCurrency}
                              onChange={(e) => {
                                const curr = e.target.value as "CRC" | "USD";
                                if (curr === "USD" && !canMixedCurrency) {
                                  requestUpgrade("MIXED_MULTI_CURRENCY", "pos");
                                  return;
                                }
                                setPayments((prev) =>
                                  prev.map((item) =>
                                    item.id === pay.id
                                      ? { ...item, receivedCurrency: curr }
                                      : item
                                  )
                                );
                              }}
                              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
                            >
                              <option value="CRC">₡ CRC</option>
                              <option value="USD">
                                {canMixedCurrency ? "$ USD" : "$ USD (Pro)"}
                              </option>
                            </select>
                          )}
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={pay.receivedAmount}
                            onChange={(e) =>
                              setPayments((prev) =>
                                prev.map((item) =>
                                  item.id === pay.id
                                    ? { ...item, receivedAmount: e.target.value }
                                    : item
                                )
                              )
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-extrabold text-slate-900"
                          />
                        </div>
                      </div>

                      {pay.methodCode !== "01" && (
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Comprobante / Autorización
                          </label>
                          <input
                            type="text"
                            value={pay.reference}
                            onChange={(e) =>
                              setPayments((prev) =>
                                prev.map((item) =>
                                  item.id === pay.id
                                    ? { ...item, reference: e.target.value }
                                    : item
                                )
                              )
                            }
                            placeholder={
                              pay.methodCode === "06" ? "Ej: SINPE-123456" : "Ej: Voucher / Ref"
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                          />
                          {pay.methodCode === "06" && (
                            <p className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-amber-800">
                              <ShieldAlert className="h-3 w-3 shrink-0" />
                              <span>Verifica el SMS/banco real antes de entregar el pedido.</span>
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {pay.methodCode === "01" && pay.receivedCurrency === "CRC" && (
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: "Exacto", value: cartSummary.total },
                          { label: "₡2,000", value: 2000 },
                          { label: "₡5,000", value: 5000 },
                          { label: "₡10,000", value: 10000 },
                          { label: "₡20,000", value: 20000 },
                          { label: "₡50,000", value: 50000 },
                        ].map((bill) => (
                          <button
                            key={bill.label}
                            type="button"
                            onClick={() =>
                              setPayments((prev) =>
                                prev.map((item) =>
                                  item.id === pay.id
                                    ? { ...item, receivedAmount: String(bill.value) }
                                    : item
                                )
                              )
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:border-emerald-400 cursor-pointer"
                          >
                            {bill.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    if (!canMixedCurrency) {
                      requestUpgrade("MIXED_MULTI_CURRENCY", "pos");
                      return;
                    }
                    setPayments((prev) => [
                      ...prev,
                      {
                        id: `pay-${Date.now()}`,
                        methodCode: "06",
                        receivedCurrency: "CRC",
                        receivedAmount: String(paymentSummary.pendingCrc),
                        reference: "",
                      },
                    ]);
                  }}
                  className={`inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer ${
                    canMixedCurrency
                      ? "text-emerald-700 hover:underline"
                      : "rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-amber-900 hover:bg-amber-50"
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Agregar otro método (Pago Mixto: Ej. SINPE + Efectivo)</span>
                  {!canMixedCurrency && <LockChip plan="Pro" />}
                </button>
              </div>

              {/* Resumen financiero */}
              <div className="rounded-2xl bg-slate-900 p-4 text-white space-y-1.5">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>Total de la venta</span>
                  <span className="font-bold text-white">{formatCRC(cartSummary.total)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-300">
                  <span>Total recibido (CRC)</span>
                  <span className="font-bold text-white">
                    {formatCRC(paymentSummary.tenderedCrc)}
                  </span>
                </div>
                {paymentSummary.pendingCrc > 0 ? (
                  <div className="flex justify-between border-t border-slate-800 pt-2 text-sm font-bold text-amber-400">
                    <span>Falta por cubrir</span>
                    <span>{formatCRC(paymentSummary.pendingCrc)}</span>
                  </div>
                ) : (
                  <div className="flex justify-between border-t border-slate-800 pt-2 text-base font-extrabold text-emerald-400">
                    <span>Vuelto al cliente</span>
                    <span>{formatCRC(paymentSummary.changeCrc)}</span>
                  </div>
                )}
              </div>

              {posError && (
                <div className="rounded-xl bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700">
                  {posError}
                </div>
              )}
            </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-5 py-4">
              <button
                type="button"
                onClick={openQuickCreditModal}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold cursor-pointer ${
                  canCreditLayaway
                    ? "border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100"
                    : "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
                }`}
              >
                <BookUser className="h-4 w-4" />
                <span>Fiado / Apartado</span>
                {!canCreditLayaway && <LockChip plan="Pro" />}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSale}
                  disabled={submittingSale || paymentSummary.pendingCrc > 0.05}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {submittingSale && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Emitir Comprobante v4.4</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Enviar Carrito a Fiado / Apartado */}
      {creditModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleConfirmQuickCredit}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Enviar a Fiado / Apartado
                </h3>
                <p className="text-xs text-slate-500">
                  Total del carrito: <strong>{formatCRC(cartSummary.total)}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setCreditModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <select
              required
              value={creditCustomerId}
              onChange={(e) => setCreditCustomerId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="">Selecciona un cliente...</option>
              {creditCustomers.map((c) => {
                const suspended = creditType === "FIADO" && c.creditEnabled === false;
                return (
                  <option key={c.id} value={c.id} disabled={suspended}>
                    {c.name} —{" "}
                    {suspended
                      ? "CRÉDITO SUSPENDIDO"
                      : `Disponible: ${formatCRC(c.availableCredit ?? c.creditLimit)}`}
                  </option>
                );
              })}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCreditType("FIADO")}
                className={`rounded-xl border py-2 text-xs font-bold cursor-pointer ${
                  creditType === "FIADO"
                    ? "border-sky-500 bg-sky-50 text-sky-900"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                Fiado (Pulpería)
              </button>
              <button
                type="button"
                onClick={() => setCreditType("APARTADO")}
                className={`rounded-xl border py-2 text-xs font-bold cursor-pointer ${
                  creditType === "APARTADO"
                    ? "border-indigo-500 bg-indigo-50 text-indigo-900"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                Apartado (Ropa)
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={0}
                max={cartSummary.total}
                step="any"
                value={creditInitial}
                onChange={(e) => setCreditInitial(e.target.value)}
                placeholder="Prima / abono inicial ₡"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="date"
                value={creditDueDate}
                onChange={(e) => setCreditDueDate(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            {creditError && (
              <p className="text-xs font-semibold text-red-600">{creditError}</p>
            )}
            <button
              type="submit"
              disabled={creditSaving}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
            >
              {creditSaving ? "Guardando..." : "Confirmar Cuenta"}
            </button>
          </form>
        </div>
      )}

      {/* Modal Ticket / XML Hacienda */}
      {completedSale && tenant && (
        <ReceiptModal
          sale={completedSale}
          tenant={tenant}
          onClose={() => setCompletedSale(null)}
        />
      )}
    </div>
  );
}
