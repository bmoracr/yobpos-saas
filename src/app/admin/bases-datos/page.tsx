import { ModulePlaceholder } from "@/components/admin/ModulePlaceholder";

export default function AdminBasesDatosPage() {
  return (
    <ModulePlaceholder
      title="Bases de Datos y Respaldos"
      phase="Fase 4"
      description="Supervisión del almacenamiento multi-tenant en PostgreSQL (Supabase), respaldos lógicos por comercio con verificación SHA-256 y restablecimientos seguros."
      capabilities={[
        "Tamaño real y conteo de filas aislado por comercio (tenantId)",
        "Respaldos manuales y previos obligatorios con checksum SHA-256",
        "Verificación de integridad y restauración controlada",
        "Limpieza/restablecimiento por comercio con doble confirmación",
      ]}
    />
  );
}
