import { ModulePlaceholder } from "@/components/admin/ModulePlaceholder";

export default function AdminSoportePage() {
  return (
    <ModulePlaceholder
      title="Soporte y Asistencia (Acceder como Administrador)"
      phase="Fase 3"
      description="Acceso administrativo temporal y auditado al entorno de cualquier comercio sin usar ni exponer las credenciales del propietario."
      capabilities={[
        "Modalidad Modo Consulta (estricto solo lectura en backend)",
        "Modalidad Modo Soporte (modificaciones autorizadas)",
        "Banner permanente con vencimiento automático y botón Salir",
        "Registro completo en PlatformAuditLog de cada intervención",
      ]}
    />
  );
}
