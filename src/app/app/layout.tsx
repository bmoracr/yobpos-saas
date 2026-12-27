import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const now = new Date();
  const [openShift, announcements, setting] = await Promise.all([
    prisma.cashRegisterSession.findFirst({
      where: {
        tenantId: session.tenantId,
        userId: session.userId,
        status: "OPEN",
      },
      select: { id: true },
    }),
    prisma.platformAnnouncement.findMany({
      where: {
        isActive: true,
        startsAt: { lte: now },
        OR: [{ endsAt: null }, { endsAt: { gte: now } }],
        AND: [
          {
            OR: [{ targetTenantId: null }, { targetTenantId: session.tenantId }],
          },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: {
        id: true,
        title: true,
        message: true,
        severity: true,
      },
    }),
    prisma.platformSetting.findUnique({
      where: { id: "global" },
      select: { maintenanceEnabled: true, maintenanceMessage: true },
    }),
  ]);

  return (
    <AppShell
      user={{
        id: session.userId,
        name: session.name,
        email: session.email,
        role: session.role,
      }}
      tenant={{
        id: session.tenant.id,
        name: session.tenant.name,
        businessType: session.tenant.businessType,
        haciendaMode: session.tenant.haciendaMode,
        sinpePhone: session.tenant.sinpePhone,
        brandColor: session.tenant.brandColor,
        logoInitials: session.tenant.logoInitials,
        logoUrl: session.tenant.logoUrl,
      }}
      subscription={
        session.subscription
          ? {
              planCode: session.subscription.planCode,
              status: session.subscription.status,
            }
          : null
      }
      hasOpenShift={Boolean(openShift)}
      supportContext={session.supportContext}
      announcements={announcements}
      maintenanceNotice={
        setting?.maintenanceEnabled
          ? setting.maintenanceMessage ||
            "La plataforma se encuentra en ventana de mantenimiento programado."
          : ""
      }
    >
      {children}
    </AppShell>
  );
}
