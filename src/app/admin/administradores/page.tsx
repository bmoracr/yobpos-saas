import { ModulePlaceholder } from "@/components/admin/ModulePlaceholder";

export default function AdminAdministradoresPage() {
  return (
    <ModulePlaceholder
      title="Administradores y Permisos"
      phase="Fase 5"
      description="Gestión del equipo interno de la plataforma con los 5 roles administrativos y validación estricta de permisos en backend."
      capabilities={[
        "Propietario de Plataforma (autorización máxima)",
        "Administrador General y Administrador Financiero",
        "Soporte Técnico y Auditor (solo lectura)",
        "Confirmación reforzada para operaciones críticas",
      ]}
    />
  );
}
