"use client";

import { useCallback, useEffect, useState } from "react";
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
} from "lucide-react";
import { formatCRC, formatShortDateCR } from "@/lib/format";
import { PAYMENT_METHODS_CR } from "@/lib/constants";
import { LockChip, usePlanGate } from "@/components/PlanGateProvider";

interface CustomerRow {
  id: string;
  name: string;
  idType: string;
  taxId: string;
  phone: string;
  email: string;
  creditLimit: number;
  notes: string;
  openFiadoBalance: number;
  openApartadoBalance: number;
  openAccountsCount: number;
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
  };
  createdBy: string;
  payments: Array<{
    id: string;
    amount: number;
    methodLabel: string;
    reference: string;
    note: string;
    createdAt: string;
  }>;
}

export default function ClientesPage() {
  const { hasFeature, requestUpgrade } = usePlanGate();
  const canCreditLayaway = hasFeature("CREDIT_LAYAWAY");

  const [tab, setTab] = useState<"accounts" | "customers">("accounts");
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [accounts, setAccounts] = useState<CreditAccountRow[]>([]);
  const [summary, setSummary] = useState({
    openFiadoTotal: 0,
    openApartadoTotal: 0,
    customersWithBalance: 0,
    overdueCount: 0,
  });
  const [sinpePhone, setSinpePhone] = useState("");
  const [storeName, setStoreName] = useState("nuestro comercio");
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState<"" | "FIADO" | "APARTADO">("");
  const [statusFilter, setStatusFilter] = useState<"OPEN" | "PAID" | "">("OPEN");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Modal nuevo cliente
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [cName, setCName] = useState("");
  const [cIdType, setCIdType] = useState<"01" | "02" | "03" | "04">("01");
  const [cTaxId, setCTaxId] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cLimit, setCLimit] = useState("50000");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupMsg, setLookupMsg] = useState("");

  // Modal nuevo fiado / apartado
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [aCustomerId, setACustomerId] = useState("");
  const [aType, setAType] = useState<"FIADO" | "APARTADO">("FIADO");
  const [aDesc, setADesc] = useState("");
  const [aTotal, setATotal] = useState("");
  const [aInitial, setAInitial] = useState("0");
  const [aMethod, setAMethod] = useState<"01" | "02" | "04" | "06" | "99">("06");
  const [aRef, setARef] = useState("");
  const [aDueDate, setADueDate] = useState("");
  const [saving, setSaving] = useState(false);

  // Modal abono
  const [paymentAccount, setPaymentAccount] = useState<CreditAccountRow | null>(null);
  const [pAmount, setPAmount] = useState("");
  const [pMethod, setPMethod] = useState<"01" | "02" | "04" | "06" | "99">("06");
  const [pRef, setPRef] = useState("");
  const [pNote, setPNote] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const custParams = new URLSearchParams();
      if (q.trim()) custParams.set("q", q.trim());

      const accParams = new URLSearchParams();
      if (typeFilter) accParams.set("type", typeFilter);
      if (statusFilter) accParams.set("status", statusFilter);

      const [cRes, aRes, sRes] = await Promise.all([
        fetch(`/api/customers?${custParams.toString()}`),
        fetch(`/api/credit-accounts?${accParams.toString()}`),
        fetch("/api/settings"),
      ]);
      const [cData, aData, sData] = await Promise.all([
        cRes.json(),
        aRes.json(),
        sRes.json(),
      ]);
      setCustomers(cData.customers || []);
      setAccounts(aData.accounts || []);
      if (aData.summary) setSummary(aData.summary);
      if (sData.tenant) {
        setSinpePhone(sData.tenant.sinpePhone || "");
        setStoreName(sData.tenant.name || "nuestro comercio");
      }
    } finally {
      setLoading(false);
    }
  }, [q, typeFilter, statusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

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
        if (json.idType === "01" || json.idType === "02" || json.idType === "03" || json.idType === "04") {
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
      setLookupMsg("");
      await loadAll();
    } finally {
      setSaving(false);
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
      await loadAll();
    } finally {
      setSaving(false);
    }
  }

  async function handleRegisterPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!paymentAccount) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/credit-accounts/${paymentAccount.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parseFloat(pAmount) || 0,
          methodCode: pMethod,
          reference: pRef,
          note: pNote,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo registrar el abono.");
        return;
      }
      setPaymentAccount(null);
      setPAmount("");
      setPRef("");
      setPNote("");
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Clientes, Fiado y Apartados con Abonos
          </h1>
          <p className="text-xs text-slate-500">
            Controla cuentas por cobrar en pulperías y apartados en boutiques con recordatorios por WhatsApp.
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
              setACustomerId(customers[0]?.id || "");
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
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
            {summary.overdueCount}
          </p>
        </div>
      </div>

      {/* Tabs y filtros */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab("accounts")}
            className={`rounded-lg px-4 py-1.5 text-xs font-bold cursor-pointer ${
              tab === "accounts" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
            }`}
          >
            Fiado y Apartados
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
        ) : (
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
                      <span>Abonado: <strong className="text-emerald-700">{formatCRC(acc.paidAmount)}</strong></span>
                      {acc.dueDate && (
                        <span>Vence: <strong>{formatShortDateCR(acc.dueDate)}</strong></span>
                      )}
                    </div>
                  </div>

                  {acc.status === "OPEN" && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (!canCreditLayaway) {
                            requestUpgrade("CREDIT_LAYAWAY", "clientes");
                            return;
                          }
                          setPaymentAccount(acc);
                          setPAmount(String(acc.balanceAmount));
                          setPRef("");
                          setPNote("");
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        <span>Registrar Abono</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleWhatsAppReminder(acc)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Recordar</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Teléfono</th>
                  <th className="px-4 py-3 text-right">Límite Fiado</th>
                  <th className="px-4 py-3 text-right">Saldo Fiado</th>
                  <th className="px-4 py-3 text-right">Apartados</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                      <BookUser className="mx-auto mb-2 h-6 w-6 opacity-40" />
                      Aún no hay clientes registrados.
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{c.name}</p>
                        {c.taxId && <p className="font-mono text-[11px] text-slate-500">{c.taxId}</p>}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{c.phone || "—"}</td>
                      <td className="px-4 py-3 text-right font-semibold">{formatCRC(c.creditLimit)}</td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">
                        {formatCRC(c.openFiadoBalance)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-indigo-700">
                        {formatCRC(c.openApartadoBalance)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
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
                type="number"
                min={0}
                value={cLimit}
                onChange={(e) => setCLimit(e.target.value)}
                placeholder="Límite fiado ₡"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <input
              type="email"
              value={cEmail}
              onChange={(e) => setCEmail(e.target.value)}
              placeholder="Correo electrónico (opcional)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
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

      {/* Modal Nuevo Fiado / Apartado */}
      {accountModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleCreateAccount}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-3.5"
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
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Límite: {formatCRC(c.creditLimit)})
                </option>
              ))}
            </select>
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
                Fiado (Pulpería)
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
                Apartado (Ropa)
              </button>
            </div>
            <input
              type="text"
              value={aDesc}
              onChange={(e) => setADesc(e.target.value)}
              placeholder="Descripción (ej: Diario quincena o Vestido lino M)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                min={1}
                step="any"
                value={aTotal}
                onChange={(e) => setATotal(e.target.value)}
                placeholder="Monto total ₡"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              />
              <input
                type="number"
                min={0}
                step="any"
                value={aInitial}
                onChange={(e) => setAInitial(e.target.value)}
                placeholder="Prima / abono inicial ₡"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={aMethod}
                onChange={(e) => setAMethod(e.target.value as "01" | "02" | "04" | "06" | "99")}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              >
                {PAYMENT_METHODS_CR.map((m) => (
                  <option key={m.code} value={m.code}>{m.label}</option>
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

      {/* Modal Abono */}
      {paymentAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleRegisterPayment}
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Registrar Abono</h3>
                <p className="text-xs text-slate-500">
                  {paymentAccount.customer.name} · Saldo: {formatCRC(paymentAccount.balanceAmount)}
                </p>
              </div>
              <button type="button" onClick={() => setPaymentAccount(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <input
              type="number"
              required
              min={1}
              max={paymentAccount.balanceAmount}
              step="any"
              value={pAmount}
              onChange={(e) => setPAmount(e.target.value)}
              placeholder="Monto del abono ₡"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-extrabold"
            />
            <select
              value={pMethod}
              onChange={(e) => setPMethod(e.target.value as "01" | "02" | "04" | "06" | "99")}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            >
              {PAYMENT_METHODS_CR.map((m) => (
                <option key={m.code} value={m.code}>{m.label}</option>
              ))}
            </select>
            <input
              type="text"
              value={pRef}
              onChange={(e) => setPRef(e.target.value)}
              placeholder="Comprobante SINPE / voucher (opcional)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
            >
              {saving ? "Aplicando..." : "Confirmar Abono"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
