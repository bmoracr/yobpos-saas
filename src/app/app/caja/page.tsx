"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Landmark,
  ArrowDownCircle,
  ArrowUpCircle,
  Lock,
  Unlock,
  Loader2,
  ShieldAlert,
  Search,
  Wallet,
  CheckCircle2,
  ClipboardCheck,
  BookUser,
} from "lucide-react";
import { formatCRC, formatDateCR, formatShortDateCR, round2 } from "@/lib/format";
import { PAYMENT_METHODS_CR } from "@/lib/constants";
import { usePlanGate } from "@/components/PlanGateProvider";
import { canRole } from "@/lib/rbac";

interface CashMovementItem {
  id: string;
  type: string;
  category?: string;
  methodCode?: string;
  amount: number;
  reason: string;
  createdAt: string;
  user: { name: string };
}

interface ActiveShift {
  id: string;
  status: string;
  registerLabel: string;
  branchCode: string;
  openingAmount: number;
  openedAt: string;
  notes: string;
  user: { id?: string; name: string };
  responsibleUser?: { id?: string; name: string; role?: string };
  openedBy?: { id?: string; name: string; role?: string };
  movements: CashMovementItem[];
  metrics: {
    cashSales: number;
    sinpeSales: number;
    cardSales: number;
    transferSales: number;
    otherSales: number;
    creditPaymentsTotal: number;
    creditPaymentsCash: number;
    creditPaymentsNonCash: number;
    creditPaymentsCount: number;
    creditSettlementsTotal: number;
    creditSettlementsCash: number;
    creditSettlementsNonCash: number;
    creditSettlementsCount: number;
    creditTotal: number;
    creditCashTotal: number;
    manualCashIn: number;
    manualCashOut: number;
    cashIn: number;
    cashOut: number;
    totalInflowsAllMethods: number;
    expectedCash: number;
    completedSalesCount: number;
    refundedSalesCount: number;
    totalGrossSales: number;
  };
}

interface CustomerOption {
  id: string;
  name: string;
  taxId: string;
  phone: string;
  creditEnabled: boolean;
  creditSuspendedReason: string;
  openFiadoBalance: number;
  openApartadoBalance: number;
  totalOpenBalance: number;
  openAccountsCount: number;
}

interface OpenCreditAccount {
  id: string;
  type: "FIADO" | "APARTADO";
  status: string;
  description: string;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  dueDate: string | null;
  customer: { id: string; name: string };
}

function CajaOperativaContent() {
  const { userRole } = usePlanGate();
  const searchParams = useSearchParams();
  const preselectedCustomerId = searchParams.get("customerId") || "";

  const canOpen = canRole(userRole, "CASH_REGISTER_OPEN");
  const canClose = canRole(userRole, "CASH_REGISTER_CLOSE");
  const canViewCuts = canRole(userRole, "CASH_CUTS_VIEW");

  const [activeShift, setActiveShift] = useState<ActiveShift | null>(null);
  const [openShiftsCount, setOpenShiftsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Abrir caja
  const [openingAmount, setOpeningAmount] = useState("50000");
  const [registerLabel, setRegisterLabel] = useState("Caja Principal");
  const [openNotes, setOpenNotes] = useState("");

  // Movimiento manual efectivo
  const [movType, setMovType] = useState<"IN" | "OUT">("OUT");
  const [movAmount, setMovAmount] = useState("");
  const [movReason, setMovReason] = useState("");

  // Cobro de abonos / cancelaciones en caja
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [custQuery, setCustQuery] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState(preselectedCustomerId);
  const [customerAccounts, setCustomerAccounts] = useState<OpenCreditAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<"01" | "02" | "04" | "06" | "99">("01");
  const [payRef, setPayRef] = useState("");
  const [payNote, setPayNote] = useState("");
  const [loadingAccounts, setLoadingAccounts] = useState(false);

  // Cierre
  const [countedCash, setCountedCash] = useState("");
  const [closeNotes, setCloseNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadCaja = useCallback(async () => {
    setLoading(true);
    try {
      const [cashRes, custRes] = await Promise.all([
        fetch("/api/cash-register"),
        fetch("/api/customers"),
      ]);
      const [cashData, custData] = await Promise.all([
        cashRes.json(),
        custRes.json(),
      ]);
      const shift: ActiveShift | null = cashData.activeShift || null;
      setActiveShift(shift);
      setOpenShiftsCount(cashData.openShiftsCount || 0);
      setCustomers(custData.customers || []);
      if (shift) {
        setCountedCash(String(shift.metrics.expectedCash));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCaja();
  }, [loadCaja]);

  const loadCustomerAccounts = useCallback(async (customerId: string) => {
    if (!customerId) {
      setCustomerAccounts([]);
      setSelectedAccountId("");
      setPayAmount("");
      return;
    }
    setLoadingAccounts(true);
    try {
      const res = await fetch(
        `/api/credit-accounts?customerId=${encodeURIComponent(customerId)}&status=OPEN`
      );
      const data = await res.json();
      const rows: OpenCreditAccount[] = data.accounts || [];
      setCustomerAccounts(rows);
      if (rows.length > 0) {
        setSelectedAccountId(rows[0].id);
        setPayAmount(String(rows[0].balanceAmount));
      } else {
        setSelectedAccountId("");
        setPayAmount("");
      }
    } finally {
      setLoadingAccounts(false);
    }
  }, []);

  useEffect(() => {
    if (selectedCustomerId) {
      void loadCustomerAccounts(selectedCustomerId);
    }
  }, [selectedCustomerId, loadCustomerAccounts]);

  const filteredCustomers = useMemo(() => {
    const q = custQuery.trim().toLowerCase();
    return customers.filter((c) => {
      if (c.totalOpenBalance <= 0 && c.id !== selectedCustomerId) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.taxId.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
      );
    });
  }, [customers, custQuery, selectedCustomerId]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const selectedAccount = useMemo(
    () => customerAccounts.find((a) => a.id === selectedAccountId) || null,
    [customerAccounts, selectedAccountId]
  );

  async function handleOpenShift(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/cash-register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          openingAmount: parseFloat(openingAmount) || 0,
          registerLabel: registerLabel.trim() || "Caja Principal",
          notes: openNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo abrir la caja.");
      } else {
        setActiveShift(data.activeShift);
        setCountedCash(String(data.activeShift.metrics.expectedCash));
        setNotice("Turno de caja abierto correctamente.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddMovement(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/cash-register/movement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: movType,
          amount: parseFloat(movAmount) || 0,
          reason: movReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo registrar el movimiento.");
      } else {
        setMovAmount("");
        setMovReason("");
        setActiveShift(data.activeShift);
        setCountedCash(String(data.activeShift.metrics.expectedCash));
        setNotice("Movimiento manual registrado en gaveta.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegisterCreditPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAccount) return;
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const amountNum = parseFloat(payAmount) || 0;
      const res = await fetch(`/api/credit-accounts/${selectedAccount.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amountNum,
          methodCode: payMethod,
          reference: payRef.trim(),
          note: payNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo registrar el cobro.");
        return;
      }
      if (data.activeShift) {
        setActiveShift(data.activeShift);
        setCountedCash(String(data.activeShift.metrics.expectedCash));
      }
      const isSettled = data.account?.status === "PAID";
      setNotice(
        isSettled
          ? `Cancelación registrada por ${formatCRC(amountNum)} para ${selectedAccount.customer.name}. La cuenta quedó liquidada.`
          : `Abono registrado por ${formatCRC(amountNum)} para ${selectedAccount.customer.name}. Ingreso contabilizado en caja.`
      );
      setPayRef("");
      setPayNote("");
      const custRes = await fetch("/api/customers");
      const custData = await custRes.json();
      setCustomers(custData.customers || []);
      await loadCustomerAccounts(selectedCustomerId);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCloseShift(e: React.FormEvent) {
    e.preventDefault();
    if (!confirm("¿Confirmar el cierre de caja? Los cortes cerrados no podrán modificarse.")) return;
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/cash-register/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: activeShift?.id,
          countedCash: parseFloat(countedCash) || 0,
          notes: closeNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo cerrar la caja.");
      } else {
        setCloseNotes("");
        setCountedCash("");
        setNotice("Turno cerrado y archivado correctamente en Cortes de Caja.");
        await loadCaja();
      }
    } finally {
      setSubmitting(false);
    }
  }

  const previewDifference = activeShift
    ? round2((parseFloat(countedCash) || 0) - activeShift.metrics.expectedCash)
    : 0;

  if (loading && !activeShift) {
    return (
      <div className="flex h-64 items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        <span>Cargando caja operativa...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Mi Caja Operativa</h1>
          <p className="text-xs text-slate-500">
            Tu sesión de caja individual: movimientos, cobro de abonos y cierre de turno independiente.
          </p>
        </div>
        {canViewCuts && (
          <Link
            href="/app/cortes"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <ClipboardCheck className="h-4 w-4 text-emerald-600" />
            <span>
              Cajas y Cortes{openShiftsCount > 0 ? ` (${openShiftsCount} abierta${openShiftsCount === 1 ? "" : "s"})` : ""}
            </span>
          </Link>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {!activeShift ? (
        canOpen ? (
          <form
            onSubmit={handleOpenShift}
            className="max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600">
                <Unlock className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Abrir Mi Propia Caja</h2>
                <p className="text-xs text-slate-500">
                  No tienes una caja asignada a tu usuario. Ábrela aquí o asigna una caja a un cajero desde{" "}
                  <Link href="/app/cortes" className="font-bold text-emerald-700 hover:underline">
                    Cajas y Cortes
                  </Link>
                  .
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Caja / Terminal
                </label>
                <input
                  type="text"
                  required
                  value={registerLabel}
                  onChange={(e) => setRegisterLabel(e.target.value)}
                  placeholder="Caja Principal"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Fondo inicial en efectivo (₡)
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  required
                  value={openingAmount}
                  onChange={(e) => setOpeningAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-bold"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Observaciones de apertura (opcional)
              </label>
              <input
                type="text"
                value={openNotes}
                onChange={(e) => setOpenNotes(e.target.value)}
                placeholder="Ej: Turno mañana, billetes sencillos..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Abrir Caja</span>
            </button>
          </form>
        ) : (
          <div className="max-w-lg rounded-2xl border border-amber-200 bg-amber-50 p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-amber-100 p-2.5 text-amber-700">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-amber-900">
                  Caja cerrada — Apertura restringida
                </h2>
                <p className="mt-1 text-xs text-amber-800">
                  Por control interno, el rol de <strong>Cajero</strong> no tiene permitido abrir su propia caja.
                  Solicita a un <strong>Supervisor</strong> o <strong>Administrador</strong> que realice la apertura del turno.
                </p>
              </div>
            </div>
          </div>
        )
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            {/* Resumen diferenciado por origen de ingreso */}
            <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Landmark className="h-5 w-5 text-emerald-600" />
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {activeShift.registerLabel} · Sucursal {activeShift.branchCode}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Responsable: <strong>{activeShift.responsibleUser?.name || activeShift.user.name}</strong>
                      {activeShift.openedBy &&
                        activeShift.openedBy.name !== (activeShift.responsibleUser?.name || activeShift.user.name) && (
                          <> · Autorizó apertura: <strong>{activeShift.openedBy.name}</strong></>
                        )}{" "}
                      · {formatDateCR(activeShift.openedAt)}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                  {activeShift.metrics.completedSalesCount} ventas
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Fondo Inicial</p>
                  <p className="mt-1 text-lg font-extrabold text-slate-900">
                    {formatCRC(activeShift.openingAmount)}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3.5">
                  <p className="text-xs text-emerald-800">Efectivo Esperado en Gaveta</p>
                  <p className="mt-1 text-lg font-extrabold text-emerald-700">
                    {formatCRC(activeShift.metrics.expectedCash)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-900 p-3.5 text-white">
                  <p className="text-xs text-slate-300">Ingresos Totales del Turno</p>
                  <p className="mt-1 text-lg font-extrabold">
                    {formatCRC(activeShift.metrics.totalInflowsAllMethods)}
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Desglose de ingresos por origen
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                    <span className="text-slate-600">Ventas en Efectivo</span>
                    <strong className="text-slate-900">
                      {formatCRC(activeShift.metrics.cashSales)}
                    </strong>
                  </div>
                  <div className="flex justify-between rounded-lg bg-sky-50 px-3 py-2">
                    <span className="text-sky-800">Ventas SINPE Móvil</span>
                    <strong className="text-sky-900">
                      {formatCRC(activeShift.metrics.sinpeSales)}
                    </strong>
                  </div>
                  <div className="flex justify-between rounded-lg bg-indigo-50 px-3 py-2">
                    <span className="text-indigo-800">Ventas con Tarjeta</span>
                    <strong className="text-indigo-900">
                      {formatCRC(activeShift.metrics.cardSales)}
                    </strong>
                  </div>
                  <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                    <span className="text-slate-600">Ventas Transfer. / Otros</span>
                    <strong className="text-slate-900">
                      {formatCRC(
                        activeShift.metrics.transferSales + activeShift.metrics.otherSales
                      )}
                    </strong>
                  </div>
                  <div className="flex justify-between rounded-lg bg-teal-50 px-3 py-2">
                    <span className="text-teal-800">
                      Abonos de clientes ({activeShift.metrics.creditPaymentsCount})
                    </span>
                    <strong className="text-teal-900">
                      +{formatCRC(activeShift.metrics.creditPaymentsTotal)}
                    </strong>
                  </div>
                  <div className="flex justify-between rounded-lg bg-cyan-50 px-3 py-2">
                    <span className="text-cyan-800">
                      Cancelaciones de fiado ({activeShift.metrics.creditSettlementsCount})
                    </span>
                    <strong className="text-cyan-900">
                      +{formatCRC(activeShift.metrics.creditSettlementsTotal)}
                    </strong>
                  </div>
                  <div className="flex justify-between rounded-lg bg-emerald-50/70 px-3 py-2">
                    <span className="text-emerald-800">Otros ingresos autorizados (+)</span>
                    <strong className="text-emerald-700">
                      +{formatCRC(activeShift.metrics.manualCashIn)}
                    </strong>
                  </div>
                  <div className="flex justify-between rounded-lg bg-red-50/70 px-3 py-2">
                    <span className="text-red-800">Salidas / Gastos (-)</span>
                    <strong className="text-red-700">
                      -{formatCRC(activeShift.metrics.manualCashOut)}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Cobro de Abonos y Cancelaciones de Clientes */}
            <div className="rounded-2xl border border-teal-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="rounded-xl bg-teal-50 p-2 text-teal-700">
                    <Wallet className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Cobrar Abono o Cancelación de Cliente
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      El ingreso se suma automáticamente a esta caja y actualiza el saldo del cliente.
                    </p>
                  </div>
                </div>
                <Link
                  href="/app/clientes"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700 hover:underline"
                >
                  <BookUser className="h-3.5 w-3.5" />
                  <span>Ver Cuentas por Cobrar</span>
                </Link>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={custQuery}
                    onChange={(e) => setCustQuery(e.target.value)}
                    placeholder="Buscar cliente con saldo..."
                    className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs"
                  />
                </div>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                >
                  <option value="">Selecciona un cliente con saldo...</option>
                  {filteredCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — Saldo: {formatCRC(c.totalOpenBalance)}
                    </option>
                  ))}
                </select>
              </div>

              {selectedCustomer && (
                <div className="rounded-xl bg-slate-50 p-3 text-xs flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900">{selectedCustomer.name}</p>
                    <p className="text-slate-500">
                      {selectedCustomer.phone || "Sin teléfono"} ·{" "}
                      {selectedCustomer.creditEnabled ? "Crédito activo" : "Crédito suspendido"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500">Saldo pendiente total</p>
                    <p className="text-sm font-extrabold text-slate-900">
                      {formatCRC(selectedCustomer.totalOpenBalance)}
                    </p>
                  </div>
                </div>
              )}

              {loadingAccounts ? (
                <p className="text-xs text-slate-400">Cargando cuentas del cliente...</p>
              ) : selectedCustomerId && customerAccounts.length === 0 ? (
                <p className="text-xs text-emerald-700 font-semibold">
                  Este cliente no tiene saldos pendientes.
                </p>
              ) : selectedCustomerId && customerAccounts.length > 0 ? (
                <form onSubmit={handleRegisterCreditPayment} className="space-y-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    {customerAccounts.map((acc) => {
                      const active = acc.id === selectedAccountId;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => {
                            setSelectedAccountId(acc.id);
                            setPayAmount(String(acc.balanceAmount));
                          }}
                          className={`rounded-xl border p-3 text-left text-xs transition cursor-pointer ${
                            active
                              ? "border-teal-500 bg-teal-50"
                              : "border-slate-200 bg-white hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold text-slate-900">{acc.type}</span>
                            <span className="font-extrabold text-teal-800">
                              {formatCRC(acc.balanceAmount)}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-[11px] text-slate-600">
                            {acc.description}
                          </p>
                          {acc.dueDate && (
                            <p className="mt-0.5 text-[10px] text-slate-400">
                              Vence: {formatShortDateCR(acc.dueDate)}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {selectedAccount && (
                    <div className="grid gap-2.5 sm:grid-cols-3 pt-1">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                          Monto a cobrar (₡)
                        </label>
                        <input
                          type="number"
                          min="1"
                          max={selectedAccount.balanceAmount}
                          step="any"
                          required
                          value={payAmount}
                          onChange={(e) => setPayAmount(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-extrabold"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                          Método de pago
                        </label>
                        <select
                          value={payMethod}
                          onChange={(e) =>
                            setPayMethod(
                              e.target.value as "01" | "02" | "04" | "06" | "99"
                            )
                          }
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                        >
                          {PAYMENT_METHODS_CR.map((m) => (
                            <option key={m.code} value={m.code}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                          Referencia / Comprobante
                        </label>
                        <input
                          type="text"
                          value={payRef}
                          onChange={(e) => setPayRef(e.target.value)}
                          placeholder="Opcional"
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                        />
                      </div>
                      <input
                        type="text"
                        value={payNote}
                        onChange={(e) => setPayNote(e.target.value)}
                        placeholder="Nota del pago (opcional)"
                        className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:col-span-3"
                      />
                      <div className="flex flex-wrap gap-2 sm:col-span-3">
                        <button
                          type="button"
                          onClick={() => setPayAmount(String(selectedAccount.balanceAmount))}
                          className="rounded-xl border border-cyan-300 bg-cyan-50 px-3 py-2 text-xs font-bold text-cyan-900 hover:bg-cyan-100 cursor-pointer"
                        >
                          Liquidar total ({formatCRC(selectedAccount.balanceAmount)})
                        </button>
                        <button
                          type="submit"
                          disabled={submitting}
                          className="flex-1 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-60 cursor-pointer"
                        >
                          {round2(parseFloat(payAmount) || 0) >=
                          selectedAccount.balanceAmount - 0.01
                            ? "Registrar Cancelación en Caja"
                            : "Registrar Abono en Caja"}
                        </button>
                      </div>
                    </div>
                  )}
                </form>
              ) : null}
            </div>

            {/* Movimientos de caja */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-900">
                Otros Ingresos / Salidas Autorizadas de Efectivo
              </h3>
              <form onSubmit={handleAddMovement} className="grid gap-3 sm:grid-cols-4">
                <select
                  value={movType}
                  onChange={(e) => setMovType(e.target.value as "IN" | "OUT")}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                >
                  <option value="OUT">Salida (-)</option>
                  <option value="IN">Ingreso autorizado (+)</option>
                </select>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={movAmount}
                  onChange={(e) => setMovAmount(e.target.value)}
                  placeholder="Monto ₡"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                />
                <input
                  type="text"
                  required
                  value={movReason}
                  onChange={(e) => setMovReason(e.target.value)}
                  placeholder="Motivo (ej: Pago proveedor hielo)"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 sm:col-span-4 cursor-pointer"
                >
                  Registrar Movimiento en Gaveta
                </button>
              </form>

              {activeShift.movements.length > 0 && (
                <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                  {activeShift.movements.map((mov) => {
                    const badge =
                      mov.category === "CREDIT_SETTLEMENT"
                        ? { label: "Cancelación fiado", cls: "bg-cyan-100 text-cyan-800" }
                        : mov.category === "CREDIT_PAYMENT"
                          ? { label: "Abono cliente", cls: "bg-teal-100 text-teal-800" }
                          : { label: "Manual", cls: "bg-slate-100 text-slate-600" };
                    return (
                      <div key={mov.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          {mov.type === "IN" ? (
                            <ArrowUpCircle className="h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <ArrowDownCircle className="h-4 w-4 shrink-0 text-red-600" />
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate font-semibold text-slate-800">{mov.reason}</p>
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                                {badge.label}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400">
                              {formatDateCR(mov.createdAt)} · {mov.user.name}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 font-bold ${
                            mov.type === "IN" ? "text-emerald-700" : "text-red-700"
                          }`}
                        >
                          {mov.type === "IN" ? "+" : "-"}
                          {formatCRC(mov.amount)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Panel derecho: Cierre solo para Supervisor / Dueño */}
          <div className="lg:col-span-5">
            {canClose ? (
              <form
                onSubmit={handleCloseShift}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4 sticky top-20"
              >
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                  <Lock className="h-5 w-5 text-slate-700" />
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Cerrar Turno y Arquear</h3>
                    <p className="text-xs text-slate-500">
                      Cuenta los billetes y monedas en gaveta para cerrar el turno. El corte quedará inmutable en historial.
                    </p>
                  </div>
                </div>

                <div className="flex justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-600">Efectivo esperado según sistema:</span>
                  <strong className="text-slate-900">
                    {formatCRC(activeShift.metrics.expectedCash)}
                  </strong>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Efectivo contado en físico (₡) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={countedCash}
                    onChange={(e) => setCountedCash(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-lg font-extrabold text-slate-900"
                  />
                </div>

                <div
                  className={`flex items-center justify-between rounded-xl px-4 py-3 text-sm font-bold ${
                    previewDifference === 0
                      ? "bg-emerald-50 text-emerald-800"
                      : previewDifference > 0
                        ? "bg-sky-50 text-sky-800"
                        : "bg-red-50 text-red-800"
                  }`}
                >
                  <span>
                    {previewDifference === 0
                      ? "Caja cuadrada exacta"
                      : previewDifference > 0
                        ? "Sobrante en caja"
                        : "Faltante en caja"}
                  </span>
                  <span>{formatCRC(previewDifference)}</span>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Notas de cierre (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={closeNotes}
                    onChange={(e) => setCloseNotes(e.target.value)}
                    placeholder="Observaciones del arqueo..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Confirmar Cierre de Caja</span>
                </button>
              </form>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                <div className="flex items-center gap-2">
                  <Lock className="h-5 w-5 text-slate-500" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Cierre e Historial de Cortes
                  </h3>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Por políticas de control interno, el <strong>cierre de caja</strong> y la consulta
                  del <strong>historial de cortes cerrados</strong> corresponden exclusivamente a
                  <strong> Supervisores y Administradores</strong>.
                </p>
                <p className="text-xs text-slate-500">
                  Desde esta pantalla puedes operar normalmente, registrar ingresos/salidas autorizadas
                  y cobrar abonos o cancelaciones de clientes.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function CajaPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          <span>Cargando caja operativa...</span>
        </div>
      }
    >
      <CajaOperativaContent />
    </Suspense>
  );
}
