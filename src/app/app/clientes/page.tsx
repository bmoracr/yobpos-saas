"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookUser,
  UserPlus,
  Plus,
  Search,
  MessageCircle,
  Loader2,
  X,
  Wallet,
  CheckCircle2,
  Clock,
  FileText,
  ShieldBan,
  ShieldCheck,
  Edit3,
  Download,
  Trash2,
  Printer,
} from "lucide-react";
import { formatCRC, formatDateCR, formatShortDateCR, round2 } from "@/lib/format";
import { PAYMENT_METHODS_CR } from "@/lib/constants";
import { LockChip, usePlanGate } from "@/components/PlanGateProvider";
import { canRole } from "@/lib/rbac";

interface CustomerRow {
  id: string;
  name: string;
  idType: string;
  taxId: string;
  phone: string;
  email: string;
  creditLimit: number;
  maxBalance: number | null;
  creditEnabled: boolean;
  creditSuspendedReason: string;
  availableCredit: number;
  notes: string;
  openFiadoBalance: number;
  openApartadoBalance: number;
  totalOpenBalance: number;
  overdueBalance: number;
  overdueCount: number;
  openAccountsCount: number;
  totalPaidHistory: number;
}

interface CreditAccountRow {
  id: string;
  type: "FIADO" | "APARTADO";
  status: "OPEN" | "PAID" | "CANCELLED";
  description: string;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  dueDate: string | null;
  createdAt: string;
  customer: {
    id: string;
    name: string;
    phone: string;
    taxId: string;
    creditLimit: number;
    maxBalance: number | null;
    creditEnabled: boolean;
    creditSuspendedReason: string;
  };
  createdBy: string;
  payments: Array<{
    id: string;
    paymentKind?: string;
    amount: number;
    methodLabel: string;
    reference: string;
    note: string;
    createdAt: string;
    user?: { name: string };
    session?: { id: string; registerLabel: string } | null;
  }>;
}

interface CustomerStatement {
  customer: CustomerRow;
  summary: {
    totalCharged: number;
    totalPaid: number;
    openFiadoBalance: number;
    openApartadoBalance: number;
    openBalance: number;
    overdueBalance: number;
    purchasesTotal: number;
    purchasesCount: number;
  };
  creditAccounts: CreditAccountRow[];
  sales: Array<{
    id: string;
    consecutive: string;
    docType: string;
    total: number;
    status: string;
    createdAt: string;
    payments: Array<{ methodLabel: string; amountCrc: number }>;
  }>;
}

interface ProductOption {
  id: string;
  name: string;
  sku: string;
  price: number;
  stock: number;
  unitOfMeasure: string;
}

interface DraftItemLine {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
}

export default function ClientesPage() {
  const { hasFeature, requestUpgrade, userRole } = usePlanGate();
  const canCreditLayaway = hasFeature("CREDIT_LAYAWAY");
  const canAdminCredit = canRole(userRole, "CREDIT_ADMIN");

  const [tab, setTab] = useState<"accounts" | "customers" | "reports">("accounts");
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [accounts, setAccounts] = useState<CreditAccountRow[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [summary, setSummary] = useState({
    openFiadoTotal: 0,
    openApartadoTotal: 0,
    totalCollected: 0,
    customersWithBalance: 0,
    overdueCount: 0,
    overdueTotal: 0,
    dueSoonTotal: 0,
    currentTotal: 0,
  });
  const [sinpePhone, setSinpePhone] = useState("");
  const [storeName, setStoreName] = useState("nuestro comercio");
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState<"" | "FIADO" | "APARTADO">("");
  const [statusFilter, setStatusFilter] = useState<"OPEN" | "PAID" | "">("OPEN");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Modal nuevo cliente
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [cName, setCName] = useState("");
  const [cIdType, setCIdType] = useState<"01" | "02" | "03" | "04">("01");
  const [cTaxId, setCTaxId] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cLimit, setCLimit] = useState("50000");
  const [cMaxBalance, setCMaxBalance] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupMsg, setLookupMsg] = useState("");

  // Modal editar cliente / control de crédito
  const [editingCustomer, setEditingCustomer] = useState<CustomerRow | null>(null);
  const [eName, setEName] = useState("");
  const [ePhone, setEPhone] = useState("");
  const [eEmail, setEEmail] = useState("");
  const [eLimit, setELimit] = useState("50000");
  const [eMaxBalance, setEMaxBalance] = useState("");
  const [eCreditEnabled, setECreditEnabled] = useState(true);
  const [eSuspendedReason, setESuspendedReason] = useState("");
  const [eNotes, setENotes] = useState("");

  // Modal estado de cuenta
  const [statement, setStatement] = useState<CustomerStatement | null>(null);
  const [loadingStatement, setLoadingStatement] = useState(false);

  // Modal nuevo fiado / apartado
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [aCustomerId, setACustomerId] = useState("");
  const [aType, setAType] = useState<"FIADO" | "APARTADO">("FIADO");
  const [aDesc, setADesc] = useState("");
  const [aTotal, setATotal] = useState("");
  const [aInitial, setAInitial] = useState("0");
  const [aMethod, setAMethod] = useState<"01" | "02" | "04" | "06" | "99">("01");
  const [aRef, setARef] = useState("");
  const [aDueDate, setADueDate] = useState("");
  const [draftItems, setDraftItems] = useState<DraftItemLine[]>([]);
  const [pickProductId, setPickProductId] = useState("");
  const [pickQty, setPickQty] = useState("1");
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const custParams = new URLSearchParams();
      if (q.trim()) custParams.set("q", q.trim());

      const accParams = new URLSearchParams();
      if (typeFilter) accParams.set("type", typeFilter);
      if (statusFilter) accParams.set("status", statusFilter);

      const [cRes, aRes, sRes, pRes] = await Promise.all([
        fetch(`/api/customers?${custParams.toString()}`),
        fetch(`/api/credit-accounts?${accParams.toString()}`),
        fetch("/api/settings"),
        fetch("/api/products"),
      ]);
      const [cData, aData, sData, pData] = await Promise.all([
        cRes.json(),
        aRes.json(),
        sRes.json(),
        pRes.json(),
      ]);
      setCustomers(cData.customers || []);
      setAccounts(aData.accounts || []);
      if (aData.summary) setSummary(aData.summary);
      if (sData.tenant) {
        setSinpePhone(sData.tenant.sinpePhone || "");
        setStoreName(sData.tenant.name || "nuestro comercio");
      }
      setProducts(pData.products || []);
    } finally {
      setLoading(false);
    }
  }, [q, typeFilter, statusFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const topDebtors = useMemo(
    () =>
      [...customers]
        .filter((c) => c.totalOpenBalance > 0)
        .sort((a, b) => b.totalOpenBalance - a.totalOpenBalance)
        .slice(0, 8),
    [customers]
  );

  const selectedAccountCustomer = useMemo(
    () => customers.find((c) => c.id === aCustomerId) || null,
    [customers, aCustomerId]
  );

  function addProductToDraft() {
    const prod = products.find((p) => p.id === pickProductId);
    const qty = parseFloat(pickQty) || 0;
    if (!prod || qty <= 0) return;
    setDraftItems((prev) => {
      const next = [...prev];
      const idx = next.findIndex((i) => i.productId === prod.id);
      if (idx >= 0) {
        next[idx] = { ...next[idx], quantity: round2(next[idx].quantity + qty) };
      } else {
        next.push({
          productId: prod.id,
          name: prod.name,
          quantity: qty,
          unitPrice: prod.price,
        });
      }
      const sum = round2(next.reduce((s, i) => s + i.quantity * i.unitPrice, 0));
      setATotal(String(sum));
      return next;
    });
    setPickQty("1");
  }

  function removeDraftItem(productId: string) {
    setDraftItems((prev) => {
      const next = prev.filter((i) => i.productId !== productId);
      if (next.length > 0) {
        const sum = round2(next.reduce((s, i) => s + i.quantity * i.unitPrice, 0));
        setATotal(String(sum));
      }
      return next;
    });
  }

  async function handleLookupCedula() {
    setLookupMsg("");
    const digits = cTaxId.replace(/\D/g, "");
    if (digits.length < 9) {
      setLookupMsg("Ingrese al menos 9 dígitos para consultar en Hacienda.");
      return;
    }
    setLookupLoading(true);
    try {
      const res = await fetch(`/api/hacienda/lookup?cedula=${encodeURIComponent(digits)}`);
      const json = await res.json();
      if (json.found && json.name) {
        setCName(json.name);
        if (
          json.idType === "01" ||
          json.idType === "02" ||
          json.idType === "03" ||
          json.idType === "04"
        ) {
          setCIdType(json.idType);
        }
        setLookupMsg("Contribuyente encontrado y completado desde Hacienda CR.");
      } else {
        setLookupMsg(json.message || "No encontrado en Hacienda.");
      }
    } catch {
      setLookupMsg("No se pudo conectar con Hacienda.");
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleCreateCustomer(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cName,
          idType: cIdType,
          taxId: cTaxId,
          phone: cPhone,
          email: cEmail,
          creditLimit: parseFloat(cLimit) || 50000,
          maxBalance: cMaxBalance.trim() ? parseFloat(cMaxBalance) : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo crear el cliente.");
        return;
      }
      setCustomerModalOpen(false);
      setCName("");
      setCTaxId("");
      setCPhone("");
      setCEmail("");
      setCMaxBalance("");
      setLookupMsg("");
      setNotice("Cliente registrado correctamente.");
      await loadAll();
    } finally {
      setSaving(false);
    }
  }

  function openEditCustomer(c: CustomerRow) {
    setEditingCustomer(c);
    setEName(c.name);
    setEPhone(c.phone);
    setEEmail(c.email);
    setELimit(String(c.creditLimit));
    setEMaxBalance(c.maxBalance !== null ? String(c.maxBalance) : "");
    setECreditEnabled(c.creditEnabled);
    setESuspendedReason(c.creditSuspendedReason || "");
    setENotes(c.notes || "");
  }

  async function handleUpdateCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!editingCustomer) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const payload: Record<string, unknown> = {
        name: eName,
        phone: ePhone,
        email: eEmail,
        notes: eNotes,
      };
      if (canAdminCredit) {
        payload.creditLimit = parseFloat(eLimit) || 0;
        payload.maxBalance = eMaxBalance.trim() ? parseFloat(eMaxBalance) : null;
        payload.creditEnabled = eCreditEnabled;
        payload.creditSuspendedReason = eCreditEnabled ? "" : eSuspendedReason;
      }
      const res = await fetch(`/api/customers/${editingCustomer.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo actualizar el cliente.");
        return;
      }
      setEditingCustomer(null);
      setNotice("Información crediticia actualizada.");
      await loadAll();
    } finally {
      setSaving(false);
    }
  }

  async function openStatement(customerId: string) {
    setLoadingStatement(true);
    setStatement(null);
    setError("");
    try {
      const res = await fetch(`/api/customers/${customerId}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo cargar el estado de cuenta.");
        return;
      }
      setStatement(data);
    } finally {
      setLoadingStatement(false);
    }
  }

  async function handleCreateAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!canCreditLayaway) {
      requestUpgrade("CREDIT_LAYAWAY", "clientes");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/credit-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: aCustomerId,
          type: aType,
          description: aDesc,
          totalAmount: parseFloat(aTotal) || 0,
          initialPayment: parseFloat(aInitial) || 0,
          methodCode: aMethod,
          reference: aRef,
          dueDate: aDueDate || null,
          items: draftItems,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo registrar la cuenta.");
        return;
      }
      setAccountModalOpen(false);
      setADesc("");
      setATotal("");
      setAInitial("0");
      setARef("");
      setDraftItems([]);
      setNotice(
        `${aType === "FIADO" ? "Fiado" : "Apartado"} registrado.${draftItems.length > 0 ? " Inventario descontado automáticamente." : ""}`
      );
      await loadAll();
    } finally {
      setSaving(false);
    }
  }

  function handleWhatsAppReminder(acc: CreditAccountRow) {
    const kind = acc.type === "FIADO" ? "cuenta de fiado" : "apartado";
    const lines = [
      `Hola ${acc.customer.name}! Te saludamos de *${storeName}*.`,
      `Te recordamos el saldo pendiente de tu ${kind}: *${formatCRC(acc.balanceAmount)}*.`,
      acc.description ? `Detalle: ${acc.description}` : "",
      acc.dueDate ? `Fecha acordada: ${formatShortDateCR(acc.dueDate)}` : "",
      sinpePhone ? `Puedes abonar por SINPE Móvil al *${sinpePhone}*.` : "",
      "¡Muchas gracias!",
    ].filter(Boolean);
    const digits = (acc.customer.phone || "").replace(/\D/g, "");
    const phone = digits.length === 8 ? `506${digits}` : digits;
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(lines.join("\n"))}`
      : `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Clientes, Crédito y Cuentas por Cobrar
          </h1>
          <p className="text-xs text-slate-500">
            Administra límites, suspensiones y estados de cuenta. Los abonos y cancelaciones se cobran desde Caja Operativa.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCustomerModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <UserPlus className="h-4 w-4" />
            <span>Nuevo Cliente</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!canCreditLayaway) {
                requestUpgrade("CREDIT_LAYAWAY", "clientes");
                return;
              }
              setACustomerId(customers.find((c) => c.creditEnabled)?.id || customers[0]?.id || "");
              setDraftItems([]);
              setPickProductId(products[0]?.id || "");
              setAccountModalOpen(true);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
              canCreditLayaway
                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                : "border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
            }`}
          >
            <Plus className="h-4 w-4" />
            <span>Nuevo Fiado / Apartado</span>
            {!canCreditLayaway && <LockChip plan="Pro" />}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700 print:hidden">
          {error}
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 print:hidden">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Por Cobrar (Fiado)</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {formatCRC(summary.openFiadoTotal)}
          </p>
        </div>
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-xs">
          <p className="text-xs font-semibold text-indigo-800">Saldo en Apartados</p>
          <p className="mt-1 text-2xl font-extrabold text-indigo-900">
            {formatCRC(summary.openApartadoTotal)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Clientes con Saldo</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {summary.customersWithBalance}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
          <p className="text-xs font-semibold text-amber-800">Cuentas Vencidas</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-900">
            {summary.overdueCount} ·{" "}
            <span className="text-base">{formatCRC(summary.overdueTotal)}</span>
          </p>
        </div>
      </div>

      {/* Tabs y filtros */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab("accounts")}
            className={`rounded-lg px-4 py-1.5 text-xs font-bold cursor-pointer ${
              tab === "accounts" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
            }`}
          >
            Cuentas por Cobrar
          </button>
          <button
            type="button"
            onClick={() => setTab("customers")}
            className={`rounded-lg px-4 py-1.5 text-xs font-bold cursor-pointer ${
              tab === "customers" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
            }`}
          >
            Directorio ({customers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("reports")}
            className={`rounded-lg px-4 py-1.5 text-xs font-bold cursor-pointer ${
              tab === "reports" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
            }`}
          >
            Reportes CxC
          </button>
        </div>

        {tab === "accounts" ? (
          <div className="flex flex-wrap gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as "" | "FIADO" | "APARTADO")}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
            >
              <option value="">Todos los tipos</option>
              <option value="FIADO">Solo Fiado</option>
              <option value="APARTADO">Solo Apartados</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "OPEN" | "PAID" | "")}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
            >
              <option value="OPEN">Pendientes</option>
              <option value="PAID">Pagados</option>
              <option value="">Todos</option>
            </select>
          </div>
        ) : tab === "customers" ? (
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar cliente, cédula o teléfono..."
              className="w-full rounded-xl border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-xs"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => window.open("/api/credit-accounts?format=csv", "_blank")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>Exportar Reporte CxC (CSV)</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          <span>Cargando clientes y cuentas...</span>
        </div>
      ) : tab === "accounts" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {accounts.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
              No hay cuentas de fiado o apartados con este filtro.
            </div>
          ) : (
            accounts.map((acc) => {
              const isOverdue =
                acc.status === "OPEN" &&
                acc.dueDate &&
                new Date(acc.dueDate).getTime() < Date.now();
              return (
                <div
                  key={acc.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              acc.type === "APARTADO"
                                ? "bg-indigo-100 text-indigo-800"
                                : "bg-sky-100 text-sky-800"
                            }`}
                          >
                            {acc.type}
                          </span>
                          {acc.status === "PAID" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              <CheckCircle2 className="h-3 w-3" />
                              Cancelado
                            </span>
                          ) : isOverdue ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                              <Clock className="h-3 w-3" />
                              Vencido
                            </span>
                          ) : null}
                          {!acc.customer.creditEnabled && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              <ShieldBan className="h-3 w-3" />
                              Crédito suspendido
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1 text-sm font-bold text-slate-900">
                          {acc.customer.name}
                        </h3>
                        <p className="text-xs text-slate-500">{acc.description}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] text-slate-500">Saldo pendiente</p>
                        <p className="text-lg font-extrabold text-slate-900">
                          {formatCRC(acc.balanceAmount)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                      <span>Total: <strong>{formatCRC(acc.totalAmount)}</strong></span>
                      <span>
                        Abonado: <strong className="text-emerald-700">{formatCRC(acc.paidAmount)}</strong>
                      </span>
                      {acc.dueDate && (
                        <span>Vence: <strong>{formatShortDateCR(acc.dueDate)}</strong></span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {acc.status === "OPEN" && (
                      <Link
                        href={`/app/caja?customerId=${acc.customer.id}`}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white hover:bg-teal-700"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        <span>Cobrar en Caja</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => void openStatement(acc.customer.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>Estado</span>
                    </button>
                    {acc.status === "OPEN" && (
                      <button
                        type="button"
                        onClick={() => handleWhatsAppReminder(acc)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Recordar</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : tab === "customers" ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Estado Crédito</th>
                  <th className="px-4 py-3 text-right">Límite</th>
                  <th className="px-4 py-3 text-right">Saldo Máx.</th>
                  <th className="px-4 py-3 text-right">Saldo Fiado</th>
                  <th className="px-4 py-3 text-right">Apartados</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      <BookUser className="mx-auto mb-2 h-6 w-6 opacity-40" />
                      Aún no hay clientes registrados.
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{c.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {c.taxId ? `${c.taxId} · ` : ""}
                          {c.phone || "Sin teléfono"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {c.creditEnabled ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            <ShieldCheck className="h-3 w-3" />
                            Activo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            <ShieldBan className="h-3 w-3" />
                            Suspendido
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">{formatCRC(c.creditLimit)}</td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {c.maxBalance !== null ? formatCRC(c.maxBalance) : "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">
                        {formatCRC(c.openFiadoBalance)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-indigo-700">
                        {formatCRC(c.openApartadoBalance)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openStatement(c.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            <span>Estado</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditCustomer(c)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Editar</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              Antigüedad de Cartera (Cuentas Pendientes)
            </h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between rounded-xl bg-emerald-50 px-4 py-3">
                <span className="font-semibold text-emerald-900">Al día (&gt; 7 días o sin vencimiento)</span>
                <strong className="text-emerald-800">{formatCRC(summary.currentTotal)}</strong>
              </div>
              <div className="flex justify-between rounded-xl bg-amber-50 px-4 py-3">
                <span className="font-semibold text-amber-900">Por vencer (próximos 7 días)</span>
                <strong className="text-amber-800">{formatCRC(summary.dueSoonTotal)}</strong>
              </div>
              <div className="flex justify-between rounded-xl bg-red-50 px-4 py-3">
                <span className="font-semibold text-red-900">
                  Vencidas ({summary.overdueCount} cuentas)
                </span>
                <strong className="text-red-800">{formatCRC(summary.overdueTotal)}</strong>
              </div>
              <div className="flex justify-between rounded-xl bg-slate-900 px-4 py-3 text-white">
                <span className="font-semibold">Total recuperado (abonos + cancelaciones)</span>
                <strong>{formatCRC(summary.totalCollected)}</strong>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Clientes con Mayor Saldo Pendiente
            </h3>
            {topDebtors.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                No hay saldos pendientes registrados.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {topDebtors.map((c) => (
                  <div key={c.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-bold text-slate-900">{c.name}</p>
                      <p className="text-[11px] text-slate-500">
                        Fiado: {formatCRC(c.openFiadoBalance)} · Apartados:{" "}
                        {formatCRC(c.openApartadoBalance)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-extrabold text-slate-900">
                        {formatCRC(c.totalOpenBalance)}
                      </p>
                      <Link
                        href={`/app/caja?customerId=${c.id}`}
                        className="text-[11px] font-bold text-teal-700 hover:underline"
                      >
                        Cobrar en Caja →
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Nuevo Cliente */}
      {customerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleCreateCustomer}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Nuevo Cliente</h3>
              <button type="button" onClick={() => setCustomerModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Cédula (autocompletado Hacienda CR)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={cTaxId}
                  onChange={(e) => setCTaxId(e.target.value)}
                  placeholder="101230456"
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                />
                <button
                  type="button"
                  disabled={lookupLoading}
                  onClick={handleLookupCedula}
                  className="rounded-xl bg-slate-900 px-3 py-2 text-[11px] font-bold text-white hover:bg-slate-800 cursor-pointer"
                >
                  {lookupLoading ? "Buscando..." : "Hacienda"}
                </button>
              </div>
              {lookupMsg && <p className="mt-1 text-[11px] text-sky-700">{lookupMsg}</p>}
            </div>
            <input
              type="text"
              required
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              placeholder="Nombre completo o razón social *"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="tel"
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                placeholder="WhatsApp (ej: 8888-0000)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="email"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                placeholder="Correo electrónico"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            {canAdminCredit && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Límite de crédito (₡)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={cLimit}
                    onChange={(e) => setCLimit(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Saldo máximo (opcional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={cMaxBalance}
                    onChange={(e) => setCMaxBalance(e.target.value)}
                    placeholder="Igual al límite"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
            >
              {saving ? "Guardando..." : "Guardar Cliente"}
            </button>
          </form>
        </div>
      )}

      {/* Modal Editar Cliente / Control Crediticio */}
      {editingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleUpdateCustomer}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Editar Cliente y Crédito
              </h3>
              <button type="button" onClick={() => setEditingCustomer(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <input
              type="text"
              required
              value={eName}
              onChange={(e) => setEName(e.target.value)}
              placeholder="Nombre completo *"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="tel"
                value={ePhone}
                onChange={(e) => setEPhone(e.target.value)}
                placeholder="Teléfono / WhatsApp"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="email"
                value={eEmail}
                onChange={(e) => setEEmail(e.target.value)}
                placeholder="Correo"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            {canAdminCredit ? (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[11px] font-bold uppercase text-slate-500">
                  Control Crediticio (Supervisor / Administrador)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Límite de crédito (₡)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={eLimit}
                      onChange={(e) => setELimit(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Saldo máximo permitido (₡)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={eMaxBalance}
                      onChange={(e) => setEMaxBalance(e.target.value)}
                      placeholder="Sin tope extra"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                </div>
                <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold cursor-pointer">
                  <span>{eCreditEnabled ? "Crédito habilitado" : "Crédito suspendido"}</span>
                  <input
                    type="checkbox"
                    checked={eCreditEnabled}
                    onChange={(e) => setECreditEnabled(e.target.checked)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                </label>
                {!eCreditEnabled && (
                  <input
                    type="text"
                    value={eSuspendedReason}
                    onChange={(e) => setESuspendedReason(e.target.value)}
                    placeholder="Motivo de suspensión (ej: Mora > 30 días)"
                    className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs"
                  />
                )}
              </div>
            ) : (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                Solo Supervisores y Administradores pueden modificar límites o suspender el crédito.
              </p>
            )}

            <textarea
              rows={2}
              value={eNotes}
              onChange={(e) => setENotes(e.target.value)}
              placeholder="Notas internas..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              {saving ? "Guardando..." : "Guardar Cambios"}
            </button>
          </form>
        </div>
      )}

      {/* Modal Nuevo Fiado / Apartado con selección de productos (inventario sincronizado) */}
      {accountModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateAccount}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Registrar Fiado o Apartado
              </h3>
              <button type="button" onClick={() => setAccountModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <select
              required
              value={aCustomerId}
              onChange={(e) => setACustomerId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="">Selecciona un cliente...</option>
              {customers.map((c) => {
                const suspended = aType === "FIADO" && !c.creditEnabled;
                return (
                  <option key={c.id} value={c.id} disabled={suspended}>
                    {c.name} —{" "}
                    {suspended
                      ? "CRÉDITO SUSPENDIDO"
                      : `Disponible: ${formatCRC(c.availableCredit)}`}
                  </option>
                );
              })}
            </select>
            {selectedAccountCustomer && !selectedAccountCustomer.creditEnabled && aType === "FIADO" && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                Este cliente tiene el crédito suspendido.
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAType("FIADO")}
                className={`rounded-xl py-2 text-xs font-bold border cursor-pointer ${
                  aType === "FIADO"
                    ? "border-sky-500 bg-sky-50 text-sky-900"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                Fiado (Descuenta Inventario)
              </button>
              <button
                type="button"
                onClick={() => setAType("APARTADO")}
                className={`rounded-xl py-2 text-xs font-bold border cursor-pointer ${
                  aType === "APARTADO"
                    ? "border-indigo-500 bg-indigo-50 text-indigo-900"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                Apartado (Reserva Stock)
              </button>
            </div>

            {/* Selector de productos */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <p className="text-[11px] font-bold uppercase text-slate-500">
                Productos (opcional — se descuentan como salida por {aType === "FIADO" ? "fiado" : "apartado"})
              </p>
              <div className="flex gap-2">
                <select
                  value={pickProductId}
                  onChange={(e) => setPickProductId(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">Selecciona producto...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatCRC(p.price)} · Stock: {p.stock})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0.01}
                  step="any"
                  value={pickQty}
                  onChange={(e) => setPickQty(e.target.value)}
                  className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={addProductToDraft}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  +
                </button>
              </div>
              {draftItems.length > 0 && (
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white px-2.5">
                  {draftItems.map((i) => (
                    <div key={i.productId} className="flex items-center justify-between py-1.5 text-xs">
                      <span>
                        {i.quantity}x <strong>{i.name}</strong>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-bold">{formatCRC(i.quantity * i.unitPrice)}</span>
                        <button
                          type="button"
                          onClick={() => removeDraftItem(i.productId)}
                          className="text-red-500 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <input
              type="text"
              value={aDesc}
              onChange={(e) => setADesc(e.target.value)}
              placeholder="Descripción (opcional si agregaste productos)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Monto total (₡)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  step="any"
                  value={aTotal}
                  onChange={(e) => setATotal(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Prima / abono inicial (₡)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={aInitial}
                  onChange={(e) => setAInitial(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={aMethod}
                onChange={(e) => setAMethod(e.target.value as "01" | "02" | "04" | "06" | "99")}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              >
                {PAYMENT_METHODS_CR.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.label}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={aDueDate}
                onChange={(e) => setADueDate(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
            >
              {saving ? "Guardando..." : "Guardar Cuenta"}
            </button>
          </form>
        </div>
      )}

      {/* Modal Estado de Cuenta */}
      {(loadingStatement || statement) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
          onClick={() => setStatement(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            {loadingStatement || !statement ? (
              <div className="flex h-40 items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
                <span>Generando estado de cuenta...</span>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Estado de Cuenta · {statement.customer.name}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {statement.customer.taxId || "Sin cédula"} ·{" "}
                      {statement.customer.phone || "Sin teléfono"} ·{" "}
                      {statement.customer.creditEnabled ? "Crédito activo" : "Crédito suspendido"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 print:hidden">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Imprimir</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatement(null)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                <div className="grid gap-2.5 text-xs sm:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-slate-500">Saldo Pendiente</p>
                    <p className="mt-1 text-base font-extrabold text-slate-900">
                      {formatCRC(statement.summary.openBalance)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-3">
                    <p className="text-emerald-800">Total Abonado</p>
                    <p className="mt-1 text-base font-extrabold text-emerald-700">
                      {formatCRC(statement.summary.totalPaid)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-sky-50 p-3">
                    <p className="text-sky-800">Crédito Disponible</p>
                    <p className="mt-1 text-base font-extrabold text-sky-900">
                      {formatCRC(statement.customer.availableCredit)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-100 p-3">
                    <p className="text-slate-600">Compras Contado</p>
                    <p className="mt-1 text-base font-extrabold text-slate-900">
                      {formatCRC(statement.summary.purchasesTotal)}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase text-slate-500">
                    Historial de Fiados, Apartados y Abonos
                  </h3>
                  {statement.creditAccounts.length === 0 ? (
                    <p className="text-xs text-slate-400">Sin cuentas registradas.</p>
                  ) : (
                    <div className="space-y-3">
                      {statement.creditAccounts.map((acc) => (
                        <div key={acc.id} className="rounded-xl border border-slate-200 p-3.5 text-xs space-y-2">
                          <div className="flex flex-wrap justify-between gap-2">
                            <div>
                              <span className="font-bold text-slate-900">{acc.type}</span> ·{" "}
                              <span className="text-slate-600">{acc.description}</span>
                              <p className="text-[11px] text-slate-400">
                                {formatDateCR(acc.createdAt)} · Estado: {acc.status}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="font-extrabold">
                                Saldo: {formatCRC(acc.balanceAmount)}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                Total {formatCRC(acc.totalAmount)} · Abonado {formatCRC(acc.paidAmount)}
                              </p>
                            </div>
                          </div>
                          {acc.payments.length > 0 && (
                            <div className="border-t border-slate-100 pt-2 space-y-1">
                              {acc.payments.map((p) => (
                                <div key={p.id} className="flex flex-wrap justify-between text-[11px] text-slate-600">
                                  <span>
                                    {formatDateCR(p.createdAt)} ·{" "}
                                    <strong>
                                      {p.paymentKind === "SETTLEMENT" ? "Cancelación" : "Abono"}
                                    </strong>{" "}
                                    ({p.methodLabel})
                                    {p.session?.registerLabel ? ` · ${p.session.registerLabel}` : ""}
                                    {p.user?.name ? ` · ${p.user.name}` : ""}
                                  </span>
                                  <strong className="text-emerald-700">+{formatCRC(p.amount)}</strong>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {statement.sales.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase text-slate-500">
                      Historial de Compras Facturadas
                    </h3>
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-3 text-xs">
                      {statement.sales.map((s) => (
                        <div key={s.id} className="flex justify-between py-2">
                          <span>
                            <strong>{s.consecutive}</strong> ({s.docType}) · {formatDateCR(s.createdAt)}
                          </span>
                          <strong>{formatCRC(s.total)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
