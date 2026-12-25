import { redirect } from "next/navigation";
import { getSession, isSuperAdmin } from "@/lib/auth";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (!isSuperAdmin(session.role)) {
    redirect("/app/dashboard");
  }

  return <>{children}</>;
}
