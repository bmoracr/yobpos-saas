import { prisma } from "@/lib/prisma";
import type { AuditAction, AuditSeverity } from "@/lib/audit-constants";

export { AUDIT_ACTION_LABELS, type AuditAction, type AuditSeverity } from "@/lib/audit-constants";

export interface RecordAuditInput {
  tenantId: string;
  userId?: string | null;
  userName?: string;
  userRole?: string;
  action: AuditAction;
  entityType: string;
  entityId?: string;
  summary: string;
  severity?: AuditSeverity;
  before?: unknown;
  after?: unknown;
  amountCrc?: number;
}

export async function recordAuditLog(input: RecordAuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        tenantId: input.tenantId,
        userId: input.userId || null,
        userName: input.userName || "",
        userRole: input.userRole || "",
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId || "",
        summary: input.summary.slice(0, 300),
        severity: input.severity || "INFO",
        beforeJson: input.before !== undefined ? JSON.stringify(input.before) : "",
        afterJson: input.after !== undefined ? JSON.stringify(input.after) : "",
        amountCrc: Number.isFinite(input.amountCrc) ? Number(input.amountCrc) : 0,
      },
    });
  } catch (err) {
    console.error("[YOB.POS AuditLog Error]", err);
  }
}
