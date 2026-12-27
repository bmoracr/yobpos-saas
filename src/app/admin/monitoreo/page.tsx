import { ModulePlaceholder } from "@/components/admin/ModulePlaceholder";

export default function AdminMonitoreoPage() {
  return (
    <ModulePlaceholder
      title="Monitoreo del Sistema"
      phase="Fase 5"
      description="Salud técnica en vivo de PostgreSQL, latencia, errores registrados, estado de integraciones Hacienda v4.4/pasarelas y alertas administrativas."
      capabilities={[
        "Pruebas de conectividad y latencia de Supabase PostgreSQL",
        "Monitor de errores API y cliente desde ProductEvent",
        "Estado de certificados .p12 de Hacienda y pasarelas por comercio",
        "Alertas accionables de comercios con fallos operativos",
      ]}
    />
  );
}
