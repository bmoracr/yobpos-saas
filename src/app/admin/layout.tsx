import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AdminShell } from "@/components/admin/AdminShell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (!session.platformRole) {
    redirect("/app/pos");
  }

  return (
    <AdminShell
      user={{
        id: session.userId,
        name: session.name,
        email: session.email || session.username,
        platformRole: session.platformRole,
      }}
    >
      {children}
    </AdminShell>
  );
}
