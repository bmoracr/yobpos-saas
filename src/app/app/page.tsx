import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getDefaultRouteForRole } from "@/lib/rbac";

export default async function AppIndexPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  redirect(getDefaultRouteForRole(session.role));
}
