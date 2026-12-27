import { ModulePlaceholder } from "@/components/admin/ModulePlaceholder";

export default function AdminPlanesPage() {
  return (
    <ModulePlaceholder
      title="Planes y Suscripciones"
      phase="Fase 2"
      description="Administración centralizada en base de datos de planes, precios, límites de usuarios/sucursales/almacenamiento, promociones y módulos habilitados por plan."
      capabilities={[
        "Crear, editar y archivar planes dinámicamente",
        "Configurar límites de usuarios, sucursales, productos y almacenamiento",
        "Habilitar o deshabilitar feature flags por plan sin tocar código",
        "Historial completo de cambios de plan por comercio",
      ]}
    />
  );
}
