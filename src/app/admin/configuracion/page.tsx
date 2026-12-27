import { ModulePlaceholder } from "@/components/admin/ModulePlaceholder";

export default function AdminConfiguracionPage() {
  return (
    <ModulePlaceholder
      title="Configuración Global"
      phase="Fase 6"
      description="Parámetros generales de la plataforma SaaS, políticas de gracia y suspensión automática, feature flags globales/por comercio, anuncios y mantenimiento."
      capabilities={[
        "Políticas de período de gracia (default 5 días) y prueba (14 días)",
        "Feature flags globales y overrides individuales por comercio",
        "Anuncios visibles para todos los comercios o comercios específicos",
        "Banner y control de ventana de mantenimiento programado",
      ]}
    />
  );
}
