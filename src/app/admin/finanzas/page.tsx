import { ModulePlaceholder } from "@/components/admin/ModulePlaceholder";

export default function AdminFinanzasPage() {
  return (
    <ModulePlaceholder
      title="Finanzas y Pagos"
      phase="Fase 2"
      description="Control financiero global de pagos, facturas, comprobantes manuales SINPE, morosidad, períodos de gracia y MRR real de toda la plataforma."
      capabilities={[
        "Validación y rechazo trazable de comprobantes SINPE",
        "Registro manual de pagos y emisión de recibos",
        "Cálculo real de MRR, ingresos mensuales y anuales",
        "Detección automática de vencimientos, gracia y suspensión",
      ]}
    />
  );
}
